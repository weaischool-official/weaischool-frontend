"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, CalendarHeart, Loader2, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { byClassOrder } from "@/lib/classOrder";

// Backend: routers/events.py
type Kind = "event" | "ptm" | "trip";
interface SchoolEvent {
  id: string; kind: Kind; title: string; description: string; place: string; start_date: string; end_date: string;
  start_time: string; end_time: string; reply_by: string | null; can_reply: boolean; class_ids: string[] | null; section_ids: string[] | null; slot_minutes: number | null;
  class_names: string[]; version: number; students: number; yes: number; no: number;
}
interface Reply { student_id: string; name: string; roll_number: string; class_name: string; section_name: string; reply: "yes" | "no" | null; replied_name: string | null; replied_at: string | null; slot: string | null }
interface Form { id?: string; kind: Kind; title: string; description: string; place: string; start_date: string; end_date: string; start_time: string; end_time: string; reply_by: string; whole: boolean; class_ids: string[]; section_ids: string[] | null; slot_minutes: number | null }

interface SchoolClass { id: string; name: string; sections?: { id: string; name: string }[] }
const EMPTY: Form = { kind: "event", title: "", description: "", place: "", start_date: "", end_date: "", start_time: "", end_time: "", reply_by: "", whole: true, class_ids: [], section_ids: null, slot_minutes: null };
const KINDS: Record<Kind, { label: string; hint: string; badge: string; yes: string; no: string }> = {
  event: { label: "Event", hint: "Sports day, annual function. Parents only see it.", badge: "bg-sky-50 text-sky-700 ring-sky-200", yes: "", no: "" },
  ptm: { label: "Parent-teacher meeting", hint: "Parents answer: coming or not coming.", badge: "bg-violet-50 text-violet-700 ring-violet-200", yes: "Coming", no: "Not coming" },
  trip: { label: "Trip", hint: "Parents answer: allowed or not allowed.", badge: "bg-amber-50 text-amber-800 ring-amber-200", yes: "Allowed", no: "Not allowed" },
};
const input = "w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const field = "block text-sm text-slate-700 font-medium space-y-1.5";
const errText = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown; error?: { message?: string } } } })?.response?.data;
  return d?.error?.message || (typeof d?.detail === "string" ? d.detail : fallback);
};
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const day = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const clock = (t: string) => { const [h, m] = t.split(":"); return `${Number(h) % 12 || 12}:${m} ${Number(h) < 12 ? "AM" : "PM"}`; };
const when = (e: SchoolEvent) => [day(e.start_date) + (e.end_date !== e.start_date ? ` – ${day(e.end_date)}` : ""),
  e.start_time && clock(e.start_time) + (e.end_time ? ` – ${clock(e.end_time)}` : ""), e.place].filter(Boolean).join(" · ");

