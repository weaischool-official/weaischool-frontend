"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Plus, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

interface Row { subject_id: string; staff_id: string | null; count: number }
interface Section { class_id: string; section_id: string | null; label: string; breaks: number[]; has_timetable: boolean; rows: Row[] }
interface Named { id: string; name: string }
interface Start { days: number[]; sections: Section[]; subjects: Named[]; teachers: Named[] }
type Slot = [day: number, period: number, subject: string, teacher: string | null];
interface Made { problems: string[]; left: string[]; sections: { class_id: string; section_id: string | null; slots: Slot[] }[] }

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const keyOf = (s: { class_id: string; section_id: string | null }) => `${s.class_id}/${s.section_id ?? ""}`;
const errMsg = (e: unknown, fb: string) => {
  const r = (e as { response?: { data?: { detail?: unknown; error?: { message?: unknown } } } })?.response?.data;
  const d = r?.detail || r?.error?.message;
  return typeof d === "string" ? d : fb;
};
const box = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const field = "h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900";
const main = "inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50";
const plain = "inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

export default function AutoTimetablePage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, error } = useQuery({
    queryKey: ["timetable-auto"],
    queryFn: () => api.get("/timetable/auto").then((r) => r.data.data as Start),
    refetchOnWindowFocus: false, staleTime: Infinity, gcTime: 0, // what is typed below starts from this answer
  });
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <Link href={`/school/${slug}/timetable`} className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:underline"><ArrowLeft className="h-4 w-4" /> Timetable</Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Make the timetable automatically</h1>
        <p className="mt-1 text-sm text-slate-500">Say how many periods a week each subject has and who teaches it. No teacher gets two classes at one time. Nothing is saved until you press Save.</p>
      </div>
      {error ? <p className="text-sm text-red-600">{errMsg(error, "Could not load the classes")}</p>
        : !data ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" />
        : !data.sections.length ? <p className="text-sm text-slate-500">Add classes first.</p> : <Maker start={data} />}
    </div>
  );
}

