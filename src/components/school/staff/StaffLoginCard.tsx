"use client";

// Website / app login for one staff member: create it, change its email or password, turn it on or off.
import { PasswordInput } from "@/components/ui/password-input";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

type Login = { has_login: boolean; email?: string; role?: string; active?: boolean };

const errorText = (e: any, fallback: string) =>
  e?.response?.data?.error?.message || e?.response?.data?.detail || fallback;

const inputCls =
  "rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";

export default function StaffLoginCard({ staffId, defaultEmail }: { staffId: string; defaultEmail?: string }) {
  const qc = useQueryClient();
  const key = ["staff-login", staffId];
  const { data: login, isLoading } = useQuery({
    queryKey: key,
    queryFn: () => api.get(`/staff/${staffId}/login`).then((r) => r.data as Login),
  });
  const [email, setEmail] = useState(defaultEmail || "");
  const [password, setPassword] = useState("");
  const [newEmail, setNewEmail] = useState<string | null>(null); // open while the login email is being changed
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<{ data: Login }>, done: string) => {
    try {
      setBusy(true);
      const res = await fn();
      qc.setQueryData(key, res.data);
      setPassword("");
      setNewEmail(null);
      toast.success(done);
    } catch (e) {
      toast.error(errorText(e, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => api.post(`/staff/${staffId}/login`, { email, password }), "Login created. Share the email and password with the staff member.");
  };
  const reset = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => api.patch(`/staff/${staffId}/login`, { password }), "Password changed.");
  };
  const changeEmail = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => api.patch(`/staff/${staffId}/login`, { email: newEmail }), "Login email changed. The password stays the same.");
  };
  const toggle = () =>
    run(() => api.patch(`/staff/${staffId}/login`, { active: !login?.active }), login?.active ? "Login turned off." : "Login turned on.");

  const roleText = login?.role === "TEACHER" ? "Teacher (mobile app)" : "Office staff (school website)";

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex items-center gap-2 mb-1">
        <KeyRound className="w-5 h-5 text-indigo-600" />
        <h3 className="text-base font-bold text-foreground">Login</h3>
      </div>
      {isLoading ? (
        <Loader2 className="w-5 h-5 animate-spin text-slate-500 mt-3" />
      ) : !login?.has_login ? (
        <>
          <p className="text-sm text-slate-500 mb-4">
            No login yet. Teachers get the teacher app; office and other staff get the school website.
          </p>
          <form onSubmit={create} className="grid gap-3 md:grid-cols-[2fr_2fr_auto]">
            <input required type="email" placeholder="Login email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} autoComplete="off" />
            <PasswordInput required minLength={8} placeholder="Starting password (min 8)" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} autoComplete="new-password" />
            <button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Create login
            </button>
          </form>
        </>
      ) : (
        <>
          <p className="text-sm text-slate-700 mb-4">
            <span className="font-semibold">{login.email}</span> · {roleText} ·{" "}
            <span className={login.active ? "text-green-700 font-medium" : "text-red-700 font-medium"}>
              {login.active ? "On" : "Off"}
            </span>
            {newEmail === null && (
              <button type="button" onClick={() => setNewEmail(login.email || "")} className="ml-3 text-indigo-600 hover:text-indigo-800 underline">Change email</button>
            )}
          </p>
          {newEmail !== null && (
            <form onSubmit={changeEmail} className="flex flex-wrap gap-2 mb-4">
              <input required type="email" aria-label="New login email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={`${inputCls} flex-1 min-w-[220px]`} autoComplete="off" autoFocus />
              <button type="submit" disabled={busy} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">Save email</button>
              <button type="button" onClick={() => setNewEmail(null)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
              <p className="w-full text-xs text-slate-500">They sign in with this email from now on. Password reset codes go to it too.</p>
            </form>
          )}
          <div className="flex flex-wrap gap-3 items-start">
            <form onSubmit={reset} className="flex gap-2 flex-1 min-w-[260px]">
              <PasswordInput required minLength={8} placeholder="New password (min 8)" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} wrapperClassName="flex-1" autoComplete="new-password" />
              <button type="submit" disabled={busy} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40">
                Change password
              </button>
            </form>
            <button type="button" onClick={toggle} disabled={busy}
              className={`rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-40 ${login.active ? "bg-red-50 text-red-700 hover:bg-red-100" : "bg-green-50 text-green-700 hover:bg-green-100"}`}>
              {login.active ? "Turn login off" : "Turn login on"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
