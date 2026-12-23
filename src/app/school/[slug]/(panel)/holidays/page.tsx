"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { FESTIVALS, FESTIVAL_YEARS, KIND_LABEL, type Festival } from "@/lib/indianFestivals";

type Audience = "all" | "students";

interface Holiday {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  description: string;
  audience: Audience;
  notify: boolean; // the admin wants an app notification
  notified: boolean; // it has gone out
}

interface Form {
  id?: string;
  notify: boolean;
  name: string;
  start_date: string;
  end_date: string;
  description: string;
  audience: Audience;
}

const EMPTY: Form = { name: "", start_date: "", end_date: "", description: "", audience: "all", notify: true };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
// India date, whatever the computer's own time zone is (same as the attendance page).
const todayYmd = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
// The app tells everyone 72 hours before (PUSH_DAYS_BEFORE in the backend).
const pushDay = (start: string) => {
  const d = new Date(start + "T00:00:00");
  d.setDate(d.getDate() - 3);
  return ymd(d.getFullYear(), d.getMonth(), d.getDate());
};
const isSunday = (date: string) => new Date(date + "T00:00:00").getDay() === 0;
const fmt = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const fmtLong = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const errMsg = (e: any, fb: string) => e?.response?.data?.error?.message || e?.response?.data?.detail || fb;

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

const AUDIENCE_LABEL: Record<Audience, string> = { students: "Students", all: "Students + Staff" };

