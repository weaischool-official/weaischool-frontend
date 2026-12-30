// Members: the owner's own team for this panel. Add logins, choose sections (view / edit), watch what they do.
// Backend: routers/sa_members.py (owner only); access rules in app/utils/sa_members.py.

"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, LogOut, Monitor, Smartphone, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { membersApi } from "@/lib/api";
import { LoadError } from "@/components/shared/LoadError";
import { PasswordInput } from "@/components/ui/password-input";
import { CodeAccess, CodeAccessSetup } from "./CodeAccess";

type Level = "view" | "edit";
interface Session { id: string; kind: string; label: string; ip: string; created_at: string; last_seen: string }
interface Member {
  id: string; email: string; first_name: string; last_name: string; phone: string; active: boolean;
  sections: Record<string, Level>; last_login: string | null; last_activity: string | null; sessions: Session[];
}
interface Row {
  id: string; at: string; action: string; section: string | null; description: string; ip: string | null; device: string | null;
  success: boolean; error: string | null; old: unknown; new: unknown; user_id: string; name: string; email: string;
  deleted: boolean; school: string | null;
}

const errorText = (e: any, fallback: string) => e?.response?.data?.error?.message || e?.response?.data?.detail || fallback;
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const nice = (s: string) => s.replaceAll("_", " ").toLowerCase();
const inputCls =
  "rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";
const selectCls = "h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700";
const emptyForm = { first_name: "", last_name: "", email: "", phone: "", password: "" };
const PER_PAGE = 50;

