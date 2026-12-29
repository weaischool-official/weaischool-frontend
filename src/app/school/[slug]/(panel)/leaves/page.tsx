"use client";

import React, { useState, useEffect } from "react";
import { CalendarOff, Check, Plus, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { ChangeDates } from "./ChangeDates";
import { StudentLeaves } from "./StudentLeaves";
import { day, FIELD, FILTERS, LABEL, STATUS_CLASS } from "./shared";

interface StaffLeave {
  id: string;
  staff_name: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  total_days: number;
  reason: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  reject_reason: string;
  created_at: string | null;
  casual_leave_balance: number | null;
  sick_leave_balance: number | null;
  earned_leave_balance: number | null;
}

type StaffRow = { id: string; name: string; employee_id: string; casual: number | null; sick: number | null; earned: number | null };
const TYPES = ["casual", "sick", "earned", "unpaid", "maternity", "paternity", "compensatory", "other"];

type Allowed = { casual: number; sick: number; earned: number };

// Days everyone gets in a session; the session change starts the balances again
function LeavesAllowed({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [a, setA] = useState<Record<keyof Allowed, string> | null>(null);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api.get("/leaves/allowance").then((r) => setA({ casual: String(r.data.data.casual), sick: String(r.data.data.sick), earned: String(r.data.data.earned) })).catch(() => toast.error("Could not load the leave days"));
    api.get("/leaves/staff").then((r) => setStaff(r.data.data)).catch(() => toast.error("Could not load the staff list"));
  }, []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!a) return;
    try {
      setSaving(true);
      await api.put("/leaves/allowance", { casual: Number(a.casual), sick: Number(a.sick), earned: Number(a.earned) });
      toast.success("Leave days saved");
      setStaff((await api.get("/leaves/staff")).data.data);
      onSaved();
    } catch (err: any) {
      const d = err?.response?.data?.detail;
      toast.error(typeof d === "string" ? d : "Could not save the leave days");
    } finally {
      setSaving(false);
    }
  };
  if (!a) return null;
  return (
    <form onSubmit={save} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-bold text-foreground">Leave days for one session</h2>
      <p className="text-xs text-slate-500 mt-1">Every staff member gets these days. When a new session starts, leave left over ends and everyone starts with these days again. If you change them now, each balance follows: the new number less the leave already taken this session.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {(["casual", "sick", "earned"] as const).map((k) => (
          <label key={k} className={`${LABEL} capitalize`}>{k}
            <input type="number" required min={0} max={365} step={1} value={a[k]} onChange={(e) => setA({ ...a, [k]: e.target.value })} className={FIELD} />
          </label>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
        </button>
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100">Close</button>
      </div>
      <div className="mt-5 max-h-80 overflow-auto rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr><th className="px-3 py-2 text-left font-medium">Days left now</th><th className="px-3 py-2 text-right font-medium">Casual</th><th className="px-3 py-2 text-right font-medium">Sick</th><th className="px-3 py-2 text-right font-medium">Earned</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((s) => <tr key={s.id}><td className="px-3 py-2 text-slate-900">{s.name}</td><td className="px-3 py-2 text-right">{s.casual ?? "–"}</td><td className="px-3 py-2 text-right">{s.sick ?? "–"}</td><td className="px-3 py-2 text-right">{s.earned ?? "–"}</td></tr>)}
          </tbody>
        </table>
      </div>
    </form>
  );
}

// Leave for somebody who phoned or told the office: approved at once
function AddLeave({ onSaved, onClose }: { onSaved: () => void; onClose: () => void }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [f, setF] = useState({ staff_id: "", leave_type: "casual", from_date: today, to_date: today, reason: "" });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const who = staff.find((s) => s.id === f.staff_id);

  useEffect(() => {
    api.get("/leaves/staff").then((r) => setStaff(r.data.data)).catch(() => toast.error("Could not load the staff list"));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post("/leaves/", f);
      toast.success("Leave added");
      onSaved();
    } catch (err: any) {
      const d = err?.response?.data?.detail;
      toast.error(typeof d === "string" ? d : "Could not add the leave");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-bold text-foreground">Add leave</h2>
      <p className="text-xs text-slate-500 mt-1">For staff who phoned or told the office. The leave is approved at once and marked in staff attendance.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className={LABEL}>Staff member
          <select required value={f.staff_id} onChange={set("staff_id")} className={FIELD}>
            <option value="">Choose…</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.employee_id ? ` (${s.employee_id})` : ""}</option>)}
          </select>
        </label>
        <label className={LABEL}>Type
          <select value={f.leave_type} onChange={set("leave_type")} className={`${FIELD} capitalize`}>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className={LABEL}>From
          <input type="date" required value={f.from_date} className={FIELD}
            onChange={(e) => setF((x) => ({ ...x, from_date: e.target.value, to_date: x.to_date < e.target.value ? e.target.value : x.to_date }))} />
        </label>
        <label className={LABEL}>To
          <input type="date" required min={f.from_date} value={f.to_date} onChange={set("to_date")} className={FIELD} />
        </label>
        <label className={`${LABEL} sm:col-span-2 lg:col-span-4`}>Reason
          <input required minLength={3} maxLength={1000} value={f.reason} onChange={set("reason")} placeholder="For example: phoned at 7:30, has fever" className={FIELD} />
        </label>
      </div>
      {who && <p className="mt-3 text-xs text-slate-500">Balance left: Casual {who.casual ?? "–"} · Sick {who.sick ?? "–"} · Earned {who.earned ?? "–"}</p>}
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Add leave
        </button>
        <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
      </div>
    </form>
  );
}

