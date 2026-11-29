// ============================================================
// WEAISCHOOL TEC — Super Admin Login Page
// Sirf super admin login kar sakta hai yahan
// Email + Password authentication
// ============================================================

"use client";

import { useState } from "react";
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
    .min(1, "Email zaroori hai")
    .email("Valid email daalo (e.g., admin@weaischool.com)"),
  password: z
    .string()
    .min(1, "Password zaroori hai")
    .min(6, "Password kam se kam 6 characters ka ho"),
});

type LoginFormData = z.infer<typeof loginSchema>;

// ─── LOGIN PAGE COMPONENT ───────────────────────────────────
export default function LoginPage() {
  const router = useRouter();
  const { setUser, setTokens } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      const { access_token, refresh_token, user } = response.data;

      // Check karo — sirf SUPER_ADMIN login kar sake
      if (user.role !== "SUPER_ADMIN") {
        setError(
          `Access denied. Ye panel sirf Super Admin ke liye hai. Aapka role: ${user.role}`
        );
        toast.error("Access Denied", {
          description: "Ye panel sirf Super Admin ke liye hai",
        });
        return;
      }

      // Tokens aur user save karo
      setTokens(access_token, refresh_token);
      setUser(user);

      // Success toast
      toast.success(`Welcome back, ${user.full_name || "Admin"}! 👋`, {
        description: "Redirecting to dashboard...",
        duration: 2000,
      });

      // Dashboard pe redirect karo
      setTimeout(() => {
        router.push("/dashboard");
      }, 500);
    } catch (err: unknown) {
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

      let errorMessage = "Kuch gadbad hua. Please try again.";

      // Network error (backend down)
      if (
        axiosError.code === "ERR_NETWORK" ||
        axiosError.message?.includes("Network Error")
      ) {
        errorMessage =
          "Server se connection nahi ho paa raha. Check karo backend chalu hai ya nahi.";
      }
      // Specific status codes
      else if (axiosError.response?.status === 401) {
        errorMessage = "Email ya password galat hai";
      } else if (axiosError.response?.status === 429) {
        errorMessage = "Bahut zyada tries. 15 minute baad try karo.";
      } else if (axiosError.response?.status === 403) {
        errorMessage = "Account suspended ya locked hai. Admin se contact karo.";
      } else if (axiosError.response?.status === 404) {
        errorMessage = "API endpoint nahi mila. Backend properly setup hai?";
      } else if (axiosError.response?.status === 500) {
        errorMessage = "Server error. Backend logs check karo.";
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
          <div className="w-12 h-12 rounded-xl bg-brand grid place-items-center mb-3 shadow-md shadow-indigo-500/30">
            <School className="w-6 h-6 text-white" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">WeAISchool</h1>
          <p className="text-sm text-slate-500 mt-0.5">Super admin sign in</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6">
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
              className="w-full h-10 bg-brand hover:brightness-110 text-white font-medium"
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
          </form>
        </div>

        <p className="text-center text-xs text-slate-400 mt-6">© 2026 WeAISchool Tec</p>
      </div>
    </div>
  );
}