function Maker({ start }: { start: Start }) {
  const qc = useQueryClient();
  const [days, setDays] = useState(start.days);
  const [rows, setRows] = useState<Record<string, Row[]>>(() => Object.fromEntries(start.sections.map((s) => [keyOf(s), s.rows])));
  const [picked, setPicked] = useState<string[]>(() => start.sections.filter((s) => s.rows.length).map(keyOf));
  const [open, setOpen] = useState("");
  const [version, setVersion] = useState(0);
  const [asking, setAsking] = useState(false);
  const chosen = start.sections.filter((s) => picked.includes(keyOf(s)));

  const make = useMutation({
    mutationFn: (v: number) => api.post("/timetable/auto", {
      days, version: v,
      sections: chosen.map((s) => ({ class_id: s.class_id, section_id: s.section_id, rows: rows[keyOf(s)].filter((r) => r.subject_id && r.count > 0) })),
    }, { timeout: 90000 }).then((r) => r.data.data as Made),
    onMutate: () => setAsking(false),
  });
  const save = useMutation({
    mutationFn: () => api.post("/timetable/auto/save", { sections: make.data!.sections.filter((s) => s.slots.length) }).then((r) => r.data.message as string),
    onSuccess: (m) => { toast.success(m); setAsking(false); qc.invalidateQueries({ queryKey: ["timetable"] }); },
    onError: (e) => { setAsking(false); toast.error(errMsg(e, "Could not save")); },
  });
  // Any change makes the shown timetable old
  const changed = () => { make.reset(); save.reset(); setAsking(false); };
  const setSection = (k: string, next: Row[]) => { setRows((r) => ({ ...r, [k]: next })); changed(); };

  const teacherLoad = useMemo(() => {
    const load = new Map<string, number>();
    for (const s of start.sections) if (picked.includes(keyOf(s))) for (const r of rows[keyOf(s)]) if (r.staff_id) load.set(r.staff_id, (load.get(r.staff_id) || 0) + r.count);
    return start.teachers.filter((t) => load.has(t.id)).map((t) => ({ ...t, n: load.get(t.id)! })).sort((a, b) => b.n - a.n);
  }, [rows, picked, start]);
  const room = (s: Section) => days.reduce((sum, n) => sum + n - s.breaks.filter((p) => p <= n).length, 0);
  const week = days.reduce((a, b) => a + b, 0);
  const made = make.data;

  return (
    <>
      <section className={box}>
        <h2 className="font-semibold text-slate-900">1. Periods on each day</h2>
        <p className="mt-1 text-sm text-slate-500">Count the breaks too. 0 means no school on that day. Breaks and times are set on the Timetable page.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          {DAYS.map((d, i) => (
            <label key={d} className="text-sm font-medium text-slate-700">{d}
              <input type="number" min={0} max={12} value={days[i]} className={`${field} mt-1 block w-20`}
                onChange={(e) => { setDays(days.map((n, j) => (j === i ? Math.min(12, Math.max(0, Number(e.target.value) || 0)) : n))); changed(); }} />
            </label>
          ))}
        </div>
      </section>

      <section className={box}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-900">2. Classes, subjects and teachers</h2>
          <button type="button" className="text-sm font-medium text-indigo-700 hover:underline"
            onClick={() => { setPicked(picked.length === start.sections.length ? [] : start.sections.map(keyOf)); changed(); }}>
            {picked.length === start.sections.length ? "Pick none" : "Pick all"}
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-500">A class you do not pick keeps its timetable, and its teachers stay busy in those periods.</p>
        <ul className="mt-3 divide-y divide-slate-100">
          {start.sections.map((s) => {
            const k = keyOf(s), on = picked.includes(k), n = rows[k].reduce((a, r) => a + r.count, 0), full = room(s);
            return (
              <li key={k} className="py-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex min-h-10 min-w-32 items-center gap-2 font-medium text-slate-900">
                    <input type="checkbox" className="h-4 w-4" checked={on} onChange={() => { setPicked(on ? picked.filter((x) => x !== k) : [...picked, k]); changed(); }} />{s.label}
                  </label>
                  <span className={`text-sm ${n > full ? "font-medium text-red-700" : "text-slate-500"}`}>{n} of {full} periods{rows[k].some((r) => !r.staff_id) ? " · a subject has no teacher" : ""}</span>
                  <button type="button" aria-expanded={open === k} onClick={() => setOpen(open === k ? "" : k)} className="ml-auto h-10 px-2 text-sm font-medium text-indigo-700 hover:underline">{open === k ? "Close" : rows[k].length ? "Change" : "Add subjects"}</button>
                </div>
                {open === k && <Rows rows={rows[k]} start={start} others={start.sections.filter((o) => keyOf(o) !== k && rows[keyOf(o)].length)} rowsOf={(o) => rows[keyOf(o)]} onChange={(next) => { setSection(k, next); if (!on) setPicked((p) => [...p, k]); }} />}
              </li>
            );
          })}
        </ul>
        {teacherLoad.length > 0 && (
          <p className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600"><b>Periods a week:</b>{" "}
            {teacherLoad.map((t, i) => <span key={t.id} className={t.n > week ? "font-medium text-red-700" : ""}>{i ? ", " : ""}{t.name} {t.n}</span>)}
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={main} disabled={make.isPending || !chosen.some((s) => rows[keyOf(s)].length)} onClick={() => { setVersion(0); make.mutate(0); }}>
          {make.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} {make.isPending ? "Making it…" : `Make the timetable of ${chosen.length} class${chosen.length === 1 ? "" : "es"}`}
        </button>
        {make.isPending && <span className="text-sm text-slate-500">A big school can take a minute.</span>}
      </div>
      {make.error ? <p role="alert" className="text-sm text-red-700">{errMsg(make.error, "Could not make the timetable. Please try again.")}</p> : null}

      {made && made.problems.length > 0 && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><b>This cannot work yet:</b>
          <ul className="mt-1 list-disc pl-5">{made.problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      {made && !made.problems.length && (
        <section className="space-y-4">
          <div className={`${box} flex flex-wrap items-center gap-3`}>
            <h2 className="mr-auto font-semibold text-slate-900">3. Look at it, then save</h2>
            {save.isSuccess ? <span role="status" className="text-sm font-medium text-emerald-700">Saved. Single periods can be changed on the Timetable page.</span> : asking ? (
              <>
                <span className="text-sm text-slate-700">The timetable of {made.sections.length} class{made.sections.length === 1 ? "" : "es"} is replaced. The old one cannot be brought back.</span>
                <button type="button" className={plain} onClick={() => setAsking(false)}>Cancel</button>
                <button type="button" className={main} disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Yes, replace"}</button>
              </>
            ) : (
              <>
                <button type="button" className={plain} disabled={make.isPending} onClick={() => { setVersion(version + 1); make.mutate(version + 1); }}>Try another one</button>
                <button type="button" className={main} onClick={() => setAsking(true)}>Save</button>
              </>
            )}
          </div>
          {made.left.length > 0 && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><b>No place found for:</b> {made.left.join("; ")}. Put them in by hand after saving, or change the numbers above.</p>}
          {made.sections.map((m) => <Grid key={keyOf(m)} slots={m.slots} section={start.sections.find((s) => keyOf(s) === keyOf(m))!} days={days} start={start} />)}
        </section>
      )}
    </>
  );
}

function Rows({ rows, start, others, rowsOf, onChange }: { rows: Row[]; start: Start; others: Section[]; rowsOf: (s: Section) => Row[]; onChange: (r: Row[]) => void }) {
  const set = (i: number, part: Partial<Row>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...part } : r)));
  return (
    <div className="my-2 space-y-2 rounded-lg bg-slate-50 p-3">
      {rows.map((r, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <select aria-label="Subject" value={r.subject_id} onChange={(e) => set(i, { subject_id: e.target.value })} className={`${field} min-w-40 flex-1`}>
            <option value="">Choose a subject</option>
            {start.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select aria-label="Teacher" value={r.staff_id || ""} onChange={(e) => set(i, { staff_id: e.target.value || null })} className={`${field} min-w-40 flex-1`}>
            <option value="">No teacher yet</option>
            {start.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="number" min={1} max={72} value={r.count || ""} onChange={(e) => set(i, { count: Math.min(72, Number(e.target.value) || 0) })} className={`${field} w-20`} /> a week
          </label>
          <button type="button" aria-label="Remove this subject" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => onChange([...rows, { subject_id: "", staff_id: null, count: 6 }])} className={plain}><Plus className="h-4 w-4" /> Subject</button>
        {!rows.length && others.length > 0 && (
          <label className="text-sm text-slate-600">or copy from{" "}
            <select value="" onChange={(e) => { const o = others.find((x) => keyOf(x) === e.target.value); if (o) onChange(rowsOf(o).map((r) => ({ ...r }))); }} className={field}>
              <option value="">Choose a class</option>
              {others.map((o) => <option key={keyOf(o)} value={keyOf(o)}>{o.label}</option>)}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}

function Grid({ slots, section, days, start }: { slots: Slot[]; section: Section; days: number[]; start: Start }) {
  const subject = Object.fromEntries(start.subjects.map((s) => [s.id, s.name])), teacher = Object.fromEntries(start.teachers.map((t) => [t.id, t.name]));
  const at = new Map(slots.map((s) => [`${s[0]}-${s[1]}`, s]));
  const periods = Array.from({ length: Math.max(...days) }, (_, i) => i + 1);
  return (
    <div className={`${box} overflow-x-auto`}>
      <h3 className="mb-2 font-semibold text-slate-900">{section.label}</h3>
      <table className="w-full min-w-[720px] table-fixed text-left text-xs">
        <thead><tr><th className="w-12 p-1.5 text-slate-500">Day</th>{periods.map((p) => <th key={p} className="p-1.5 text-slate-500">{p}</th>)}</tr></thead>
        <tbody>
          {DAYS.map((d, i) => (days[i] ? (
            <tr key={d} className="border-t border-slate-100">
              <th className="p-1.5 text-slate-700">{d}</th>
              {periods.map((p) => {
                const s = at.get(`${i}-${p}`);
                return <td key={p} className="p-1.5 align-top">{s ? <><span className="block font-medium text-slate-900">{subject[s[2]]}</span><span className="text-slate-500">{s[3] ? teacher[s[3]] : "No teacher"}</span></>
                  : <span className="text-slate-400">{p > days[i] ? "" : section.breaks.includes(p) ? "Break" : "Free"}</span>}</td>;
              })}
            </tr>
          ) : null))}
        </tbody>
      </table>
    </div>
  );
}