export default function EventsPage() {
  const [events, setEvents] = useState<SchoolEvent[] | null>(null);
  const [failed, setFailed] = useState("");
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [open, setOpen] = useState<SchoolEvent | null>(null); // answers of this one

  const load = useCallback(() => {
    api.get("/events").then((r) => { setEvents(r.data.data); setFailed(""); }).catch((e) => setFailed(errText(e, "Could not load. Refresh the page.")));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    api.get("/classes").then((r) => {
      const list = r.data.items || r.data.data?.items || r.data.data || r.data;
      if (Array.isArray(list)) setClasses([...list].sort(byClassOrder));
    }).catch(() => toast.error("Could not load the classes"));
  }, []);

  const edit = (e: SchoolEvent) => setForm({ ...e, end_date: e.end_date === e.start_date ? "" : e.end_date, reply_by: e.reply_by || "", whole: !e.class_ids, class_ids: e.class_ids || [] });
  const remove = async (e: SchoolEvent) => {
    if (!confirm(`Delete “${e.title}”?${e.end_date >= today() ? " Parents and staff get a notification that it is cancelled." : ""}`)) return;
    try {
      await api.delete(`/events/${e.id}`);
      toast.success("Deleted");
      load();
    } catch (x) { toast.error(errText(x, "Could not delete")); }
  };
  const remind = async (e: SchoolEvent) => {
    const n = e.students - e.yes - e.no;
    if (!confirm(`Send a reminder to the parents of ${n} ${n === 1 ? "child" : "children"} who have not answered?`)) return;
    try {
      const r = await api.post(`/events/${e.id}/remind`);
      toast.success(`Reminder sent for ${r.data.data.children} ${r.data.data.children === 1 ? "child" : "children"}`);
    } catch (x) { toast.error(errText(x, "Could not send the reminder")); }
  };

  const now = today();
  const groups = events && ([["Coming up", events.filter((e) => e.end_date >= now)], ["Gone by", events.filter((e) => e.end_date < now).reverse()]] as const);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><CalendarHeart className="w-6 h-6" />Events</h1>
          <p className="mt-1 text-sm text-slate-500">Events, parent-teacher meetings and trips. Parents see them and answer in the app. For a day off, use Holidays.</p>
        </div>
        <button type="button" className={btnPrimary} onClick={() => setForm(EMPTY)}><Plus className="w-4 h-4" />Add event</button>
      </div>

      {failed ? <p className={`${card} p-6 text-sm text-red-700`}>{failed}</p> : !groups ? <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>
        : !events?.length ? <p className={`${card} px-6 py-14 text-center text-sm text-slate-500`}>No events yet. Add a sports day, a parent-teacher meeting or a trip.</p>
        : groups.map(([title, list]) => list.length > 0 && (
          <section key={title}>
            <h2 className="mb-2 text-sm font-semibold text-slate-600">{title}</h2>
            <div className="space-y-3">
              {list.map((e) => (
                <div key={e.id} className={`${card} p-4 flex flex-wrap items-start gap-4`}>
                  <div className="min-w-0 flex-1 basis-64">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-slate-900 break-words">{e.title}</h3>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${KINDS[e.kind].badge}`}>{KINDS[e.kind].label}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">{when(e)}</p>
                    <p className="text-sm text-slate-500">{e.class_ids ? `Class ${e.class_names.join(", ")}` : "Whole school"}{e.kind !== "event" && ` · answer by ${day(e.reply_by || e.start_date)}`}{e.slot_minutes ? ` · ${e.slot_minutes}-minute times` : ""}</p>
                    {e.description && <p className="mt-1 text-sm text-slate-500 whitespace-pre-line break-words">{e.description}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {e.kind !== "event" && (
                      <button type="button" className={btnSecondary.replace("h-10", "min-h-10 py-1.5 text-left")} onClick={() => setOpen(e)}>
                        <Users className="w-4 h-4" />{KINDS[e.kind].yes} {e.yes} · {KINDS[e.kind].no} {e.no} · No answer {e.students - e.yes - e.no}
                      </button>
                    )}
                    {e.can_reply && e.students > e.yes + e.no && (
                      <button type="button" className={btnSecondary} onClick={() => remind(e)}><BellRing className="w-4 h-4" />Remind</button>
                    )}
                    {e.end_date >= now && <button type="button" onClick={() => edit(e)} aria-label={`Edit ${e.title}`} className="rounded-lg p-2.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"><Pencil className="w-4 h-4" /></button>}
                    <button type="button" onClick={() => remove(e)} aria-label={`Delete ${e.title}`} className="rounded-lg p-2.5 text-slate-500 hover:bg-slate-100 hover:text-rose-700"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}

      {form && <EventForm start={form} old={events?.find((e) => e.id === form.id)} classes={classes} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
      {open && <Answers event={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <h2 className="min-w-0 truncate font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-2 text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

function EventForm({ start, old, classes, onClose, onSaved }: { start: Form; old?: SchoolEvent; classes: SchoolClass[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(start);
  const [busy, setBusy] = useState(false);
  const set = (x: Partial<Form>) => setF((p) => ({ ...p, ...x }));
  const asks = f.kind !== "event";
  const oneDay = !f.end_date || f.end_date === f.start_date;
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const slot = f.kind === "ptm" ? f.slot_minutes : null;
  const times = slot && oneDay && f.start_time && f.end_time ? Math.floor((minutes(f.end_time) - minutes(f.start_time)) / slot) : 0;
  // Same rule as the backend: these changes tell everybody and ask again
  const again = !!old && (old.start_date !== f.start_date || old.end_date !== (f.end_date || f.start_date) || old.start_time !== f.start_time || old.end_time !== f.end_time
    || old.place !== f.place.trim() || old.slot_minutes !== slot || (f.kind === "trip" && old.description !== f.description.trim()));

  // section_ids stays null while every section of the picked classes is in, so a section added later is in too
  const all = (ids: string[]) => classes.filter((c) => ids.includes(c.id)).flatMap((c) => (c.sections ?? []).map((s) => s.id));
  const pick = (class_ids: string[], picked: string[]) => set({ class_ids, section_ids: all(class_ids).every((x) => picked.includes(x)) ? null : picked });
  const chosen = f.section_ids ?? all(f.class_ids);
  const toggleClass = (c: SchoolClass, on: boolean) => pick(on ? [...f.class_ids, c.id] : f.class_ids.filter((x) => x !== c.id),
    on ? [...chosen, ...all([c.id])] : chosen.filter((x) => !all([c.id]).includes(x)));
  const toggleSection = (c: SchoolClass, id: string, on: boolean) => {
    const left = on ? [...chosen, id] : chosen.filter((x) => x !== id);
    pick(all([c.id]).some((x) => left.includes(x)) ? f.class_ids : f.class_ids.filter((x) => x !== c.id), left);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.whole && !f.class_ids.length) return toast.error("Pick at least one class.");
    if (slot && times < 1) return toast.error("Time slots need one day, a start time and an end time.");
    // Not from the counts on this page: parents may have answered since it was opened
    if (again && asks && !confirm("Answers given so far will be cleared and all parents asked again. Save?")) return;
    setBusy(true);
    const body = { kind: f.kind, title: f.title, description: f.description, place: f.place, start_date: f.start_date, end_date: f.end_date || null,
      start_time: f.start_time, end_time: f.end_time, reply_by: (asks && f.reply_by) || null, class_ids: f.whole ? null : f.class_ids, section_ids: f.whole ? null : f.section_ids, slot_minutes: slot };
    try {
      if (f.id) await api.put(`/events/${f.id}`, body);
      else await api.post("/events", body);
      toast.success(f.id ? (again ? "Saved. Parents and staff are being told." : "Saved") : "Added. Parents and staff are being told in the app.");
      onSaved();
    } catch (x) {
      toast.error(errText(x, "Could not save"));
      setBusy(false);
    }
  };

  return (
    <Modal title={f.id ? "Edit" : "Add event"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        {!f.id && (
          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Type</legend>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
              {(Object.keys(KINDS) as Kind[]).map((k) => (
                <label key={k} className={`cursor-pointer rounded-lg border p-3 text-sm focus-within:ring-2 focus-within:ring-indigo-500 ${f.kind === k ? "border-indigo-600 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}>
                  <input type="radio" name="kind" className="sr-only" checked={f.kind === k} onChange={() => set({ kind: k })} />
                  <span className="font-medium text-slate-900">{KINDS[k].label}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{KINDS[k].hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className={field}>Title
          <input className={input} required maxLength={150} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder={f.kind === "trip" ? "Trip to the science museum" : f.kind === "ptm" ? "Term 1 meeting" : "Annual sports day"} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={field}>Date<input type="date" className={input} required min={f.id ? undefined : today()} value={f.start_date} onChange={(e) => set({ start_date: e.target.value })} /></label>
          <label className={field}>Last date (if more days)<input type="date" className={input} min={f.start_date} value={f.end_date} onChange={(e) => set({ end_date: e.target.value })} /></label>
          <label className={field}>Start time<input type="time" className={input} value={f.start_time} onChange={(e) => set({ start_time: e.target.value, ...(e.target.value ? {} : { end_time: "" }) })} /></label>
          <label className={field}>End time<input type="time" className={input} disabled={!f.start_time} value={f.end_time} onChange={(e) => set({ end_time: e.target.value })} /></label>
        </div>
        {f.kind === "ptm" && (
          <label className={field}>Time slots
            <select className={input} value={f.slot_minutes ?? ""} onChange={(e) => set({ slot_minutes: Number(e.target.value) || null })}>
              <option value="">No slots, parents come any time</option>
              {[5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} minutes for each child</option>)}
            </select>
            {slot && <span className="block text-xs font-normal text-slate-500">{times > 0
              ? `${times} ${times === 1 ? "time" : "times"} for each section, one child at a time. When all are taken, parents can still answer Coming without a time.`
              : "Fill one day, a start time and an end time."}</span>}
          </label>
        )}
        <label className={field}>Place<input className={input} maxLength={150} value={f.place} onChange={(e) => set({ place: e.target.value })} placeholder="School ground" /></label>
        <label className={field}>Details for parents
          <textarea className={`${input} h-auto py-2`} rows={3} maxLength={2000} value={f.description} onChange={(e) => set({ description: e.target.value })}
            placeholder={f.kind === "trip" ? "Cost, what to bring, who goes along, when the bus is back" : "What to bring, what to wear"} />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700">For</legend>
          <div className="flex gap-4 text-sm text-slate-700">
            <label className="flex items-center gap-2"><input type="radio" name="for" className="accent-indigo-600" checked={f.whole} onChange={() => set({ whole: true })} />Whole school</label>
            <label className="flex items-center gap-2"><input type="radio" name="for" className="accent-indigo-600" checked={!f.whole} onChange={() => set({ whole: false })} />Some classes</label>
          </div>
          {!f.whole && (
            <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
              {classes.map((c) => (
                <label key={c.id} className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm focus-within:ring-2 focus-within:ring-indigo-500 ${f.class_ids.includes(c.id) ? "border-indigo-600 bg-indigo-50 text-indigo-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
                  <input type="checkbox" className="sr-only" checked={f.class_ids.includes(c.id)}
                    onChange={(e) => toggleClass(c, e.target.checked)} />{c.name}
                </label>
              ))}
            </div>
          )}
          {!f.whole && classes.filter((c) => f.class_ids.includes(c.id) && (c.sections?.length ?? 0) > 1).map((c) => (
            <div key={c.id} role="group" aria-label={`Sections of ${c.name}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
              <span className="text-slate-500">{c.name}, sections:</span>
              {c.sections!.map((s) => (
                <label key={s.id} className="flex items-center gap-1.5"><input type="checkbox" className="accent-indigo-600" checked={chosen.includes(s.id)} onChange={(e) => toggleSection(c, s.id, e.target.checked)} />{s.name || "Main"}</label>
              ))}
            </div>
          ))}
        </fieldset>
        {asks && (
          <label className={field}>Last day to answer
            <input type="date" className={input} max={f.start_date} value={f.reply_by} onChange={(e) => set({ reply_by: e.target.value })} />
            <span className="block text-xs font-normal text-slate-500">Empty = parents can answer until the day itself.</span>
          </label>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnSecondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={btnPrimary} disabled={busy}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{f.id ? "Save" : "Add and tell parents"}</button>
        </div>
      </form>
    </Modal>
  );
}

function Answers({ event, onClose }: { event: SchoolEvent; onClose: () => void }) {
  const [rows, setRows] = useState<Reply[] | null>(null);
  const [failed, setFailed] = useState("");
  const [show, setShow] = useState<"all" | "yes" | "no" | "none">("all");
  const [slots, setSlots] = useState<string[]>([]); // times still to come
  const [busy, setBusy] = useState("");
  const load = useCallback(() => api.get(`/events/${event.id}/replies`)
    .then((r) => { setRows(r.data.data.students); setSlots(r.data.data.event.slots || []); })
    .catch((e) => setFailed(errText(e, "Could not load the answers"))), [event.id]);
  useEffect(() => { load(); }, [load]);
  const give = async (r: Reply, slot: string) => {
    if (!confirm(`Note ${r.name} as coming${slot === "any" ? ", no fixed time" : ` at ${clock(slot)}`}? The family gets a notification.`)) return;
    try {
      setBusy(r.student_id);
      await api.put(`/events/${event.id}/replies/${r.student_id}`, { slot: slot === "any" ? null : slot, version: event.version });
      toast.success("Saved. The family gets a notification.");
    } catch (e) {
      toast.error(errText(e, "Could not save the time"));
    }
    await load();
    setBusy("");
  };
  const free = (r: Reply) => slots.filter((t) => !rows!.some((o) => o.slot === t && o.student_id !== r.student_id && o.class_name === r.class_name && o.section_name === r.section_name));
  const k = KINDS[event.kind];
  const count = (v: Reply["reply"]) => rows?.filter((r) => r.reply === v).length ?? 0;
  const list = rows?.filter((r) => show === "all" || r.reply === (show === "none" ? null : show));
  if (show === "yes" && event.slot_minutes) list?.sort((a, b) => `${a.class_name}-${a.section_name}`.localeCompare(`${b.class_name}-${b.section_name}`, undefined, { numeric: true }) || (a.slot ?? "~").localeCompare(b.slot ?? "~"));
  return (
    <Modal title={`Answers: ${event.title}`} onClose={onClose}>
      {failed ? <p className="text-sm text-red-700">{failed}</p> : !rows || !list ? <Loader2 className="mx-auto w-6 h-6 animate-spin text-indigo-600" /> : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {([["all", `All ${rows.length}`], ["yes", `${k.yes} ${count("yes")}`], ["no", `${k.no} ${count("no")}`], ["none", `No answer ${count(null)}`]] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={show === v} onClick={() => setShow(v)}
                className={`rounded-full border px-3 py-1 text-sm ${show === v ? "border-indigo-600 bg-indigo-50 text-indigo-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{label}</button>
            ))}
          </div>
          {!list.length ? <p className="py-6 text-center text-sm text-slate-500">Nobody here.</p> : (
            <ul className="divide-y divide-slate-100">
              {list.map((r) => (
                <li key={r.student_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="text-slate-900">{r.name} <span className="text-slate-500">· {[r.class_name, r.section_name].filter(Boolean).join("-")}{r.roll_number && `, roll ${r.roll_number}`}</span></p>
                    {r.reply && <p className="text-xs text-slate-500">{r.replied_name}, {new Date(r.replied_at!).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>}
                  </div>
                  <span className={`shrink-0 font-medium ${r.reply === "yes" ? "text-emerald-700" : r.reply === "no" ? "text-rose-700" : "text-slate-400"}`}>{r.reply ? k[r.reply] : "No answer"}{r.slot && `, ${clock(r.slot)}`}</span>
                  {slots.length > 0 && (
                    <select aria-label={`Give a time to ${r.name}`} disabled={!!busy} value="" onChange={(e) => give(r, e.target.value)}
                      className="h-9 w-28 shrink-0 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700">
                      <option value="" disabled>{busy === r.student_id ? "Saving…" : r.slot ? "Change" : "Give time"}</option>
                      {free(r).filter((t) => t !== r.slot).map((t) => <option key={t} value={t}>{clock(t)}</option>)}
                      <option value="any">No fixed time</option>
                    </select>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Modal>
  );
}