export default function MembersPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["members"], queryFn: async () => (await membersApi.list()).data });
  const members: Member[] = data?.members ?? [];
  const sections: { key: string; label: string }[] = data?.sections ?? [];

  const [draft, setDraft] = useState<Record<string, Record<string, Level>>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [newSections, setNewSections] = useState<Record<string, Level>>({});
  const [pwFor, setPwFor] = useState<string | null>(null);
  const [newPw, setNewPw] = useState("");
  // Add member step 2: the code emailed to the new member's address
  const [invite, setInvite] = useState<{ id: string; email: string; hint: string } | null>(null);
  const [inviteCode, setInviteCode] = useState("");
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (data) setDraft(Object.fromEntries(data.members.map((m: Member) => [m.id, m.sections])));
  }, [data]);

  const act = async (id: string, fn: () => Promise<unknown>, done: string) => {
    try {
      setBusy(id);
      const res = (await fn()) as { data?: { warning?: string | null } };
      toast.success(done);
      if (res?.data?.warning) toast.error(res.data.warning, { duration: 60000, closeButton: true });
      qc.invalidateQueries({ queryKey: ["code-access"] });
      await qc.invalidateQueries({ queryKey: ["members"] });
      await qc.invalidateQueries({ queryKey: ["member-activity"] });
      return true;
    } catch (e) {
      toast.error(errorText(e, "Could not save"));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const sendInvite = async () => {
    setBusy("new");
    try {
      const res = await membersApi.emailCode(form.email.trim());
      setInvite({ id: res.data.challenge_id, email: form.email.trim().toLowerCase(), hint: res.data.email_hint });
      setInviteCode("");
      setResendIn(res.data.resend_in ?? 60);
      toast.success("Code sent to the member's email. Ask them for it.");
    } catch (e) {
      toast.error(errorText(e, "Could not send the code"));
    } finally {
      setBusy(null);
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password.length < 8) return toast.error("Password must be at least 8 characters.");
    if (form.phone.trim() && !/^(\+?91)?[6-9]\d{9}$/.test(form.phone.replace(/[\s-]/g, ""))) return toast.error("Enter a valid 10-digit mobile number.");
    // A changed email needs a new code
    if (!invite || invite.email !== form.email.trim().toLowerCase()) return sendInvite();
    if (!/^\d{6}$/.test(inviteCode)) return toast.error("Enter the 6-digit code the member got by email.");
    if (await act("new", () => membersApi.add({ ...form, sections: newSections, challenge_id: invite.id, code: inviteCode }),
      "Member added. Share the email and password with them.")) {
      setForm(emptyForm);
      setNewSections({});
      setInvite(null);
      setInviteCode("");
      setShowAdd(false);
    }
  };

  const resendInvite = async () => {
    if (!invite) return;
    try {
      const res = await membersApi.resendEmailCode(invite.id);
      setResendIn(res.data?.resend_in ?? 60);
      toast.success("A new code has been sent");
    } catch (e) {
      toast.error(errorText(e, "Could not send the code"));
    }
  };

  const codeStep = !!invite && invite.email === form.email.trim().toLowerCase();

  const same = (a: Record<string, Level> = {}, b: Record<string, Level> = {}) =>
    JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <div className="flex flex-wrap items-start gap-4 mb-6">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100">
            <Users className="h-6 w-6 text-indigo-600" />
          </div>
          <div className="flex-1 min-w-[240px]">
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Members</h1>
            <p className="text-sm text-slate-500 mt-1">
              Your team for this panel. Choose which sections each member can open: <b>View</b> = look only,{" "}
              <b>Edit</b> = can make changes. Sections not given are hidden and blocked. Members, Activity Log and
              Settings are only for you. Everything members do is recorded below; they cannot see this log. <b>Code access</b>{" "}
              lets a developer open the backend, website or app code on GitHub; turning a member off or deleting them removes it.
            </p>
          </div>
          <button type="button" onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            <UserPlus className="w-4 h-4" /> Add member
          </button>
        </div>

        {showAdd && (
          <form onSubmit={create} className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 mb-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input required placeholder="First name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className={inputCls} />
              <input placeholder="Last name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className={inputCls} />
              <input placeholder="Phone" inputMode="tel" maxLength={15} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
              <input required type="email" placeholder="Login email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} autoComplete="off" />
              <PasswordInput required minLength={8} placeholder="Password (min 8)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} autoComplete="new-password" />
            </div>
            <SectionPicker sections={sections} value={newSections} onChange={setNewSections} />
            {codeStep && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-indigo-200 bg-white p-3">
                <p className="text-sm text-slate-600 flex-1 min-w-[220px]">
                  We emailed a 6-digit code to <b>{invite.hint}</b>. Ask the member for it. It is valid for 10 minutes.
                </p>
                <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="Code" aria-label="Code from the member's email"
                  value={inviteCode} onChange={(e) => setInviteCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className={`${inputCls} w-32 text-center tracking-[0.3em]`} />
                <button type="button" onClick={resendInvite} disabled={resendIn > 0}
                  className="text-sm text-indigo-600 hover:text-indigo-800 disabled:text-slate-400">
                  {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <button type="submit" disabled={busy === "new"} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
                {busy === "new" && <Loader2 className="w-4 h-4 animate-spin" />} {codeStep ? "Verify code and add member" : "Send code to member's email"}
              </button>
              <button type="button" onClick={() => { setShowAdd(false); setInvite(null); }} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
            </div>
          </form>
        )}

        <CodeAccessSetup />

        {isLoading ? (
          <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" /></div>
        ) : isError && !data ? <LoadError onRetry={refetch} /> : members.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
            <h3 className="text-lg font-semibold text-foreground">No members yet</h3>
            <p className="mt-2 text-sm text-slate-500">Click Add member to give someone from your team a login.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {members.map((m) => {
              const name = `${m.first_name} ${m.last_name}`.trim();
              return (
                <div key={m.id} className={`rounded-2xl border bg-white p-4 space-y-3 ${m.active ? "border-slate-200" : "border-red-200 opacity-80"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex-1 min-w-[200px]">
                      <h3 className="text-base font-bold text-foreground">
                        {name}{" "}
                        <span className={`ml-1 text-xs font-medium ${m.active ? "text-green-700" : "text-red-700"}`}>{m.active ? "On" : "Off"}</span>
                      </h3>
                      <p className="text-xs text-slate-500">{[m.email, m.phone].filter(Boolean).join(" · ")}</p>
                      <p className="text-xs text-slate-500">Last login {when(m.last_login)} · Last activity {when(m.last_activity)}</p>
                    </div>
                    <button type="button" onClick={() => { setPwFor(pwFor === m.id ? null : m.id); setNewPw(""); }}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">Reset password</button>
                    <button type="button" disabled={busy === m.id}
                      onClick={() => act(m.id, () => membersApi.update(m.id, { active: !m.active }), m.active ? `${name} turned off and logged out.` : `${name} turned on.`)}
                      className={`rounded-xl px-3 py-2 text-sm font-medium disabled:opacity-40 ${m.active ? "bg-red-50 text-red-700 hover:bg-red-100" : "bg-green-50 text-green-700 hover:bg-green-100"}`}>
                      {m.active ? "Turn off" : "Turn on"}
                    </button>
                    <button type="button" disabled={busy === m.id}
                      onClick={() => { if (confirm(`Delete ${name}? Their login stops working. Their activity log is kept.`)) act(m.id, () => membersApi.remove(m.id), `${name} deleted.`); }}
                      className="rounded-xl p-2 text-red-600 hover:bg-red-50 disabled:opacity-40" aria-label={`Delete ${name}`}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {pwFor === m.id && (
                    <form onSubmit={async (e) => { e.preventDefault(); if (await act(m.id, () => membersApi.setPassword(m.id, newPw), `New password set. ${name} is logged out everywhere.`)) { setPwFor(null); setNewPw(""); } }}
                      className="flex flex-wrap gap-2">
                      <PasswordInput required minLength={8} placeholder="New password (min 8)" value={newPw} onChange={(e) => setNewPw(e.target.value)} className={inputCls} wrapperClassName="flex-1 min-w-[220px]" autoComplete="new-password" />
                      <button type="submit" disabled={busy === m.id} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">Set password</button>
                    </form>
                  )}

                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex-1"><SectionPicker sections={sections} value={draft[m.id] || {}} onChange={(v) => setDraft((d) => ({ ...d, [m.id]: v }))} /></div>
                    <button type="button" disabled={same(draft[m.id], m.sections) || busy === m.id}
                      onClick={() => act(m.id, () => membersApi.update(m.id, { sections: draft[m.id] || {} }), `Access saved for ${name}.`)}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
                      {busy === m.id && <Loader2 className="w-4 h-4 animate-spin" />} Save access
                    </button>
                  </div>

                  <CodeAccess memberId={m.id} name={name} active={m.active} />

                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <p className="flex-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Logged in on {m.sessions.length} device(s)</p>
                      {m.sessions.length > 0 && (
                        <button type="button" disabled={busy === m.id}
                          onClick={() => act(m.id, () => membersApi.signOut(m.id), `${name} logged out everywhere.`)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-40">
                          <LogOut className="w-3.5 h-3.5" /> Log out everywhere
                        </button>
                      )}
                    </div>
                    {m.sessions.length === 0 ? <p className="text-xs text-slate-500">Not logged in anywhere.</p> : (
                      <ul className="space-y-1">
                        {m.sessions.map((s) => (
                          <li key={s.id} className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                            {s.kind === "phone" ? <Smartphone className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
                            <span className="font-medium">{s.label}</span>
                            <span>IP {s.ip || "—"}</span>
                            <span>· since {when(s.created_at)} · last seen {when(s.last_seen)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Activity members={members} />
    </div>
  );
}

function SectionPicker({ sections, value, onChange }: {
  sections: { key: string; label: string }[]; value: Record<string, Level>; onChange: (v: Record<string, Level>) => void;
}) {
  const set = (key: string, level: string) => {
    const next = { ...value };
    if (level) next[key] = level as Level; else delete next[key];
    onChange(next);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {sections.map((s) => (
        <label key={s.key} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${value[s.key] ? "border-indigo-300 bg-indigo-50 text-indigo-900" : "border-slate-200 text-slate-500"}`}>
          {s.label}
          <select value={value[s.key] || ""} onChange={(e) => set(s.key, e.target.value)} className="bg-transparent text-xs font-medium focus:outline-none" aria-label={`${s.label} access`}>
            <option value="">No access</option>
            <option value="view">View</option>
            <option value="edit">Edit</option>
          </select>
        </label>
      ))}
    </div>
  );
}

function Activity({ members }: { members: Member[] }) {
  const [userId, setUserId] = useState("");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 400); return () => clearTimeout(t); }, [search]);
  useEffect(() => setPage(1), [userId, action, from, to, failed, q]);

  const params: Record<string, string | number | boolean> = { page, per_page: PER_PAGE };
  if (userId) params.user_id = userId;
  if (action) params.action = action;
  if (from) params.date_from = from;
  if (to) params.date_to = to;
  if (failed) params.failed = true;
  if (q) params.search = q;

  const { data, isLoading, isError } = useQuery({
    queryKey: ["member-activity", params],
    queryFn: async () => (await membersApi.activity(params)).data,
  });
  const rows: Row[] = data?.items ?? [];
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PER_PAGE));

  return (
    <div>
      <h2 className="text-lg font-bold text-foreground mb-1">What members did</h2>
      <p className="text-sm text-slate-500 mb-3">Logins, failed logins, logouts, every page opened (once per 10 minutes), every change and every refused try, with IP and device. School changes show before / after.</p>
      <div className="flex flex-wrap gap-2 mb-3">
        <select value={userId} onChange={(e) => setUserId(e.target.value)} className={selectCls} aria-label="Member">
          <option value="">All members</option>
          {members.map((m) => <option key={m.id} value={m.id}>{`${m.first_name} ${m.last_name}`.trim()}</option>)}
        </select>
        <select value={action} onChange={(e) => setAction(e.target.value)} className={selectCls} aria-label="Action">
          <option value="">All actions</option>
          {(data?.actions ?? []).map((a: string) => <option key={a} value={a}>{nice(a)}</option>)}
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={selectCls} aria-label="From date" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={selectCls} aria-label="To date" />
        <input placeholder="Search text or school" value={search} onChange={(e) => setSearch(e.target.value)} className={`${selectCls} flex-1 min-w-[160px]`} />
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={failed} onChange={(e) => setFailed(e.target.checked)} /> Only failed / refused</label>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Member</th><th className="px-3 py-2">Action</th><th className="px-3 py-2">What</th><th className="px-3 py-2">IP / device</th></tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={5} className="px-3 py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-600" /></td></tr>
            ) : isError ? (
              <tr><td colSpan={5} className="px-3 py-10 text-center text-red-600">Could not load the activity.</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={5} className="px-3 py-10 text-center text-slate-500">Nothing recorded for these filters.</td></tr>
            ) : rows.map((r) => {
              const filled = (v: unknown) => !!v && typeof v === "object" && Object.keys(v).length > 0;
              const changes = r.section !== "auth" && (filled(r.old) || filled(r.new));
              return (
                <React.Fragment key={r.id}>
                  <tr className={`border-t border-slate-100 ${r.success ? "" : "bg-red-50/60"}`}>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-600">{when(r.at)}</td>
                    <td className="px-3 py-2"><span className="font-medium">{r.name}</span>{r.deleted && <span className="ml-1 text-xs text-red-600">(deleted)</span>}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={r.success ? "text-slate-800" : "text-red-700 font-medium"}>{nice(r.action)}</span>
                      {!r.success && r.error && <div className="text-xs text-red-600">{r.error}</div>}
                    </td>
                    <td className="px-3 py-2">
                      {r.description}{r.school && <span className="text-slate-500"> · {r.school}</span>}
                      {changes && (
                        <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} className="ml-2 text-xs text-indigo-600 hover:underline">
                          {open === r.id ? "Hide changes" : "Before / after"}
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500 whitespace-nowrap">{r.ip || "—"}{r.device && <div>{r.device}</div>}</td>
                  </tr>
                  {open === r.id && (
                    <tr className="bg-slate-50"><td colSpan={5} className="px-3 py-2">
                      <div className="grid gap-2 sm:grid-cols-2 text-xs">
                        <div><p className="font-semibold text-slate-500 mb-1">Before</p><pre className="whitespace-pre-wrap break-all">{r.old ? JSON.stringify(r.old, null, 2) : "—"}</pre></div>
                        <div><p className="font-semibold text-slate-500 mb-1">After</p><pre className="whitespace-pre-wrap break-all">{r.new ? JSON.stringify(r.new, null, 2) : "—"}</pre></div>
                      </div>
                    </td></tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between mt-3 text-sm text-slate-600">
        <span>{data?.total ?? 0} entries</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-1 disabled:opacity-40">Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-1 disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  );
}
