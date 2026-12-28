"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ClipboardCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

interface Plan { id: string; topic: string; plan: string; subject_name: string; classes: string; status: "sent" | "change" | "seen"; remark: string; checked_by_name: string }
interface Register { week: string; teachers: { id: string; name: string; plans: Plan[] }[] }

const STATUS = {
  sent: ["New", "bg-indigo-50 text-indigo-700"], change: ["Change asked", "bg-amber-50 text-amber-700"], seen: ["Seen", "bg-emerald-50 text-emerald-700"],
} as const;
const errMsg = (e: unknown, fb: string) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d : fb;
};
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (s: string, n: number) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return ymd(d); };
const nice = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function PlanCard({ plan }: { plan: Plan }) {
  const qc = useQueryClient();
  const [remark, setRemark] = useState(plan.remark);
  const [asking, setAsking] = useState(false);
  const check = useMutation({
    mutationFn: (status: "seen" | "change") => api.put(`/lesson-plans/${plan.id}/check`, { status, remark: status === "seen" && !asking ? "" : remark }),
    onSuccess: () => { setAsking(false); qc.invalidateQueries({ queryKey: ["lesson-plans"] }); },
    onError: (e) => toast.error(errMsg(e, "Could not save")),
  });
  const [label, color] = STATUS[plan.status];
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-slate-900">{plan.topic}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>{label}</span>
        <span className="text-xs text-slate-500">{plan.classes} · {plan.subject_name}</span>
      </div>
      <p className="mt-1.5 whitespace-pre-line text-sm text-slate-700">{plan.plan}</p>
      {plan.remark && !asking && <p className="mt-2 text-sm text-slate-600"><b>Remark:</b> {plan.remark}{plan.checked_by_name ? ` (${plan.checked_by_name})` : ""}</p>}
      {asking && (
        <label className="mt-3 block text-sm font-medium text-slate-700">What should the teacher change?
          <textarea className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" rows={2} maxLength={500} value={remark} onChange={(e) => setRemark(e.target.value)} />
        </label>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {asking ? (
          <>
            <button type="button" disabled={check.isPending || !remark.trim()} onClick={() => check.mutate("change")} className="h-9 rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">Send to the teacher</button>
            <button type="button" onClick={() => { setAsking(false); setRemark(plan.remark); }} className="h-9 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
          </>
        ) : (
          <>
            {plan.status !== "seen" && <button type="button" disabled={check.isPending} onClick={() => check.mutate("seen")} className="h-9 rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">Mark as seen</button>}
            <button type="button" disabled={check.isPending} onClick={() => setAsking(true)} className="h-9 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">Ask for a change</button>
          </>
        )}
      </div>
    </li>
  );
}

export default function LessonPlansPage() {
  const [week, setWeek] = useState(() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); });
  const { data, error } = useQuery({
    queryKey: ["lesson-plans", week],
    queryFn: () => api.get("/lesson-plans", { params: { week } }).then((r) => r.data.data as Register),
  });
  const sent = data?.teachers.filter((t) => t.plans.length) || [];
  const none = data?.teachers.filter((t) => !t.plans.length) || [];
  const arrow = "grid h-10 w-10 place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900"><ClipboardCheck className="h-6 w-6 text-indigo-600" /> Lesson plans</h1>
          <p className="mt-1 text-sm text-slate-500">Teachers write them in the app under Tools. A plan you marked as seen cannot be changed any more.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={arrow} aria-label="Week before" onClick={() => setWeek(addDays(week, -7))}><ChevronLeft className="h-5 w-5" /></button>
          <span className="min-w-36 text-center text-sm font-medium text-slate-900">{nice(week)} to {nice(addDays(week, 5))}</span>
          <button type="button" className={arrow} aria-label="Week after" onClick={() => setWeek(addDays(week, 7))}><ChevronRight className="h-5 w-5" /></button>
        </div>
      </div>
      {error ? <p className="text-sm text-red-600">{errMsg(error, "Could not load the lesson plans")}</p> : !data ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" /> : (
        <>
          {none.length > 0 && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><b>No plan yet ({none.length}):</b> {none.map((t) => t.name).join(", ")}</p>}
          {sent.map((t) => (
            <section key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-slate-500">{t.name}</h2>
              <ul className="divide-y divide-slate-100">{t.plans.map((p) => <PlanCard key={p.id + p.status} plan={p} />)}</ul>
            </section>
          ))}
          {!data.teachers.length && <p className="text-sm text-slate-500">No teacher has a subject yet. They appear here when the timetable or subject teachers are set.</p>}
        </>
      )}
    </div>
  );
}