// Turns "25/12/2026", "2026-12-25", "25 dec", "dec 25 2027" into YYYY-MM-DD (year defaults to the one on screen).
function parseDate(q: string, fallbackYear: number): string | null {
  const s = q.trim().toLowerCase();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return valid(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/);
  if (m) return valid(m[3] ? +m[3] : fallbackYear, +m[2] - 1, +m[1]);
  const mon = (w: string) => MONTHS.findIndex((x) => w.length >= 3 && x.toLowerCase().startsWith(w));
  m = s.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/);
  if (m && mon(m[2]) >= 0) return valid(m[3] ? +m[3] : fallbackYear, mon(m[2]), +m[1]);
  m = s.match(/^([a-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/);
  if (m && mon(m[1]) >= 0) return valid(m[3] ? +m[3] : fallbackYear, mon(m[1]), +m[2]);
  return null;
}
function valid(y: number, m: number, d: number): string | null {
  const dt = new Date(y, m, d);
  return dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d ? ymd(y, m, d) : null;
}

const kindDot: Record<Festival["kind"], string> = {
  national: "bg-orange-500",
  gazetted: "bg-violet-500",
  restricted: "bg-sky-500",
  observance: "bg-slate-400",
};

const inputCls =
  "w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";

export default function HolidaysPage() {
  const [thisYear, thisMonth] = todayYmd().split("-").map(Number);
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState(thisMonth - 1);
  const [items, setItems] = useState<Holiday[]>([]); // all years: the calendar and search cross years
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [formOpen, setFormOpen] = useState(false); // the side panel shows the form instead of the selected day
  const [selected, setSelected] = useState<string>(todayYmd());
  const [query, setQuery] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60_000); return () => clearInterval(t); }, []); // page left open past midnight
  const today = todayYmd();

  const load = async () => {
    try {
      setLoading(true);
      const res = await api.get("/holidays");
      setItems(res.data?.data || []);
    } catch (e) {
      toast.error(errMsg(e, "Failed to load holidays"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goTo = (date: string) => {
    const [y, m] = date.split("-").map(Number);
    setYear(y);
    setMonth(m - 1);
    setSelected(date);
  };

  const shiftMonth = (by: number) => {
    const d = new Date(year, month + by, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const holidaysOn = (date: string) => items.filter((h) => h.start_date <= date && date <= h.end_date);
  const festivalsOn = (date: string) => FESTIVALS.filter((f) => f.date === date);

  const fill = (f: Form) => {
    setForm(f);
    setFormOpen(true);
    if (f.start_date) goTo(f.start_date);
    setTimeout(() => {
      // Wide screens: the form sits beside the calendar, which may be scrolled away (Edit from the list).
      if (window.innerWidth >= 1280) document.getElementById("holiday-panel")?.scrollIntoView({ behavior: "smooth", block: "center" });
      nameRef.current?.focus({ preventScroll: true });
    }, 50);
  };
  const closeForm = () => { setForm(EMPTY); setFormOpen(false); };
  const markFestival = (f: Festival) => fill({ ...EMPTY, name: f.name, start_date: f.date, end_date: f.date });
  const markDate = (date: string) => fill({ ...EMPTY, start_date: date, end_date: date });
  const edit = (h: Holiday) =>
    fill({ id: h.id, name: h.name, start_date: h.start_date, end_date: h.end_date, description: h.description, audience: h.audience, notify: h.notify });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      name: form.name,
      start_date: form.start_date,
      end_date: form.end_date || form.start_date,
      description: form.description,
      audience: form.audience,
      notify: form.notify,
    };
    try {
      setSaving(true);
      const wasTold = items.find((h) => h.id === form.id)?.notified;
      if (form.id) await api.put(`/holidays/${form.id}`, body);
      else await api.post("/holidays", body);
      const sendOn = pushDay(body.start_date);
      const told = !form.notify || wasTold || body.end_date < today ? ""
        : sendOn > today ? ` — the app tells everyone on ${fmt(sendOn)}` : " — the app is telling everyone now";
      toast.success((form.id ? "Holiday updated" : "Holiday added") + told);
      closeForm();
      goTo(body.start_date);
      load();
    } catch (e) {
      toast.error(errMsg(e, "Could not save holiday"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (h: Holiday) => {
    if (!confirm(`Delete "${h.name}"?`)) return;
    // Only if people were already told: ask whether the app should say it is cancelled.
    const notify = h.notified && h.end_date >= today && confirm("Send a notification to parents and staff in the app that this holiday is cancelled?");
    try {
      await api.delete(`/holidays/${h.id}`, { params: { notify } });
      setItems((list) => list.filter((x) => x.id !== h.id));
      if (form.id === h.id) closeForm();
      toast.success("Holiday deleted");
    } catch (e) {
      toast.error(errMsg(e, "Could not delete holiday"));
    }
  };

  // Search: a date, or part of a festival / school holiday name.
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return null;
    const date = parseDate(q, year);
    if (date) return { date, festivals: festivalsOn(date), holidays: [] as Holiday[] };
    return {
      date: null,
      festivals: FESTIVALS.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 8),
      holidays: items.filter((h) => h.name.toLowerCase().includes(q)).slice(0, 5),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, year, items]);

  // Month grid, Monday first so Sundays sit in the last column.
  const cells = useMemo(() => {
    const first = new Date(year, month, 1);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(year, month + 1, 0).getDate();
    const out: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) out.push(ymd(year, month, d));
    while (out.length % 7) out.push(null);
    return out;
  }, [year, month]);

  const monthKey = `${year}-${pad(month + 1)}`;
  const monthFestivals = FESTIVALS.filter((f) => f.date.startsWith(monthKey));
  const monthHolidays = items.filter((h) => h.start_date <= `${monthKey}-31` && h.end_date >= `${monthKey}-01`).length;
  const sundays = cells.filter((c) => c && isSunday(c)).length;
  const selHolidays = holidaysOn(selected);
  const selFestivals = festivalsOn(selected);
  const hasFestivalData = FESTIVAL_YEARS.includes(year);
  const yearItems = items.filter((h) => h.start_date <= `${year}-12-31` && h.end_date >= `${year}-01-01`);
  const upcoming = yearItems.filter((h) => h.end_date >= today);
  const past = yearItems.filter((h) => h.end_date < today);
  const next = items.find((h) => h.end_date >= today);
  // Week days (not Sundays) inside this year that are off; a day counts once even if two holidays overlap.
  const offDays = (who: Audience | "any") => {
    const days = new Set<string>();
    for (const h of yearItems) {
      if (who === "all" && h.audience !== "all") continue;
      for (let d = new Date(h.start_date + "T00:00:00"); d <= new Date(h.end_date + "T00:00:00"); d.setDate(d.getDate() + 1)) {
        const k = ymd(d.getFullYear(), d.getMonth(), d.getDate());
        if (k.startsWith(String(year)) && d.getDay() !== 0) days.add(k);
      }
    }
    return days.size;
  };
  const daysUntil = (d: string) => Math.round((new Date(d + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000);

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
            <CalendarDays className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Holidays</h1>
            <p className="text-sm text-slate-500 mt-1">School holiday calendar · parents, students and staff see it in the app</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
        <select
          aria-label="Year"
          value={year}
          onChange={(e) => {
            const y = Number(e.target.value);
            setYear(y);
            setMonth(y === thisYear ? thisMonth - 1 : 0);
          }}
          className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm"
        >
          {[-1, 0, 1, 2].map((d) => {
            const y = thisYear + d;
            return <option key={y} value={y}>{y}</option>;
          })}
        </select>
        <button type="button" onClick={() => markDate(selected >= today ? selected : today)}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
          <Plus className="h-4 w-4" /> Add holiday
        </button>
        </div>
      </div>

      {/* Year at a glance */}
      <div className="mb-5 grid grid-cols-2 md:grid-cols-4 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200">
        {[
          { label: `Holidays in ${year}`, value: String(yearItems.length) },
          { label: "Student days off", value: String(offDays("any")), hint: "Sundays not counted" },
          { label: "Staff days off", value: String(offDays("all")), hint: "Sundays not counted" },
          {
            label: "Next holiday",
            value: next ? next.name : "—",
            hint: next ? (next.start_date <= today ? "Today" : `in ${daysUntil(next.start_date)} days · ${fmt(next.start_date)}`) : "None added",
            onClick: next ? () => goTo(next.start_date <= today ? today : next.start_date) : undefined,
          },
        ].map((c) => (
          <button key={c.label} type="button" disabled={!c.onClick} onClick={c.onClick}
            className="bg-white px-4 py-3 text-left disabled:cursor-default enabled:hover:bg-slate-50">
            <p className="truncate text-[11px] font-medium uppercase tracking-wide text-slate-500">{c.label}</p>
            <p className="mt-0.5 truncate text-lg font-bold text-foreground">{c.value}</p>
            {c.hint && <p className="truncate text-[11px] text-slate-500">{c.hint}</p>}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative mb-5">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search a festival or date (Diwali, 25/12/2026)"
          className={`${inputCls} pl-10 py-2.5`}
          aria-label="Search a festival or date"
        />
        {query && (
          <button type="button" onClick={() => setQuery("")} aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        )}
        {results && (
          <div className="absolute z-20 mt-2 w-full rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
            {results.date && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
                <div>
                  <p className="text-sm font-semibold text-foreground">{fmtLong(results.date)}</p>
                  <p className="text-xs text-slate-500">
                    {[...new Set([isSunday(results.date) ? "Sunday · school off" : "",
                      ...holidaysOn(results.date).map((h) => `${h.name} (school holiday)`),
                      ...results.festivals.map((f) => f.name)].filter(Boolean))].join(" · ") || "Nothing on this day"}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" onClick={() => { goTo(results.date!); setQuery(""); }}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">Show</button>
                  {!holidaysOn(results.date).length && <button type="button" onClick={() => { const f = results.festivals[0]; goTo(results.date!); if (f) markFestival(f); else markDate(results.date!); setQuery(""); }}
                    className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700">Mark as holiday</button>}
                </div>
              </div>
            )}
            {!results.date && results.festivals.length === 0 && results.holidays.length === 0 && (
              <p className="px-4 py-3 text-sm text-slate-500">No festival or holiday matches “{query}”.</p>
            )}
            {results.holidays.map((h) => (
              <button key={h.id} type="button" onClick={() => { goTo(h.start_date); setQuery(""); }}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50">
                <span className="text-sm text-foreground">{h.name} <span className="text-slate-500">· {fmt(h.start_date)}</span></span>
                <span className="text-[11px] font-medium text-emerald-700">School holiday</span>
              </button>
            ))}
            {!results.date && results.festivals.map((f) => (
              <div key={f.date + f.name} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50">
                <button type="button" onClick={() => { goTo(f.date); setQuery(""); }} className="text-left min-w-0">
                  <span className="text-sm text-foreground">{f.name}</span>
                  <span className="text-sm text-slate-500"> · {fmt(f.date)}</span>
                  {f.varies && <span className="ml-1 text-[11px] text-amber-700">(may vary by a day)</span>}
                </button>
                {holidaysOn(f.date).length ? (
                  <span className="shrink-0 px-2.5 text-[11px] font-medium text-emerald-700">School holiday</span>
                ) : (
                  <button type="button" onClick={() => { goTo(f.date); markFestival(f); setQuery(""); }}
                    className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">Mark as holiday</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Calendar + day panel */}
      <div className="grid gap-5 xl:grid-cols-[1fr_340px] mb-8">
        <section className="rounded-2xl border border-slate-200 bg-[#fffdf9] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl text-foreground whitespace-nowrap">{MONTHS[month]} <span className="text-slate-400">{year}</span></h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {plural(sundays, "Sunday")} · {plural(monthHolidays, "school holiday")}
                {hasFestivalData ? ` · ${plural(monthFestivals.length, "festival / day", "festivals & days")}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" onClick={() => goTo(today)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">Today</button>
              <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><ChevronRight className="h-5 w-5" /></button>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
            {WEEKDAYS.map((w) => <div key={w} className={w === "Sun" ? "text-rose-600" : ""}>{w}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((date, i) => {
              if (!date) return <div key={i} />;
              const hs = holidaysOn(date);
              const fs = festivalsOn(date);
              const sun = isSunday(date);
              const isSel = date === selected;
              return (
                <button key={date} type="button" onClick={() => setSelected(date)}
                  aria-label={`${fmtLong(date)}${sun ? ", Sunday off" : ""}${hs.map((h) => `, ${h.name}`).join("")}${fs.map((f) => `, ${f.name}`).join("")}`}
                  className={`relative min-h-[52px] sm:min-h-[84px] rounded-lg border p-1 sm:p-1.5 text-left align-top transition-colors
                    ${hs.length ? "bg-emerald-50 border-emerald-200" : sun ? "bg-rose-50/70 border-rose-100" : "bg-white border-slate-100 hover:border-slate-300"}
                    ${isSel ? "ring-2 ring-indigo-500 ring-offset-1" : ""}`}>
                  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs sm:text-sm
                    ${date === today ? "bg-indigo-600 text-white font-bold" : sun ? "text-rose-700 font-semibold" : "text-slate-800"}`}>
                    {Number(date.slice(8))}
                  </span>
                  {/* Wide screens: short labels. Phones: dots only (details in the panel). */}
                  <div className="hidden sm:block mt-0.5 space-y-0.5">
                    {hs.slice(0, 1).map((h) => (
                      <p key={h.id} className="truncate rounded bg-emerald-600 px-1 text-[10px] font-medium text-white">{h.name}</p>
                    ))}
                    {!hs.length && sun && <p className="text-[10px] text-rose-600">Off</p>}
                    {fs.slice(0, hs.length ? 1 : 2).map((f) => (
                      <p key={f.name} className="flex items-center gap-1 truncate text-[10px] text-slate-600">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${kindDot[f.kind]}`} />{f.name}
                      </p>
                    ))}
                    {fs.length + hs.length > 2 && <p className="text-[10px] text-slate-400">+{fs.length + hs.length - 2} more</p>}
                  </div>
                  <div className="sm:hidden absolute bottom-1 left-1 flex gap-0.5">
                    {hs.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />}
                    {fs.slice(0, 3).map((f) => <span key={f.name} className={`h-1.5 w-1.5 rounded-full ${kindDot[f.kind]}`} />)}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />School holiday</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-200" />Sunday (school off)</span>
            <span className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${kindDot.national}`} />National day</span>
            <span className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${kindDot.gazetted}`} />Gazetted holiday</span>
            <span className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${kindDot.restricted}`} />Optional holiday</span>
            <span className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${kindDot.observance}`} />Observance</span>
          </div>
          {!hasFestivalData && (
            <p className="mt-2 text-[11px] text-amber-700">Festival dates are available for {FESTIVAL_YEARS.join(" and ")} only.</p>
          )}
        </section>

        {/* Selected day */}
        {/* Below xl the form is a pop-up over the page; on wide screens it sits beside the calendar. */}
        {formOpen && <div className="xl:hidden fixed inset-0 z-[60] bg-slate-900/40" onClick={closeForm} aria-hidden />}
        <aside id="holiday-panel" className={`rounded-2xl border bg-white p-5 xl:sticky xl:top-4 self-start ${formOpen
          ? "border-indigo-300 ring-4 ring-indigo-50 max-xl:fixed max-xl:inset-x-3 max-xl:top-16 max-xl:z-[70] max-xl:mx-auto max-xl:max-w-md max-xl:max-h-[85vh] max-xl:overflow-y-auto max-xl:shadow-2xl"
          : "border-slate-200"}`}>
          {formOpen ? (
            <form onSubmit={save} onKeyDown={(e) => e.key === "Escape" && closeForm()} className="space-y-3" aria-label="Holiday form">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">{form.id ? "Edit holiday" : "New holiday"}</p>
                <button type="button" onClick={closeForm} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:text-slate-700">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input ref={nameRef} required maxLength={150} placeholder="Holiday name (e.g. Diwali)" value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} aria-label="Holiday name" />
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col text-[11px] text-slate-500 gap-1">From
                  <input required type="date" value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value, end_date: form.end_date && form.end_date < e.target.value ? "" : form.end_date })}
                    className={`${inputCls} px-2`} />
                </label>
                <label className="flex flex-col text-[11px] text-slate-500 gap-1">To (if more days)
                  <input type="date" min={form.start_date} value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })} className={`${inputCls} px-2`} />
                </label>
              </div>
              <fieldset aria-label="Holiday for">
                <legend className="mb-1 text-[11px] text-slate-500">Holiday for</legend>
                <div className="grid grid-cols-2 rounded-xl border border-slate-200 p-1 text-sm">
                  {(["students", "all"] as Audience[]).map((a) => (
                    <label key={a}
                      className={`cursor-pointer rounded-lg px-2 py-1.5 text-center ${form.audience === a ? "bg-indigo-600 text-white font-semibold" : "text-slate-600 hover:bg-slate-50"}`}>
                      <input type="radio" name="audience" value={a} checked={form.audience === a}
                        onChange={() => setForm({ ...form, audience: a })} className="sr-only" />
                      {a === "students" ? "Students only" : "Students + Staff"}
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {form.audience === "students" ? "Staff come to school as usual." : "The whole school is closed."}
                </p>
              </fieldset>
              <textarea maxLength={500} rows={2} placeholder="Note for parents (optional)" value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })} className={`${inputCls} resize-none`} aria-label="Note" />
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.notify} onChange={(e) => setForm({ ...form, notify: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-indigo-600" />
                <span>
                  Send a notification in the app
                  <span className="block text-[11px] text-slate-500">
                    {items.find((h) => h.id === form.id)?.notified
                      ? "Already sent. A change of name, days or who is off is sent at once."
                      : "To parents, students and staff, 72 hours before the holiday (at once if it is closer)."}
                  </span>
                </span>
              </label>
              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={saving}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : form.id ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {form.id ? "Save changes" : "Add holiday"}
                </button>
                <button type="button" onClick={closeForm} className="rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">Cancel</button>
              </div>
            </form>
          ) : (
          <>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Selected day</p>
          <h3 className="mt-1 text-lg font-bold text-foreground">{fmtLong(selected)}</h3>

          <div className="mt-4 space-y-3">
            {isSunday(selected) && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">Sunday · school off</p>
            )}
            {selHolidays.map((h) => (
              <div key={h.id} className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-emerald-900">{h.name}</p>
                    <p className="text-xs text-emerald-800">
                      {fmt(h.start_date)}{h.end_date !== h.start_date ? ` – ${fmt(h.end_date)}` : ""}
                    </p>
                  </div>
                  <AudienceBadge a={h.audience} />
                </div>
                {h.description && <p className="mt-1 text-xs text-emerald-800">{h.description}</p>}
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => edit(h)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50">
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                  <button type="button" onClick={() => remove(h)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-rose-700 border border-slate-200 hover:bg-rose-50">
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
            {selFestivals.map((f) => (
              <div key={f.name} className="rounded-xl border border-slate-200 p-3">
                <p className="flex items-center gap-2 font-semibold text-foreground">
                  <span className={`h-2 w-2 rounded-full ${kindDot[f.kind]}`} />{f.name}
                </p>
                <p className="text-xs text-slate-500">
                  {KIND_LABEL[f.kind]}{f.faith ? ` · ${f.faith}` : ""}
                  {f.varies && <span className="text-amber-700"> · date may vary by a day</span>}
                </p>
                {!selHolidays.length && (
                  <button type="button" onClick={() => markFestival(f)}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700">
                    <Plus className="h-3 w-3" /> Mark as holiday
                  </button>
                )}
              </div>
            ))}
            {!selHolidays.length && !selFestivals.length && (
              <p className="text-sm text-slate-500">{isSunday(selected) ? "No festival today." : "A normal school day."}</p>
            )}
            {!selHolidays.length && !selFestivals.length && (
              <button type="button" onClick={() => markDate(selected)}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-indigo-300 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">
                <Plus className="h-3 w-3" /> Mark this day as a holiday
              </button>
            )}
          </div>
          </>
          )}
        </aside>
      </div>

      {/* Year list */}
      <h2 className="text-lg font-bold text-foreground mb-3">All school holidays in {year}</h2>
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-500/30 border-t-indigo-500" />
        </div>
      ) : yearItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">
          <h3 className="text-base font-semibold text-foreground">No holidays for {year}</h3>
          <p className="mt-2 text-sm text-slate-500">Pick a festival in the calendar, or use Add holiday.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {([["Coming up", upcoming], ["Gone by", past]] as const).map(([title, list]) => list.length > 0 && (
            <div key={title} className={title === "Gone by" ? "opacity-60" : ""}>
              <p className="mb-2 mt-4 first:mt-0 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{title}</p>
              <div className="space-y-2.5">
          {list.map((h) => (
            <div key={h.id} className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center gap-4">
              <button type="button" onClick={() => goTo(h.start_date)} aria-label={`Show ${h.name} in the calendar`}
                className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                <span className="text-base font-bold leading-none">{h.start_date.slice(8)}</span>
                <span className="text-[10px] font-semibold uppercase">{MONTHS[Number(h.start_date.slice(5, 7)) - 1].slice(0, 3)}</span>
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-foreground">{h.name}</h3>
                  <AudienceBadge a={h.audience} />
                </div>
                <p className="text-sm text-slate-700">
                  {fmt(h.start_date)}
                  {h.end_date !== h.start_date ? ` – ${fmt(h.end_date)}` : ""}
                </p>
                {title === "Coming up" && (
                  <p className="text-xs text-slate-500">
                    {h.notified ? "Notification sent" : h.notify ? `Notification goes out on ${fmt(pushDay(h.start_date))}` : "No notification"}
                  </p>
                )}
                {h.description ? <p className="text-xs text-slate-500 mt-1">{h.description}</p> : null}
              </div>
              <button type="button" onClick={() => edit(h)} aria-label={`Edit ${h.name}`}
                className="rounded-lg p-2 text-slate-500 hover:text-indigo-700 hover:bg-slate-100">
                <Pencil className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => remove(h)} aria-label={`Delete ${h.name}`}
                className="rounded-lg p-2 text-slate-500 hover:text-rose-700 hover:bg-slate-100">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-6 text-[11px] text-slate-400">
        Festival dates follow the Government of India holiday list (DoPT). Festivals marked “may vary” depend on the moon
        and can move by a day; check locally before you announce them.
      </p>
    </div>
  );
}

function AudienceBadge({ a }: { a: Audience }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold
      ${a === "students" ? "bg-amber-100 text-amber-800" : "bg-emerald-600 text-white"}`}>
      {AUDIENCE_LABEL[a]}
    </span>
  );
}
