// ============================================================
// WEAISCHOOL TEC — Super Admin Login Page
// Sirf super admin login kar sakta hai yahan
// Email + Password authentication
// ============================================================

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Eye,
  EyeOff,
  School,
  Loader2,
  Shield,
  Lock,
  Mail,
} from "lucide-react";
import { authApi } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

// ─── VALIDATION SCHEMA ──────────────────────────────────────
const loginSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .email("Enter a valid email (e.g., admin@weaischool.com)"),
  password: z
    .string()
    .min(1, "Password is required")
    .min(6, "Password must be at least 6 characters"),
});

type LoginFormData = z.infer<typeof loginSchema>;

// ─── LOGIN PAGE COMPONENT ───────────────────────────────────
export default function LoginPage() {
  const router = useRouter();
  const { setUser, setTokens } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Email code step (server answers { otp_required, challenge_id } after a right password)
  const [challenge, setChallenge] = useState<{ id: string; hint: string } | null>(null);
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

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
    resolver: zodResolver(loginSchema),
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
        toast.error("Access Denied", {
          description: "This panel is only for Super Admin",
        });
        return;
      }

      // Tokens aur user save karo
      setTokens(access_token, refresh_token);
      setUser(user);

      // Success toast
      toast.success(`Welcome back, ${user.first_name || "Admin"}! 👋`, {
        description: "Redirecting to dashboard...",
        duration: 2000,
      });

      // Dashboard pe redirect karo
      setTimeout(() => {
        router.push("/dashboard");
      }, 500);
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
      toast.error("Login Failed", {
        description: errorMessage,
      });
    }
  };

  // ── UI ──────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-indigo-600 grid place-items-center mb-3">
            <School className="w-6 h-6 text-white" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">WeAISchool</h1>
          <p className="text-sm text-slate-500 mt-0.5">Super admin sign in</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6">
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
                <Input
                  id="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  placeholder="123456"
                  className="h-10 text-center tracking-[0.4em] text-lg"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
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
                  {...register("email")}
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
                  {...register("password")}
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
        </div>

        <p className="text-center text-xs text-slate-400 mt-6">© 2026 WeAISchool Tec</p>
      </div>
    </div>
  );
}

// ─── FORGOT PASSWORD (email code → new password) ────────────
function ForgotPassword({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const message = (err: unknown) =>
    (err as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ||
    "Something went wrong. Please try again.";

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Enter a valid email.");
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.forgotPassword(email.trim());
      setChallengeId(res.data.challenge_id);
      setResendIn(res.data.resend_in ?? 60);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!challengeId) return;
    setError(null);
    try {
      const res = await authApi.resendResetCode(challengeId);
      setResendIn(res.data?.resend_in ?? 60);
      toast.success("A new code has been sent");
    } catch (err) {
      setError(message(err));
    }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code from the email.");
    if (pw.length < 8) return setError("Password must be at least 8 characters.");
    if (pw !== pw2) return setError("The two passwords do not match.");
    setError(null);
    setBusy(true);
    try {
      await authApi.resetPassword(challengeId, code, pw);
      toast.success("Password changed. Please sign in with the new password.");
      onDone();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={challengeId ? reset : sendCode} className="space-y-4" noValidate>
      <p className="text-sm font-medium text-slate-800">Reset your password</p>
      {error && (
        <Alert variant="destructive" className="bg-red-50 border-red-200 text-red-700">
          <AlertDescription className="text-sm">{error}</AlertDescription>
        </Alert>
      )}
      {!challengeId ? (
        <div className="space-y-1.5">
          <Label htmlFor="fp-email" className="text-slate-700 text-sm">Email</Label>
          <p className="text-xs text-slate-500">We will email you a 6-digit code.</p>
          <Input id="fp-email" type="email" autoComplete="email" className="h-10" autoFocus
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            If <span className="font-medium text-slate-700">{email.trim()}</span> has a login, a code has been sent to it. It is valid for 10 minutes.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="fp-code" className="text-slate-700 text-sm">Code</Label>
            <Input id="fp-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456"
              className="h-10 text-center tracking-[0.4em] text-lg" autoFocus
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-pw" className="text-slate-700 text-sm">New password</Label>
            <Input id="fp-pw" type="password" autoComplete="new-password" className="h-10"
              value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-pw2" className="text-slate-700 text-sm">Confirm new password</Label>
            <Input id="fp-pw2" type="password" autoComplete="new-password" className="h-10"
              value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </div>
        </>
      )}
      <Button type="submit" className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white font-medium" disabled={busy}>
        {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
        {challengeId ? "Set new password" : "Send code"}
      </Button>
      <div className="flex items-center justify-between text-xs">
        <button type="button" onClick={onDone} className="text-slate-500 hover:text-slate-800">Back to sign in</button>
        {challengeId && (
          <button type="button" onClick={resend} disabled={resendIn > 0}
            className="text-indigo-600 hover:text-indigo-800 disabled:text-slate-400">
            {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
          </button>
        )}
      </div>
    </form>
  );
}
