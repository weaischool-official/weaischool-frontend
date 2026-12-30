"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarClock, Eye, Loader2, RotateCcw, CheckCircle2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import SeatsNote from "@/components/school/students/SeatsNote";

// Plan: docs/session-change-plan.html. Backend: routers/session_change.py
interface Exam { id: string; name: string; type: string; published: boolean; results: number }
interface Final { ready: boolean; formula: string; waiting: string; uncounted: string[] }
interface Section { id: string; name: string; capacity: number | null }
interface Cls { id: string; name: string; level: number; sections: Section[]; exams: Exam[]; default_exam_id: string | null; default_choice?: string | null; final?: Final }
interface Year { id?: string; name: string; start_date: string; end_date: string }
interface LastChange { from_year: string; to_year: string; students: number; can_undo: boolean; in_use: string[] }
interface FeeCopy { from_year: string; rates: number; to_copy: number }
interface Overview { current_year: Year; next_year: Year; classes: Cls[]; last_change: LastChange | null; fee_copy: FeeCopy | null; leave_allowance?: { casual: number; sick: number; earned: number } }
interface Row {
  id: string; name: string; admission_number: string; roll: string; class_id: string; section_id: string;
  exam_id: string | null; result: string | null; percentage: number | null;
  outcome: string; to_section_id: string | null; notes: string[]; left_on?: string;
}

const OUTCOMES: [string, string][] = [["promoted", "Promote"], ["detained", "Detain (same class)"], ["graduated", "Pass out"], ["transferred", "Left / TC"], ["dropped", "Dropout"]];
const input = "rounded-lg bg-white border border-slate-200 px-2.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-indigo-500";
const card = "rounded-2xl border border-slate-200 bg-white p-5";
const btn = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-40";
const errMsg = (e: any, fb: string) => {
  const d = e?.response?.data?.detail;
  return typeof d === "string" ? d : Array.isArray(d) ? d.map((x: any) => x.msg).join(", ") : e?.response?.data?.error?.message || fb;
};
const body = (r: any) => r.data?.data ?? r.data;

