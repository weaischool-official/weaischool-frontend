"use client";

import { PasswordInput } from "@/components/ui/password-input";
import React, { useEffect, useState } from "react";
import { ShieldCheck, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { moduleOn, useModules } from "@/lib/modules";

interface Login {
  user_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  employee_id: string | null;
  active: boolean;
  modules: string[];
}

// Admin-only modules: off for a new login until ticked; once ticked the login works there like the admin
const ADMIN_PAGES = ["exams", "expenses", "salary", "finance_reports", "complaints", "leaves", "transport", "gate", "library"];

const errorText = (e: any, fallback: string) =>
  e?.response?.data?.error?.message || e?.response?.data?.detail || fallback;

const inputCls =
  "rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";
const emptyForm = { first_name: "", last_name: "", email: "", phone: "", password: "" };

export default function ManagementPage() {
  const { data: schoolModules } = useModules();
  const [pages, setPages] = useState<string[]>([]);
  const [logins, setLogins] = useState<Login[]>([]);
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [pwFor, setPwFor] = useState<string | null>(null);
  const [newPw, setNewPw] = useState("");
  const [newEmail, setNewEmail] = useState("");

  const load = async (savedId?: string) => {
    try {
      const res = await api.get("/staff/office-access");
      setPages(res.data.pages);
      setLogins(res.data.staff);
      // ticks of the other people that are not saved yet stay
      setDraft((d) => Object.fromEntries(res.data.staff.map((s: Login) => [s.user_id, (s.user_id !== savedId && d[s.user_id]) || s.modules])));
    } catch (e) {
      toast.error(errorText(e, "Could not load management logins"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // Pages switched off for the whole school are not offered
  const shown = pages.filter((p) => moduleOn(schoolModules, p));
  const label = (key: string) => schoolModules?.find((m) => m.key === key)?.label || key;

  const toggle = (id: string, key: string) =>
    setDraft((d) => ({ ...d, [id]: d[id].includes(key) ? d[id].filter((k) => k !== key) : [...d[id], key] }));

  const changed = (s: Login) => [...(draft[s.user_id] || [])].sort().join() !== [...s.modules].sort().join();

  const act = async (id: string, fn: () => Promise<unknown>, done: string) => {
    try {
      setBusy(id);
      await fn();
      toast.success(done);
      await load(id);
      return true;
    } catch (e) {
      toast.error(errorText(e, "Could not save"));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act("new", () => api.post("/staff/office-access", form), "Login created. Share the email and password with them, then choose their modules below (the everyday ones are on already).")) {
      setForm(emptyForm);
      setShowAdd(false);
    }
  };

  const changePassword = async (e: React.FormEvent, s: Login) => {
    e.preventDefault();
    if (await act(s.user_id, () => api.patch(`/staff/office-access/${s.user_id}`, { password: newPw }), `Password changed for ${s.name}.`)) {
      setPwFor(null);
      setNewPw("");
    }
  };
  const changeEmail = async (e: React.FormEvent, s: Login) => {
    e.preventDefault();
    if (await act(s.user_id, () => api.patch(`/staff/office-access/${s.user_id}`, { email: newEmail }), `Login email changed for ${s.name}. The password stays the same.`)) {
      setPwFor(null);
    }
  };

  const remove = (s: Login) => {
    if (!confirm(`Remove the login of ${s.name}? They are signed out and cannot sign in again. Receipts and other work they did keep their name. This cannot be undone.`)) return;
    act(s.user_id, () => api.delete(`/staff/office-access/${s.user_id}`), `Login of ${s.name} removed.`);
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-wrap items-start gap-4 mb-6">
        <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
          <ShieldCheck className="h-6 w-6 text-indigo-600" />
        </div>
        <div className="flex-1 min-w-[240px]">
          <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Management</h1>
          <p className="text-sm text-slate-500 mt-1">
            Create logins for your management and office team, and choose the modules each one can use. Unticked
            modules are hidden and blocked. Modules marked <span className="font-semibold text-amber-700">admin</span> give
            the same rights as you in that module and are off until you tick them.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <UserPlus className="w-4 h-4" /> Add login
        </button>
      </div>

      {showAdd && (
        <form onSubmit={create} className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input required aria-label="First name" placeholder="First name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className={inputCls} />
          <input aria-label="Last name" placeholder="Last name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className={inputCls} />
          <input aria-label="Phone" placeholder="Phone" inputMode="tel" maxLength={15} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
          <input required type="email" aria-label="Login email" placeholder="Login email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} autoComplete="off" />
          <PasswordInput required minLength={8} aria-label="Starting password (min 8)" placeholder="Starting password (min 8)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} autoComplete="new-password" />
          <div className="flex gap-2">
            <button type="submit" disabled={busy === "new"} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
              {busy === "new" && <Loader2 className="w-4 h-4 animate-spin" />} Create login
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex justify-center py-24">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-500/30 border-t-indigo-500" />
        </div>
      ) : logins.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-20 text-center">
          <h3 className="text-lg font-semibold text-foreground">No management logins yet</h3>
          <p className="mt-2 text-sm text-slate-500">Click Add login to create one.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {logins.map((s) => {
            const mine = draft[s.user_id] || [];
            return (
              <div key={s.user_id} className={`rounded-2xl border bg-white p-4 ${s.active ? "border-slate-200" : "border-red-200 opacity-75"}`}>
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <div className="flex-1 min-w-[200px]">
                    <h3 className="text-base font-bold text-foreground">
                      {s.name}{" "}
                      <span className={`ml-1 text-xs font-medium ${s.active ? "text-green-700" : "text-red-700"}`}>
                        {s.active ? "On" : "Off"}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 break-all">{[s.employee_id, s.email, s.phone].filter(Boolean).join(" · ")}</p>
                  </div>
                  <span className="text-xs text-slate-500">
                    {shown.filter((p) => mine.includes(p)).length} of {shown.length} modules
                  </span>
                  <button
                    type="button"
                    onClick={() => { setPwFor(pwFor === s.user_id ? null : s.user_id); setNewPw(""); setNewEmail(s.email || ""); }}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Change email / password
                  </button>
                  <button
                    type="button"
                    disabled={busy === s.user_id}
                    onClick={() => act(s.user_id, () => api.patch(`/staff/office-access/${s.user_id}`, { active: !s.active }), s.active ? "Login turned off." : "Login turned on.")}
                    className={`rounded-xl px-3 py-2 text-sm font-medium disabled:opacity-40 ${s.active ? "bg-red-50 text-red-700 hover:bg-red-100" : "bg-green-50 text-green-700 hover:bg-green-100"}`}
                  >
                    {s.active ? "Turn off" : "Turn on"}
                  </button>
                  <button
                    type="button"
                    disabled={busy === s.user_id}
                    onClick={() => remove(s)}
                    className="rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    onClick={() => act(s.user_id, () => api.put(`/staff/office-access/${s.user_id}`, { modules: draft[s.user_id] }), `Saved. ${s.name} sees the change after the next page load.`)}
                    disabled={!changed(s) || busy === s.user_id}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                  >
                    {busy === s.user_id && <Loader2 className="w-4 h-4 animate-spin" />} Save
                  </button>
                </div>
                {pwFor === s.user_id && (<>
                  <form onSubmit={(e) => changeEmail(e, s)} className="flex flex-wrap gap-2 mb-2">
                    <input required type="email" aria-label="Login email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={`${inputCls} flex-1 min-w-[220px]`} autoComplete="off" />
                    <button type="submit" disabled={busy === s.user_id || newEmail.trim().toLowerCase() === s.email} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
                      Save email
                    </button>
                  </form>
                  <form onSubmit={(e) => changePassword(e, s)} className="flex flex-wrap gap-2 mb-3">
                    <PasswordInput required minLength={8} placeholder="New password (min 8)" value={newPw} onChange={(e) => setNewPw(e.target.value)} className={inputCls} wrapperClassName="flex-1 min-w-[220px]" autoComplete="new-password" />
                    <button type="submit" disabled={busy === s.user_id} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
                      Set password
                    </button>
                  </form>
                </>)}
                <div className="flex flex-wrap gap-2">
                  {shown.map((p) => (
                    <label
                      key={p}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm cursor-pointer ${
                        mine.includes(p) ? "border-indigo-300 bg-indigo-50 text-indigo-900" : "border-slate-200 text-slate-500"
                      }`}
                    >
                      <input type="checkbox" checked={mine.includes(p)} onChange={() => toggle(s.user_id, p)} />
                      {label(p)}
                      {ADMIN_PAGES.includes(p) && <span className="text-[10px] font-semibold uppercase text-amber-700">admin</span>}
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
