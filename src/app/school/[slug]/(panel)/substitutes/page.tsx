"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Replace, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

// Backend: routers/substitutes.py
interface Slot { class_id: string; section_id: string | null; period: number; class_name: string; subject: string; start: string; end: string; substitute_id: string | null }
interface Teacher { id: string; name: string; active: boolean; away: "" | "leave" | "absent"; slots: Slot[] }
interface Plan { holiday: string; teachers: Teacher[] }

const input = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const AWAY = { leave: "On leave", absent: "Absent", "": "Not marked away" };
const errText = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown; error?: { message?: string } } } })?.response?.data;
  return d?.error?.message || (typeof d?.detail === "string" ? d.detail : fallback);
};
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const weekday = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
const keyOf = (t: Teacher, s: Slot) => [t.id, s.class_id, s.section_id, s.period].join("|");
const n = (count: number) => `${count} ${count === 1 ? "period" : "periods"}`;

export default function SubstitutesPage() {
  const [date, setDate] = useState(today);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [failed, setFailed] = useState("");
  const [added, setAdded] = useState<string[]>([]); // teachers picked by hand
  const [draft, setDraft] = useState<Record<string, string>>({}); // slot -> substitute, not saved yet ("" = nobody)
  const [saving, setSaving] = useState("");

  const load = useCallback((day: string) => {
    return api.get("/timetable/substitutes", { params: { date: day } }).then((r) => { setPlan(r.data.data); setFailed(""); })
      .catch((e) => { setPlan(null); setFailed(errText(e, "Could not load. Refresh the page.")); });
  }, []);
  useEffect(() => { load(date); }, [load, date]);
  const pickDate = (d: string) => {
    if (!d || d === date) return;
    if (Object.keys(draft).length && !confirm("Your changes for this day are not saved. Leave them?")) return;
    setPlan(null); setAdded([]); setDraft({}); setDate(d);
  };

  const teachers = plan?.teachers ?? [];
  const chosen = (t: Teacher, s: Slot) => draft[keyOf(t, s)] ?? s.substitute_id ?? "";
  const shown = teachers.filter((t) => t.slots.length && (t.away || added.includes(t.id) || t.slots.some((s) => s.substitute_id)));
  const rest = teachers.filter((t) => t.slots.length && !shown.includes(t));

  // What a teacher does in each period of the day: own classes not given away, and classes taken for others
  const work: Record<string, { period: number; class_name: string; key: string }[]> = {};
  for (const t of teachers) for (const s of t.slots) {
    const sub = chosen(t, s);
    if (!sub && t.away) continue;
    (work[sub || t.id] ??= []).push({ period: s.period, class_name: s.class_name, key: keyOf(t, s) });
  }
  const canCover = (t: Teacher, away: Teacher) => t.active && !t.away && t.id !== away.id;
  const busy = (id: string, period: number, key: string, w = work) => (w[id] ?? []).filter((x) => x.period === period && x.key !== key).map((x) => x.class_name).join(", ");

  /** Fill the empty periods: a free teacher, first one who knows the class, then the one with the fewest periods. */
  const suggest = (t: Teacher) => {
    const w = Object.fromEntries(Object.entries(work).map(([k, v]) => [k, [...v]]));
    const next = { ...draft };
    let empty = 0;
    for (const s of t.slots) {
      if (chosen(t, s)) continue;
      const key = keyOf(t, s);
      const best = teachers.filter((x) => canCover(x, t) && !shown.includes(x) && !busy(x.id, s.period, key, w))
        .map((x) => ({ x, knows: x.slots.some((y) => y.class_id === s.class_id && y.section_id === s.section_id) ? 0 : 1, load: (w[x.id] ?? []).length }))
        .sort((a, b) => a.knows - b.knows || a.load - b.load)[0]?.x;
      if (!best) { empty++; continue; }
      next[key] = best.id;
      (w[best.id] ??= []).push({ period: s.period, class_name: s.class_name, key });
    }
    setDraft(next);
    if (empty) toast.error(`No free teacher for ${n(empty)}.`);
  };

  const save = async (t: Teacher) => {
    setSaving(t.id);
    try {
      const r = await api.put("/timetable/substitutes", { date, staff_id: t.id, periods: t.slots.map((s) => ({ class_id: s.class_id, section_id: s.section_id, period: s.period, substitute_id: chosen(t, s) || null })) });
      const told = r.data.data.told;
      toast.success(told ? `Saved. ${told} ${told === 1 ? "teacher is" : "teachers are"} being told in the app.` : "Saved");
      setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith(`${t.id}|`))));
      setAdded((a) => (a.includes(t.id) ? a : [...a, t.id]));
      await load(date);
    } catch (e) { toast.error(errText(e, "Could not save")); }
    setSaving("");
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><Replace className="w-6 h-6" />Substitutes</h1>
        <p className="mt-1 text-sm text-slate-500">When a teacher is away, give the day&apos;s periods to other teachers. They are told in the app and see the period in their timetable. Whoever takes a period of the class teacher can also mark that section&apos;s attendance on that day.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1.5 text-sm font-medium text-slate-700"><span className="block">Day</span>
          <input type="date" className={input} min={today()} value={date} onChange={(e) => pickDate(e.target.value)} />
        </label>
        <label className="space-y-1.5 text-sm font-medium text-slate-700"><span className="block">Another teacher is away</span>
          <select className={`${input} w-64 max-w-full`} value="" disabled={!rest.length} onChange={(e) => setAdded((a) => [...a, e.target.value])}>
            <option value="">Pick a teacher</option>
            {rest.map((t) => <option key={t.id} value={t.id}>{t.name} ({n(t.slots.length)})</option>)}
          </select>
        </label>
      </div>
      {plan?.holiday && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">{weekday(date)} is a holiday: {plan.holiday}.</p>}

      {failed ? <p className={`${card} p-6 text-sm text-red-700`}>{failed}</p> : !plan ? <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>
        : !teachers.some((t) => t.slots.length) ? <p className={`${card} px-6 py-14 text-center text-sm text-slate-500`}>No periods on {weekday(date)}. The timetable is filled on the Timetable page.</p>
        : !shown.length ? <p className={`${card} px-6 py-14 text-center text-sm text-slate-500`}>No teacher with classes is marked away on {weekday(date)}. If one is away, pick the name above.</p>
        : shown.map((t) => {
          const left = t.slots.filter((s) => !chosen(t, s)).length;
          const changed = t.slots.some((s) => chosen(t, s) !== (s.substitute_id ?? ""));
          return (
            <section key={t.id} className={`${card} p-4`} aria-label={t.name}>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-slate-900">{t.name}</h2>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${t.away ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-slate-50 text-slate-600 ring-slate-200"}`}>{AWAY[t.away]}</span>
                <span className={`text-sm ${left ? "text-amber-700" : "text-emerald-700"}`}>{left ? `${n(left)} without a teacher` : "All periods covered"}</span>
              </div>
              <ul className="mt-3 divide-y divide-slate-100">
                {t.slots.map((s) => {
                  const key = keyOf(t, s), id = chosen(t, s);
                  const people = teachers.filter((x) => canCover(x, t) || x.id === id).map((x) => ({ ...x, busy: busy(x.id, s.period, key), load: work[x.id]?.length ?? 0 }))
                    .sort((a, b) => a.load - b.load || a.name.localeCompare(b.name));
                  const now = people.find((x) => x.id === id);
                  return (
                    <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="font-medium text-slate-900">Period {s.period} · {s.class_name}</p>
                        <p className="text-slate-500">{[s.subject, s.start && s.end && `${s.start.slice(0, 5)} – ${s.end.slice(0, 5)}`].filter(Boolean).join(" · ")}</p>
                      </div>
                      <div className="basis-72">
                        <select className={`${input} w-full`} aria-label={`Substitute for period ${s.period}, ${s.class_name}`} value={id} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}>
                          <option value="">Nobody yet</option>
                          <optgroup label="Free in this period">
                            {people.filter((x) => !x.busy).map((x) => <option key={x.id} value={x.id}>{x.name} ({n(x.load)} this day)</option>)}
                          </optgroup>
                          <optgroup label="Has another class">
                            {people.filter((x) => x.busy).map((x) => <option key={x.id} value={x.id}>{x.name} (has {x.busy})</option>)}
                          </optgroup>
                        </select>
                        {now?.away ? <p className="mt-1 text-xs text-rose-700">{now.name} is also away. Pick somebody else.</p>
                          : now?.busy ? <p className="mt-1 text-xs text-amber-700">Also has {now.busy} in this period, so both classes sit together.</p> : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                {left > 0 && <button type="button" className={btnSecondary} onClick={() => suggest(t)}><WandSparkles className="w-4 h-4" />Suggest</button>}
                <button type="button" className={btnPrimary} disabled={!changed || !!saving} onClick={() => save(t)}>{saving === t.id && <Loader2 className="w-4 h-4 animate-spin" />}Save and tell teachers</button>
              </div>
            </section>
          );
        })}
    </div>
  );
}