export default function SessionChangePage() {
  const { slug } = useParams() as { slug: string };
  const [ov, setOv] = useState<Overview | null>(null);
  const [year, setYear] = useState<Year>({ name: "", start_date: "", end_date: "" });
  const [examIds, setExamIds] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<Row[] | null>(null);
  const [skipped, setSkipped] = useState<{ id: string; name: string; reason: string }[]>([]);
  const [renumber, setRenumber] = useState(true);
  const [onlyAttention, setOnlyAttention] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Record<string, number> | null>(null);
  const [pct, setPct] = useState("0");

  const load = () => api.get("/session-change").then((r) => {
    const d: Overview = body(r);
    setOv(d);
    setYear(d.next_year);
    setExamIds(Object.fromEntries(d.classes.map((c) => [c.id, c.default_choice ?? c.default_exam_id ?? ""])));
    setRows(null);
  }).catch((e) => toast.error(errMsg(e, "Could not load session details")));
  useEffect(() => { load(); }, []);

  const classOf = useMemo(() => Object.fromEntries((ov?.classes || []).map((c) => [c.id, c])), [ov]);
  const secLabel = (c: Cls, s: Section) => `${c.name}${s.name ? ` - ${s.name}` : ""}`;

  const preview = async () => {
    try {
      setBusy(true);
      const r = await api.post("/session-change/preview", { exam_ids: examIds, new_start_date: year.start_date });
      setRows(body(r).students);
      setSkipped(body(r).skipped);
      setDone(null);
    } catch (e) { toast.error(errMsg(e, "Could not make the preview")); }
    finally { setBusy(false); }
  };

  const set = (id: string, patch: Partial<Row>) => setRows((rs) => rs!.map((r) => {
    if (r.id !== id) return r;
    const next = { ...r, ...patch };
    if (patch.outcome) next.to_section_id = patch.outcome === "detained" ? r.section_id : patch.outcome === "promoted" ? (r.outcome === "promoted" ? r.to_section_id : null) : null;
    return next;
  }));

  // Section choices: promote = any higher class, detain = same class
  const choices = (r: Row) => {
    const from = classOf[r.class_id];
    if (!ov || !from) return [];
    const ok = (c: Cls) => (r.outcome === "promoted" ? c.level > from.level : c.id === from.id);
    return ov.classes.filter(ok).flatMap((c) => c.sections.map((s) => ({ id: s.id, label: secLabel(c, s) })));
  };

  const needsSection = (r: Row) => (r.outcome === "promoted" || r.outcome === "detained") && !r.to_section_id;
  const missing = (rows || []).filter(needsSection).length;
  const counts = (rows || []).reduce<Record<string, number>>((a, r) => ({ ...a, [r.outcome]: (a[r.outcome] || 0) + 1 }), {});
  const goingTo = (rows || []).reduce<Record<string, number>>((a, r) => (r.to_section_id ? { ...a, [r.to_section_id]: (a[r.to_section_id] || 0) + 1 } : a), {});
  const shown = (rows || []).filter((r) => !onlyAttention || r.notes.length || needsSection(r) || r.outcome !== "promoted");

  const apply = async () => {
    if (!ov?.current_year.id || !rows) return;
    const monthsLeft = Math.floor((Date.parse(ov.current_year.end_date) - Date.now()) / (30 * 864e5));
    const early = monthsLeft >= 1 ? `Session ${ov.current_year.name} still has about ${monthsLeft} month${monthsLeft > 1 ? "s" : ""} left. After this, attendance, exams and fees go into ${year.name}.\n\n` : "";
    if (!confirm(`${early}Start session ${year.name}? ${rows.length} students will be moved as shown. Staff leave balances start again. You can undo only until the new session has attendance, fees or marks.`)) return;
    try {
      setBusy(true);
      const r = await api.post("/session-change/apply", {
        from_year_id: ov.current_year.id, new_year: year, renumber_rolls: renumber,
        decisions: rows.map((x) => ({
          student_id: x.id, outcome: x.outcome, to_section_id: x.to_section_id, exam_id: x.exam_id, percentage: x.percentage,
          left_on: x.outcome === "transferred" || x.outcome === "dropped" ? x.left_on || null : null,
        })),
      });
      setDone(body(r).counts);
      toast.success(`Session ${body(r).new_year} started`);
      load();
    } catch (e) { toast.error(errMsg(e, "Could not change the session")); }
    finally { setBusy(false); }
  };

  const undo = async () => {
    if (!confirm("Undo the last session change? Students go back to their old classes and roll numbers.")) return;
    try {
      setBusy(true);
      const r = await api.post("/session-change/undo");
      toast.success(`Back to session ${body(r).back_to}`);
      setDone(null);
      load();
    } catch (e) { toast.error(errMsg(e, "Could not undo")); }
    finally { setBusy(false); }
  };

  const copyFees = async () => {
    const p = Number(pct) || 0;
    if (!confirm(`Copy ${ov?.fee_copy?.to_copy} fee rates from ${ov?.fee_copy?.from_year}${p ? ` with ${p}% increase` : ""}? Rates already set for ${ov?.current_year.name} are kept.`)) return;
    try {
      setBusy(true);
      const r = await api.post("/session-change/copy-fees", { increase_percent: p });
      toast.success(`${body(r).copied} fee rates copied. Check them on the Fees page.`);
      load();
    } catch (e) { toast.error(errMsg(e, "Could not copy fee rates")); }
    finally { setBusy(false); }
  };

  if (!ov) return <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" /></div>;
  const lc = ov.last_change;
  const fc = ov.fee_copy;

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <Link href={`/school/${slug}/settings`} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="w-4 h-4" /> Settings</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><CalendarClock className="w-6 h-6 text-indigo-600" /> Session change</h1>
        <p className="text-sm text-slate-500 mt-1">Current session: <b className="text-slate-800">{ov.current_year.name}</b> ({ov.current_year.start_date} to {ov.current_year.end_date}). Nothing changes until you press Start new session.</p>
      </div>

      {done && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>New session started. {Object.entries(done).map(([k, n]) => `${n} ${OUTCOMES.find(([v]) => v === k)?.[1].toLowerCase() || k}`).join(", ")}. Next: copy the fee rates below. Timetable and bus routes carry over as they are; change them only if needed.</span>
        </div>
      )}
      {lc && (
        <div className={`${card} flex flex-wrap items-center gap-3`}>
          <p className="text-sm text-slate-700 flex-1">Last change: <b>{lc.from_year} → {lc.to_year}</b>, {lc.students} students.
            {!lc.can_undo && <span className="text-slate-500"> Cannot be undone: the new session already has {lc.in_use.join(", ")}.</span>}</p>
          <button type="button" disabled={busy || !lc.can_undo} onClick={undo} className={`${btn} border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100`}>
            <RotateCcw className="w-4 h-4" /> Undo
          </button>
        </div>
      )}

      {fc && fc.rates > 0 && (
        <div className={card}>
          <h2 className="font-semibold text-slate-900">Fee rates for {ov.current_year.name}</h2>
          {fc.to_copy > 0 ? (
            <>
              <p className="text-sm text-slate-600 mt-1">{fc.to_copy} of {fc.from_year}&apos;s {fc.rates} fee rates are not set for this session yet. Copy them, with an increase if you like. Amounts are rounded to whole rupees; rates you already set are kept.</p>
              <div className="flex flex-wrap items-end gap-3 mt-3">
                <label className="text-xs text-slate-500">Increase %<input type="number" min={0} max={100} step="0.5" className={`${input} w-28 mt-1 block`} value={pct} onChange={(e) => setPct(e.target.value)} /></label>
                <button type="button" disabled={busy || Number(pct) < 0 || Number(pct) > 100} onClick={copyFees} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}>Copy fee rates</button>
              </div>
            </>
          ) : <p className="text-sm text-slate-600 mt-1">All fee rates of {fc.from_year} are set for this session. Change amounts on the Fees page.</p>}
        </div>
      )}

      <div className={card}>
        <h2 className="font-semibold text-slate-900 mb-3">1. New session</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="text-xs text-slate-500">Name<input className={`${input} w-full mt-1`} value={year.name} maxLength={20} onChange={(e) => setYear({ ...year, name: e.target.value })} /></label>
          <label className="text-xs text-slate-500">Starts<input type="date" className={`${input} w-full mt-1`} value={year.start_date} onChange={(e) => setYear({ ...year, start_date: e.target.value })} /></label>
          <label className="text-xs text-slate-500">Ends<input type="date" className={`${input} w-full mt-1`} value={year.end_date} onChange={(e) => setYear({ ...year, end_date: e.target.value })} /></label>
        </div>
      </div>

      <div className={card}>
        <h2 className="font-semibold text-slate-900">2. What decides pass / fail</h2>
        <p className="text-xs text-slate-500 mb-3">Pass → next class, same section. Fail → stays in the class. No result → promoted, and shown for you to check.
          <br /><b>Final result of the year</b> counts every exam by its Final % (Exams &gt; Settings). A student passes when every subject and the total reach the pass mark over the whole year.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ov.classes.map((c) => (
            <label key={c.id} className="text-xs text-slate-500">{c.name}
              <select className={`${input} w-full mt-1`} value={examIds[c.id] || ""} onChange={(e) => setExamIds({ ...examIds, [c.id]: e.target.value })}>
                <option value="">No exam (decide by hand)</option>
                {c.final?.formula && <option value="final" disabled={!c.final.ready}>Final result of the year{c.final.ready ? "" : " · not ready"}</option>}
                {c.exams.map((x) => <option key={x.id} value={x.id} disabled={!x.published}>{x.name}{x.published ? ` · ${x.results} results` : " · not published"}</option>)}
              </select>
              {c.final?.formula && (
                <span className={`block mt-1 ${c.final.waiting || c.final.uncounted.length ? "text-amber-700" : ""}`}>
                  {c.final.waiting || c.final.formula}{c.final.uncounted.length > 0 && `. Not counted: ${c.final.uncounted.join(", ")}`}
                </span>
              )}
            </label>
          ))}
        </div>
        <button type="button" disabled={busy || !year.start_date} onClick={preview} className={`${btn} mt-4 bg-indigo-600 text-white hover:bg-indigo-700`}>
          {busy && !rows ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />} {rows ? "Preview again" : "Preview"}
        </button>
      </div>

      {rows && (
        <div className={card}>
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <h2 className="font-semibold text-slate-900 flex-1">3. Who goes where ({rows.length} students)</h2>
            <label className="text-sm text-slate-700 flex items-center gap-2"><input type="checkbox" checked={onlyAttention} onChange={(e) => setOnlyAttention(e.target.checked)} /> Only those to check</label>
          </div>
          <p className="text-xs text-slate-500 mb-3">{OUTCOMES.map(([k, l]) => counts[k] ? `${l}: ${counts[k]}` : "").filter(Boolean).join(" · ")}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[760px]">
              <thead className="text-left text-xs uppercase text-slate-500"><tr>
                <th className="p-2">Student</th><th className="p-2">Now</th><th className="p-2">Result</th><th className="p-2">Action</th><th className="p-2">New section / date</th>
              </tr></thead>
              <tbody>
                {shown.map((r) => {
                  const c = classOf[r.class_id];
                  const now = c?.sections.find((s) => s.id === r.section_id);
                  const opts = choices(r);
                  return (
                    <tr key={r.id} className="border-t border-slate-100 align-top">
                      <td className="p-2"><p className="font-medium text-slate-900">{r.name}</p><p className="text-xs text-slate-500">{r.admission_number}{r.roll ? ` · Roll ${r.roll}` : ""}</p>
                        {r.notes.map((n) => <p key={n} className="text-xs text-amber-700 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />{n}</p>)}</td>
                      <td className="p-2 text-slate-700 whitespace-nowrap">{c && now ? secLabel(c, now) : "—"}</td>
                      <td className="p-2 whitespace-nowrap">{r.result ? <span className={r.result === "pass" ? "text-emerald-700" : "text-red-700"}>{r.result}{r.percentage != null ? ` · ${r.percentage}%` : ""}</span> : <span className="text-slate-400">—</span>}</td>
                      <td className="p-2">
                        <select aria-label={`Action for ${r.name}`} className={input} value={r.outcome} onChange={(e) => set(r.id, { outcome: e.target.value })}>
                          {OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </td>
                      <td className="p-2">
                        {r.outcome === "promoted" || r.outcome === "detained" ? (
                          <select aria-label={`New section for ${r.name}`} className={`${input} ${needsSection(r) ? "border-amber-400" : ""}`} value={r.to_section_id || ""} onChange={(e) => set(r.id, { to_section_id: e.target.value || null })}>
                            <option value="">— Pick section —</option>
                            {opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                          </select>
                        ) : r.outcome === "graduated" ? <span className="text-slate-500">Leaves the active list</span> : (
                          <input aria-label={`Leaving date for ${r.name}`} type="date" className={input} value={r.left_on || ""} onChange={(e) => set(r.id, { left_on: e.target.value })} />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className="text-sm text-slate-500 p-3">No active students in this session's classes.</p>}
          {skipped.length > 0 && (
            <details className="mt-3 text-sm text-slate-600"><summary className="cursor-pointer">{skipped.length} students not moved</summary>
              <ul className="mt-2 list-disc pl-5 text-xs">{skipped.map((s) => <li key={s.id}>{s.name}: {s.reason}</li>)}</ul></details>
          )}
        </div>
      )}

      {rows && (
        <div className={card}>
          <h2 className="font-semibold text-slate-900 mb-3">4. Start</h2>
          <label className="text-sm text-slate-700 flex items-center gap-2"><input type="checkbox" checked={renumber} onChange={(e) => setRenumber(e.target.checked)} /> New roll numbers in every section (A–Z by name)</label>
          <p className="text-xs text-slate-500 mt-2">After this: copy fee rates for {year.name || "the new session"} (shown above once you start). Timetable and bus routes carry over as they are. Unpaid fees of this session stay due.</p>
          {ov.leave_allowance ? <p className="text-xs text-slate-500 mt-1">Staff leave starts again: casual {ov.leave_allowance.casual}, sick {ov.leave_allowance.sick}, earned {ov.leave_allowance.earned} days each. Leave left over from this session ends. Change the days in Leaves.</p> : null}
          {missing > 0 && <p className="text-sm text-amber-700 mt-3">Pick the new section for {missing} student{missing > 1 ? "s" : ""} first.</p>}
          {ov.classes.flatMap((c) => c.sections.map((s) => <SeatsNote key={s.id} label={secLabel(c, s)} seats={s.capacity} adding={goingTo[s.id] || 0} />))}
          <button type="button" disabled={busy || missing > 0 || !year.name.trim()} onClick={apply} className={`${btn} mt-4 bg-emerald-600 text-white hover:bg-emerald-700`}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Start new session {year.name}
          </button>
        </div>
      )}
    </div>
  );
}
