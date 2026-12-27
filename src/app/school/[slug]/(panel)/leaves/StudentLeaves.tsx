"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Check, GraduationCap, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { StudentQuickSearch, type Hit } from "@/components/school/StudentQuickSearch";
import { ChangeDates } from "./ChangeDates";
import { day, FIELD, FILTERS, LABEL, STATUS_CLASS } from "./shared";

interface Leave {
  id: string; student_name: string; class_name: string; section_name: string; leave_type: string;
  start_date: string; end_date: string; reason: string; status: string; remarks: string;
}

const TYPES = ["Sick", "Casual", "Personal", "Emergency"]; // the same choices as in the parent app

const why = (err: any, fallback: string) => {
  const d = err?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
};

// Leave for a child whose family phoned: approved at once
function AddStudentLeave({ slug, onSaved, onClose }: { slug: string; onSaved: () => void; onClose: () => void }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [student, setStudent] = useState<Hit | null>(null);
  const [f, setF] = useState({ leave_type: "Sick", start_date: today, end_date: today, reason: "" });
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) { toast.error("Choose the student first"); return; }
    try {
      setSaving(true);
      await api.post("/leaves/students", { ...f, student_id: student.id });
      toast.success("Leave added");
      onSaved();
    } catch (err) {
      toast.error(why(err, "Could not add the leave"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-bold text-foreground">Add leave for a student</h2>
      <p className="text-xs text-slate-500 mt-1">For a family that phoned or told the office. The leave is approved at once and attendance shows the child as on leave. The family and the class teacher get a notification in the app, and can read the reason there.</p>
      <div className="mt-4">
        {student ? (
          <p className="flex flex-wrap items-center gap-2 text-sm text-foreground">
            <span className="font-semibold">{student.full_name}</span>
            <span className="text-slate-500">{student.class_section || "No class"} · Adm. {student.admission_number}</span>
            <button type="button" onClick={() => setStudent(null)} className="font-semibold text-indigo-700 hover:underline">Change</button>
          </p>
        ) : <StudentQuickSearch slug={slug} onPick={setStudent} />}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className={LABEL}>Type
          <select value={f.leave_type} onChange={(e) => setF((x) => ({ ...x, leave_type: e.target.value }))} className={FIELD}>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className={LABEL}>From
          <input type="date" required value={f.start_date} className={FIELD}
            onChange={(e) => setF((x) => ({ ...x, start_date: e.target.value, end_date: x.end_date < e.target.value ? e.target.value : x.end_date }))} />
        </label>
        <label className={LABEL}>To
          <input type="date" required min={f.start_date} value={f.end_date} onChange={(e) => setF((x) => ({ ...x, end_date: e.target.value }))} className={FIELD} />
        </label>
        <label className={`${LABEL} sm:col-span-3`}>Reason
          <input required minLength={3} maxLength={1000} value={f.reason} onChange={(e) => setF((x) => ({ ...x, reason: e.target.value }))} placeholder="For example: mother phoned, fever" className={FIELD} />
        </label>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Add leave
        </button>
        <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
      </div>
    </form>
  );
}

// Student leave of the whole school. The class teacher normally answers in the app; the office can too.
export function StudentLeaves() {
  const { slug } = useParams<{ slug: string }>();
  const [items, setItems] = useState<Leave[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("pending");
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState("");
  const [adding, setAdding] = useState(false);

  const [older, setOlder] = useState(false); // the server gives 300 at a time
  const [loadingOlder, setLoadingOlder] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    return api.get("/teacher/leaves").then((r) => { setItems(r.data.data); setOlder(r.data.data.length === 300); }).catch((e) => { setFailed(true); toast.error(why(e, "Could not load student leaves")); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const loadOlder = async () => {
    try {
      setLoadingOlder(true);
      const more: Leave[] = (await api.get("/teacher/leaves", { params: { skip: items!.length } })).data.data;
      setItems((x) => [...x!, ...more.filter((m) => !x!.some((l) => l.id === m.id))]);
      setOlder(more.length === 300);
    } catch (e) {
      toast.error(why(e, "Could not load older leaves"));
    } finally {
      setLoadingOlder(false);
    }
  };

  const act = async (id: string, call: () => Promise<unknown>, done: string) => {
    try {
      setSaving(id);
      await call();
      toast.success(done);
    } catch (e) {
      toast.error(why(e, "Could not update the leave"));
    } finally {
      setSaving("");
      load();
    }
  };
  const answer = (l: Leave, action: "APPROVE" | "REJECT") =>
    act(l.id, () => api.post(`/teacher/leaves/${l.id}/action`, { action, remarks: (remarks[l.id] || "").trim() }), action === "APPROVE" ? "Leave approved" : "Leave rejected");
  const cancel = (l: Leave) => {
    if (confirm(`Cancel the approved leave of ${l.student_name}? Days marked as leave go back to absent. The family gets a notification in the app.`)) {
      act(l.id, () => api.post(`/leaves/students/${l.id}/cancel`), "Leave cancelled");
    }
  };

  const shown = (items || []).filter((l) => !filter || l.status.toLowerCase() === filter);
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
            <GraduationCap className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Student Leaves</h1>
            <p className="text-sm text-slate-500 mt-1">Asked by families in the app or added by the office. The class teacher can answer these too.</p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Add leave
          </button>
          {FILTERS.map((x) => (
            <button key={x.value} type="button" aria-pressed={filter === x.value} onClick={() => setFilter(x.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium border ${filter === x.value ? "bg-indigo-600 border-indigo-500 text-white" : "bg-slate-100 border-slate-200 text-slate-700"}`}>
              {x.label}
            </button>
          ))}
        </div>
      </div>

      {adding && <AddStudentLeave slug={slug} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); setFilter("approved"); load(); }} />}

      {!items ? (
        failed ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
            <p className="text-sm text-slate-600">Could not load student leaves.</p>
            <button type="button" onClick={load} className="mt-3 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Try again</button>
          </div>
        ) : <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" aria-label="Loading" /></div>
      ) : !shown.length ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-20 text-center">
          <h3 className="text-lg font-semibold text-foreground">No {filter} student leave</h3>
          <p className="mt-2 text-sm text-slate-500">Leave that families ask for in the app will appear here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {shown.map((l) => {
            const st = l.status.toLowerCase();
            return (
              <div key={l.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <span className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase ${STATUS_CLASS[st] || ""}`}>{st}</span>
                  <span className="rounded-lg bg-slate-100 border border-slate-200 px-2 py-1 text-[11px] text-slate-700">{l.leave_type}</span>
                  <span className="text-xs text-slate-500 ml-auto">{day(l.start_date)}{l.end_date !== l.start_date ? ` – ${day(l.end_date)}` : ""}</span>
                </div>
                <h3 className="text-base font-bold text-foreground">{l.student_name} <span className="text-sm font-normal text-slate-500">{[l.class_name, l.section_name].filter(Boolean).join("-")}</span></h3>
                <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">{l.reason}</p>
                {l.remarks ? <p className="text-xs text-slate-500 mt-2">Answer: {l.remarks}</p> : null}

                {st === "approved" ? (
                  <>
                  <ChangeDates url={`/leaves/students/${l.id}/dates`} from={l.start_date} to={l.end_date} onSaved={load}
                    note="Attendance follows the new dates. The family and the class teacher get a notification." />
                  <button type="button" disabled={!!saving} onClick={() => cancel(l)}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40">
                    {saving === l.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />} Cancel leave
                  </button>
                  </>
                ) : null}
                {st === "pending" ? (
                  <div className="mt-4 flex flex-col md:flex-row gap-2">
                    <input value={remarks[l.id] || ""} onChange={(e) => setRemarks((r) => ({ ...r, [l.id]: e.target.value }))} maxLength={1000}
                      placeholder="Note to the family (optional)" aria-label={`Note to the family of ${l.student_name}`}
                      className="flex-1 min-w-0 rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500" />
                    <button type="button" disabled={!!saving} onClick={() => answer(l, "APPROVE")}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40">
                      {saving === l.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Approve
                    </button>
                    <button type="button" disabled={!!saving} onClick={() => answer(l, "REJECT")}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-40">
                      <X className="w-4 h-4" /> Reject
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      {older && items && (
        <button type="button" disabled={loadingOlder} onClick={loadOlder} className="mt-6 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
          {loadingOlder && <Loader2 className="w-4 h-4 animate-spin" />} Show older leaves
        </button>
      )}
    </>
  );
}
