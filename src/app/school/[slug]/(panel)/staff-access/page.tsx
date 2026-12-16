"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { moduleOn, useModules } from "@/lib/modules";

interface OfficeStaff {
  user_id: string;
  name: string;
  email: string | null;
  employee_id: string | null;
  status: string;
  modules: string[];
}

const errorText = (e: any, fallback: string) =>
  e?.response?.data?.error?.message || e?.response?.data?.detail || fallback;

export default function StaffAccessPage() {
  const { data: schoolModules } = useModules();
  const [pages, setPages] = useState<string[]>([]);
  const [staff, setStaff] = useState<OfficeStaff[]>([]);
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await api.get("/staff/office-access");
      setPages(res.data.pages);
      setStaff(res.data.staff);
      setDraft(Object.fromEntries(res.data.staff.map((s: OfficeStaff) => [s.user_id, s.modules])));
    } catch (e) {
      toast.error(errorText(e, "Could not load office staff"));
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

  const changed = (s: OfficeStaff) => [...(draft[s.user_id] || [])].sort().join() !== [...s.modules].sort().join();

  const save = async (s: OfficeStaff) => {
    try {
      setSaving(s.user_id);
      const res = await api.put(`/staff/office-access/${s.user_id}`, { modules: draft[s.user_id] });
      setStaff((list) => list.map((x) => (x.user_id === s.user_id ? { ...x, modules: res.data.modules } : x)));
      toast.success(`Saved. ${s.name} sees the change after the next page load.`);
    } catch (e) {
      toast.error(errorText(e, "Could not save"));
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-start gap-4 mb-6">
        <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
          <ShieldCheck className="h-6 w-6 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Office Staff Access</h1>
          <p className="text-sm text-slate-500 mt-1">
            Choose which pages each office staff member can open. Unticked pages are hidden and blocked.
            Dashboard, Staff and Classes stay open; admin-only pages (Expenses, Salary, Exams, Settings…) are never shown to office staff.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-24">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-500/30 border-t-indigo-500" />
        </div>
      ) : staff.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-20 text-center">
          <h3 className="text-lg font-semibold text-foreground">No office staff logins yet</h3>
          <p className="mt-2 text-sm text-slate-500">To add one: Staff → open the staff member → Login → Create login.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {staff.map((s) => {
            const mine = draft[s.user_id] || [];
            return (
              <div key={s.user_id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-foreground">{s.name}</h3>
                    <p className="text-xs text-slate-500">
                      {[s.employee_id, s.email].filter(Boolean).join(" · ")}
                      {s.status !== "ACTIVE" ? ` · ${s.status.toLowerCase()}` : ""}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">
                    {shown.filter((p) => mine.includes(p)).length} of {shown.length} pages
                  </span>
                  <button
                    type="button"
                    onClick={() => save(s)}
                    disabled={!changed(s) || saving === s.user_id}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                  >
                    {saving === s.user_id && <Loader2 className="w-4 h-4 animate-spin" />} Save
                  </button>
                </div>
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
