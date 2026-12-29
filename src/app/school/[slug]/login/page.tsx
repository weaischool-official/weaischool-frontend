"use client";

import { PasswordInput } from "@/components/ui/password-input";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { School, Lock, Mail, Loader2, KeyRound, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/store/authStore";
import { authApi } from "@/lib/api";
import ForgotPassword from "@/components/auth/ForgotPassword";
import { toast } from "sonner";

export default function SchoolLoginPage() {
  const params = useParams();
  const router = useRouter();
  const slug = (params.slug as string) || "ppps";

  const { setTokens, setUser } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgot, setForgot] = useState(false);
  // Each option lets in only its own role, so a management login cannot use the admin sign-in and the other way round.
  const [kind, setKind] = useState<"admin" | "management">("admin");
  const ROLE = { admin: "SCHOOL_ADMIN", management: "NON_TEACHING_STAFF" } as const;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email || !password) {
      toast.error("Please enter email and password");
      return;
    }

    setLoading(true);

    try {
      // 1. Call login API with dynamic school slug
      const res = await authApi.login(email.trim(), password, slug);
      const data = res.data;

      const token = data.access_token || data.token;
      const user = data.user;

      if (data.otp_required) {
        // Email-code logins (Super Admin) finish on the main sign-in page
        toast.error("Please sign in on the Super Admin sign-in page.");
        setLoading(false);
        return;
      }
      if (!token) {
        toast.error("Access token not returned from server");
        setLoading(false);
        return;
      }
      if (user?.role !== ROLE[kind]) {
        toast.error(
          user?.role === ROLE.admin || user?.role === ROLE.management
            ? `This is a ${user.role === ROLE.admin ? "school admin" : "management"} login. Please choose "${user.role === ROLE.admin ? "School admin" : "Management"}" above.`
            : user?.role === "SUPER_ADMIN"
              ? "This is the Super Admin login. Please sign in with this school's own admin email."
              : "This panel is for the school admin and management. Teachers and parents, please use the mobile app."
        );
        return;
      }

      // 2. Clear previous stale sessions completely
      if (typeof window !== "undefined") {
        localStorage.removeItem("access_token");
        localStorage.removeItem("token");
        localStorage.removeItem("userToken");
        localStorage.setItem(`tenant_id_${slug}`, user?.tenant_id || "");
        localStorage.setItem("tenant_id", user?.tenant_id || "");
      }

      // 3. Save new 30-day token to AuthStore & LocalStorage
      setTokens(token, data.refresh_token || "");
      if (user) {
        setUser(user);
      }

      toast.success("Login successful! Welcome back.");
      router.replace(`/school/${slug}/dashboard`);
    } catch (err: any) {
      console.error("[School Login Error]", err);
      const msg =
        err.response?.data?.detail ||
        err.response?.data?.message ||
        "Invalid email or password";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen login-bg flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-indigo-600 grid place-items-center mb-3">
            <School className="w-6 h-6 text-white" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900 capitalize">{slug.replace(/-/g, " ")}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{kind === "admin" ? "School admin sign in" : "Management sign in"}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl shadow-indigo-950/5 p-6">
          {forgot ? (
            <ForgotPassword slug={slug} onDone={() => setForgot(false)} />
          ) : (<>
          <div role="tablist" aria-label="Sign in as" className="grid grid-cols-2 gap-1 p-1 mb-5 bg-slate-100 rounded-lg">
            {([["admin", "School admin", School], ["management", "Management", Briefcase]] as const).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => setKind(k)}
                className={`flex items-center justify-center gap-1.5 h-9 rounded-md text-sm font-medium transition-colors ${
                  kind === k ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium text-slate-700">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder={kind === "admin" ? "admin@school.com" : "you@school.com"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9 h-10"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="text-sm font-medium text-slate-700">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 z-10" aria-hidden="true" />
                <PasswordInput
                  id="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 h-10"
                  required
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white font-medium gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing in…
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  Sign in
                </>
              )}
            </Button>
            <button type="button" onClick={() => setForgot(true)} className="block w-full text-center text-sm text-indigo-600 hover:text-indigo-800">
              Forgot password?
            </button>
          </form>
          </>)}
        </div>

        <p className="text-center text-xs text-slate-500 mt-6">
          Powered by WeAISchool Tec · <a href="/privacy" className="underline">Privacy Policy</a>
        </p>
      </div>
    </div>
  );
}