function StaffLeaves() {
  const [items, setItems] = useState<StaffLeave[]>([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [allowed, setAllowed] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await api.get("/leaves/", { params: filter ? { status: filter } : {} });
      setItems(res.data?.data || []);
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Failed to load staff leaves");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const act = async (l: StaffLeave, action: "approve" | "reject") => {
    const reject_reason = (reasons[l.id] || "").trim();
    if (action === "reject" && !reject_reason) {
      toast.error("Write a reason before rejecting");
      return;
    }
    try {
      setSaving(l.id);
      await api.post(`/leaves/${l.id}/action`, { action, reject_reason: reject_reason || undefined });
      toast.success(action === "approve" ? "Leave approved" : "Leave rejected");
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Could not update leave");
    } finally {
      setSaving(null);
    }
  };

  const cancel = async (l: StaffLeave) => {
    if (!confirm(`Cancel the approved leave of ${l.staff_name || "this person"} (${l.total_days} day${l.total_days === 1 ? "" : "s"})? The leave balance comes back and the On leave marks are removed from staff attendance.`)) return;
    try {
      setSaving(l.id);
      await api.post(`/leaves/${l.id}/cancel`);
      toast.success("Leave cancelled");
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Could not cancel leave");
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
            <CalendarOff className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Staff Leaves</h1>
            <p className="text-sm text-slate-500 mt-1">Leave applied by teachers from the app or added by the office</p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Add leave
          </button>
          <button type="button" onClick={() => setAllowed(true)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">Leave days and balance</button>
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium border transition-all ${
                filter === f.value
                  ? "bg-indigo-600 border-indigo-500 text-white"
                  : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {allowed && <LeavesAllowed onClose={() => setAllowed(false)} onSaved={load} />}
      {adding && <AddLeave onClose={() => setAdding(false)} onSaved={() => { setAdding(false); if (filter !== "approved") setFilter("approved"); else load(); }} />}

      {loading ? (
        <div className="flex justify-center py-24">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-500/30 border-t-indigo-500" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-20 text-center">
          <h3 className="text-lg font-semibold text-foreground">No {filter || ""} leave requests</h3>
          <p className="mt-2 text-sm text-slate-500">Leave that teachers apply for in the app will appear here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((l) => (
            <div key={l.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase ${STATUS_CLASS[l.status] || ""}`}>
                  {l.status}
                </span>
                <span className="rounded-lg bg-slate-100 border border-slate-200 px-2 py-1 text-[11px] text-slate-700 capitalize">
                  {l.leave_type}
                </span>
                <span className="text-xs text-slate-500 ml-auto">
                  {day(l.from_date)}{l.to_date !== l.from_date ? ` – ${day(l.to_date)}` : ""} · {l.total_days} day{l.total_days === 1 ? "" : "s"}
                </span>
              </div>
              <h3 className="text-base font-bold text-foreground">{l.staff_name || "Staff"}</h3>
              <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">{l.reason}</p>
              <p className="text-xs text-slate-500 mt-2">
                Balance left — Casual {l.casual_leave_balance ?? "–"} · Sick {l.sick_leave_balance ?? "–"} · Earned{" "}
                {l.earned_leave_balance ?? "–"} (approving casual/sick/earned uses it up; other types don&apos;t)
              </p>
              {l.status === "rejected" && l.reject_reason ? (
                <p className="text-xs text-rose-700 mt-2">Rejected: {l.reject_reason}</p>
              ) : null}

              {l.status === "approved" ? (
                <>
                <ChangeDates url={`/leaves/${l.id}/dates`} from={l.from_date} to={l.to_date} onSaved={load}
                  note="The leave balance and staff attendance follow the new dates. The teacher gets a notification." />
                <button
                  type="button"
                  disabled={saving === l.id}
                  onClick={() => cancel(l)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                >
                  {saving === l.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                  Cancel leave
                </button>
                </>
              ) : null}

              {l.status === "pending" ? (
                <div className="mt-4 flex flex-col md:flex-row gap-2">
                  <input
                    value={reasons[l.id] || ""}
                    onChange={(e) => setReasons((r) => ({ ...r, [l.id]: e.target.value }))}
                    placeholder="Reason (needed only to reject)…"
                    aria-label={`Reject reason for ${l.staff_name}`}
                    className="flex-1 min-w-0 rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={saving === l.id}
                    onClick={() => act(l, "approve")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    {saving === l.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={saving === l.id}
                    onClick={() => act(l, "reject")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
                  >
                    <X className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function LeavesPage() {
  const [tab, setTab] = useState<"staff" | "students">("staff");
  return (
    <div className="max-w-7xl mx-auto">
      <div role="tablist" aria-label="Whose leave" className="mb-6 inline-flex rounded-xl border border-slate-200 bg-white p-1">
        {([["staff", "Staff"], ["students", "Students"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${tab === key ? "bg-indigo-600 text-white" : "text-slate-700 hover:bg-slate-100"}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === "staff" ? <StaffLeaves /> : <StudentLeaves />}
    </div>
  );
}
