"use client";

import { PasswordInput } from "@/components/ui/password-input";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { School, Lock, Mail, Loader2, KeyRound, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/store/authStore";
import { authApi } from "@/lib/api";
import { authStorage } from "@/lib/authStorage";
import { startSchoolPanel } from "@/lib/panelQueries";
import ForgotPassword from "@/components/auth/ForgotPassword";
import LoginShell from "@/components/auth/LoginShell";
import { toast } from "sonner";

export default function SchoolLoginPage() {
  const params = useParams();
  const router = useRouter();
  const slug = (params.slug as string) || "ppps";

  const queryClient = useQueryClient();
  const { setTokens, setUser } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [wrong, setWrong] = useState(0); // refused sign-ins: the owl shakes its head
  // Each option lets in only its own role, so a management login cannot use the admin sign-in and the other way round.
  const [kind, setKind] = useState<"admin" | "management">("admin");
  const ROLE = { admin: "SCHOOL_ADMIN", management: "NON_TEACHING_STAFF" } as const;

  // Asked at once, so it also wakes a sleeping server. The form stays until the server says there is no such school.
  const { data: school } = useQuery({ queryKey: ["school-at", slug], queryFn: () => authApi.schoolAt(slug).then((r) => r.data) });
  const missing = school?.name === null;

  useEffect(() => {
    router.prefetch(`/school/${slug}/dashboard`);
  }, [router, slug]);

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

      // One sign-in page works for all branches of a school: everyone lands in their own
      const home: string = user?.tenant_slug || slug;

      // 2. The login is kept under its own school, so another school open in another tab keeps its login
      authStorage.signIn(home, user.id);
      localStorage.setItem(`tenant_id_${home}`, user.tenant_id || "");
      localStorage.setItem("tenant_id", user.tenant_id || "");

      // 3. Save new 30-day token to AuthStore & LocalStorage
      setTokens(token, data.refresh_token || "");
      setUser(user);
      if (home !== slug) {
        window.location.replace(`/school/${home}/dashboard`); // a full load: this page belongs to the other school
        return;
      }
      startSchoolPanel(queryClient, home, user.tenant_id || undefined);

      toast.success("Login successful! Welcome back.");
      router.replace(`/school/${home}/dashboard`);
    } catch (err: any) {
      setWrong((n) => n + 1);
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
    <LoginShell
      flip={!missing && (kind === "management") !== forgot}
      name={missing ? "WeAISchool Tec" : school?.name || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
      title={missing ? "No such school" : forgot ? "Forgot password" : "Welcome back"}
      sub={missing ? "There is no school at this address" : forgot ? "Get back into your school" : kind === "admin" ? "Sign in to run your school" : "Sign in to your office work"}
      wrong={wrong}
      footer={<>Powered by WeAISchool Tec · <a href="/privacy" className="underline">Privacy Policy</a></>}
    >
          {missing ? (
            <p role="alert" className="text-sm text-slate-700">
              Check the link for a spelling mistake, or ask your school for its sign-in link.
            </p>
          ) : forgot ? (
            <ForgotPassword slug={slug} onDone={() => setForgot(false)} />
          ) : (<>
          <div role="tablist" aria-label="Sign in as" className="grid grid-cols-2 gap-1 p-1 mb-5 bg-slate-100 rounded-xl">
            {([["admin", "School admin", School], ["management", "Management", Briefcase]] as const).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => setKind(k)}
                className={`flex items-center justify-center gap-1.5 h-9 rounded-lg text-sm font-medium transition-colors ${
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
    </LoginShell>
  );
}
