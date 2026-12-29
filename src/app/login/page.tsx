// ============================================================
// WEAISCHOOL TEC — Super Admin Login Page
// Sirf super admin login kar sakta hai yahan
// Email + Password authentication
// ============================================================

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Eye,
  EyeOff,
  Loader2,
  Shield,
  Lock,
  Mail,
} from "lucide-react";
import { authApi } from "@/lib/api";
import { startSaPanel, wakeServer } from "@/lib/panelQueries";
import ForgotPassword from "@/components/auth/ForgotPassword";
import SuperAdminShell from "@/components/auth/SuperAdminShell";
import { CodeInput } from "@/components/shared/CodeInput";
import { useAuthStore } from "@/store/authStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

type LoginFormData = { email: string; password: string };

// ─── LOGIN PAGE COMPONENT ───────────────────────────────────
export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setUser, setTokens } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Email code step (server answers { otp_required, challenge_id } after a right password)
  const [challenge, setChallenge] = useState<{ id: string; hint: string } | null>(null);
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [wrong, setWrong] = useState(0); // refused sign-ins: the engine coughs
  const [welcome, setWelcome] = useState<string | null>(null); // signed in: the name, while the rocket takes off

  useEffect(() => {
    wakeServer();
    router.prefetch("/dashboard");
  }, [router]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    defaultValues: {
      email: "",
      password: "",
    },
  });


  // ── Form Submit Handler ──────────────────────────────────
  const onSubmit = async (data: LoginFormData) => {
    setError(null);

    try {
      const response = await authApi.login(data.email, data.password);
      if (response.data?.otp_required) {
        setChallenge({ id: response.data.challenge_id, hint: response.data.email_hint });
        setCode("");
        setResendIn(response.data.resend_in ?? 60);
        return;
      }
      finishLogin(response.data);
    } catch (err: unknown) {
      showError(err);
    }
  };

  const onVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge || !/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from the email.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const response = await authApi.verifyLoginCode(challenge.id, code);
      finishLogin(response.data);
    } catch (err: unknown) {
      // An expired / used-up code cannot be retried: go back to the password step
      if ((err as { response?: { status?: number } }).response?.status === 400) setChallenge(null);
      showError(err, true);
    } finally {
      setBusy(false);
    }
  };

  const onResendCode = async () => {
    if (!challenge) return;
    setError(null);
    try {
      const response = await authApi.resendLoginCode(challenge.id);
      setResendIn(response.data?.resend_in ?? 60);
      toast.success("A new code has been sent");
    } catch (err: unknown) {
      showError(err, true);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const finishLogin = (payload: any) => {
    {
      const { access_token, refresh_token, user } = payload;

      // Check karo — sirf SUPER_ADMIN login kar sake
      if (user.role !== "SUPER_ADMIN") {
        setError(
          `Access denied. This panel is only for Super Admin. Your role: ${user.role}`
        );
        setWrong((n) => n + 1);
        toast.error("Access Denied", {
          description: "This panel is only for Super Admin",
        });
        return;
      }

      // Tokens aur user save karo
      setTokens(access_token, refresh_token);
      setUser(user);
      startSaPanel(queryClient, user.id, user.sa_sections); // loads while the rocket takes off

      toast.dismiss(); // an earlier "Login Failed" must not stay over the welcome
      setWelcome(user.first_name || "Admin");
      // Dashboard pe redirect karo
      setTimeout(() => {
        router.push("/dashboard");
      }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 1000);
    }
  };

  // codeStep: a 401/429 there is about the code, so show the server's own message
  const showError = (err: unknown, codeStep = false) => {
    {
      // Error handle karo
      const axiosError = err as {
        response?: {
          data?: {
            detail?: string;
            error?: { message?: string; code?: string };
          };
          status?: number;
        };
        code?: string;
        message?: string;
      };

      let errorMessage = "Something went wrong. Please try again.";

      // Network error (backend down)
      if (
        axiosError.code === "ERR_NETWORK" ||
        axiosError.message?.includes("Network Error")
      ) {
        errorMessage =
          "Cannot reach the server. Please check your internet and try again.";
      }
      // Specific status codes
      else if (codeStep && axiosError.response?.data?.error?.message) {
        errorMessage = axiosError.response.data.error.message;
      } else if (axiosError.response?.status === 401) {
        errorMessage = "Wrong email or password";
      } else if (axiosError.response?.status === 429) {
        errorMessage = axiosError.response?.data?.error?.message || "Too many tries. Please try again after 15 minutes.";
      } else if (axiosError.response?.status === 403) {
        errorMessage = "Account is suspended or locked. Please contact the admin.";
      } else if (axiosError.response?.status === 404) {
        errorMessage = "Server address not found. Please try again later.";
      } else if (axiosError.response?.status === 500) {
        errorMessage = "Server error. Please try again later.";
      }
      // Backend error message
      else if (axiosError.response?.data?.error?.message) {
        errorMessage = axiosError.response.data.error.message;
      } else if (axiosError.response?.data?.detail) {
        errorMessage = axiosError.response.data.detail;
      }

      setError(errorMessage);
      setWrong((n) => n + 1);
      toast.error("Login Failed", {
        description: errorMessage,
      });
    }
  };

  // ── UI ──────────────────────────────────────────────────
  return (
    <SuperAdminShell
      title={forgot ? "Forgot password" : challenge ? "Check your email" : "Super Admin"}
      sub={forgot ? "Get back into your account" : challenge ? "One more step to sign in" : "Sign in to run all your schools"}
      busy={busy || isSubmitting}
      wrong={wrong}
      welcome={welcome}
    >
          {forgot ? (
            <ForgotPassword onDone={() => setForgot(false)} />
          ) : challenge ? (
            <form onSubmit={onVerifyCode} className="space-y-4" noValidate>
              {error && (
                <Alert variant="destructive" className="bg-red-50 border-red-200 text-red-700">
                  <AlertDescription className="text-sm">{error}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="code" className="text-slate-700 text-sm">Sign-in code</Label>
                <p className="text-xs text-slate-500">
                  We sent a 6-digit code to <span className="font-medium text-slate-700">{challenge.hint}</span>. It is valid for 10 minutes.
                </p>
                <CodeInput id="code" value={code} onChange={(v) => { setCode(v); setError(null); }} busy={busy} wrong={!!error && /code/i.test(error) && code.length === 6} />
              </div>
              <Button
                type="submit"
                className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                disabled={busy || code.length !== 6}
              >
                {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Shield className="w-4 h-4 mr-2" />}
                Verify and sign in
              </Button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => { setChallenge(null); setError(null); }}
                  className="text-slate-500 hover:text-slate-800"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={onResendCode}
                  disabled={resendIn > 0}
                  className="text-indigo-600 hover:text-indigo-800 disabled:text-slate-400"
                >
                  {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
                </button>
              </div>
            </form>
          ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {error && (
              <Alert variant="destructive" className="bg-red-50 border-red-200 text-red-700">
                <AlertDescription className="text-sm">{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-slate-700 text-sm">Email</Label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@school.com"
                  className="pl-9 h-10"
                  aria-invalid={!!errors.email}
                  {...register("email", {
                    required: "Email is required",
                    pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email (e.g., admin@weaischool.com)" },
                  })}
                />
              </div>
              {errors.email && <p className="text-red-600 text-xs">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-slate-700 text-sm">Password</Label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="pl-9 pr-10 h-10"
                  aria-invalid={!!errors.password}
                  {...register("password", {
                    required: "Password is required",
                    minLength: { value: 6, message: "Password must be at least 6 characters" },
                  })}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && <p className="text-red-600 text-xs">{errors.password.message}</p>}
            </div>

            <Button
              type="submit"
              className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Signing in…
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4 mr-2" />
                  Sign in
                </>
              )}
            </Button>
            <button
              type="button"
              onClick={() => { setForgot(true); setError(null); }}
              className="block w-full text-center text-xs text-indigo-600 hover:text-indigo-800"
            >
              Forgot password?
            </button>
          </form>
          )}
    </SuperAdminShell>
  );
}
