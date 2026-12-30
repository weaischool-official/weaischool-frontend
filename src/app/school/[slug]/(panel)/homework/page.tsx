"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Download, Loader2, NotebookPen, Paperclip } from "lucide-react";
import api, { API_BASE_URL } from "@/lib/api";
import { classLabel } from "@/lib/classOrder";
import { downloadBlob } from "@/lib/studentHelpers";

interface SectionRow { id: string; class_name: string; section_name: string; given: number; no_subject: number; without: string[] }
interface TeacherRow { id: string; name: string; teaches: string; given: number; last_given: string | null; away_days: number }
interface Overview { from: string; to: string; total: number; school_days: number; sections: SectionRow[]; teachers: TeacherRow[] }
interface Item {
  id: string; title: string; description: string; given_on: string; due_on: string; class_name: string; section_name: string;
  subject_name: string; teacher_name: string; done_count: number; not_done_count: number;
  attachments: { path: string; name: string; url: string }[];
}
type Range = { from: string; to: string };

const errMsg = (e: unknown, fb: string) => {
  const r = (e as { response?: { data?: { detail?: unknown; error?: { message?: unknown } } } })?.response?.data;
  const d = r?.detail || r?.error?.message;
  return typeof d === "string" ? d : fb;
};
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const lastDays = (n: number): Range => {
  const d = new Date();
  d.setDate(d.getDate() - n + 1);
  return { from: ymd(d), to: ymd(new Date()) };
};
const nice = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const PRESETS = [["Today", 1], ["Last 7 days", 7], ["Last 30 days", 30]] as const;

/** Nothing to give: no school in these days, or the teacher was away on all of them. */
const excuse = (schoolDays: number, awayDays = 0) => (!schoolDays ? "No school day" : awayDays >= schoolDays ? "Away" : "");

function Count({ n, excuse }: { n: number; excuse: string }) {
  if (!n && excuse) return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{excuse}</span>;
  return n ? <span className="font-semibold text-slate-900 tabular-nums">{n}</span>
    : <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">None</span>;
}

/** The homework behind one row. */
function Items({ range, filter }: { range: Range; filter: { section_id?: string; staff_id?: string } }) {
  const { data, error } = useQuery({
    queryKey: ["homework-list", range, filter],
    queryFn: () => api.get("/homework", { params: { ...range, ...filter } }).then((r) => r.data as { data: Item[]; more: boolean }),
  });
  if (error) return <p className="p-4 text-sm text-red-600">{errMsg(error, "Could not load the homework")}</p>;
  if (!data) return <div className="flex justify-center p-4"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>;
  if (!data.data.length) return <p className="p-4 text-sm text-slate-500">No homework in these days.</p>;
  return (
    <ul className="divide-y divide-slate-100 px-4">
      {data.data.map((h) => (
        <li key={h.id} className="py-3">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-sm font-medium text-slate-900">{h.title}</span>
            <span className="text-xs text-slate-500">
              {h.class_name}{h.section_name ? `-${h.section_name}` : " (all sections)"} · {h.subject_name || "No subject"} · {h.teacher_name || "School admin"}
            </span>
          </div>
          {h.description && <p className="mt-0.5 whitespace-pre-line text-sm text-slate-600">{h.description}</p>}
          <p className="mt-1 text-xs text-slate-500">
            Given {nice(h.given_on)}{h.due_on ? ` · Due ${nice(h.due_on)}` : ""}
            {h.done_count + h.not_done_count > 0 ? ` · Checked: ${h.done_count} done, ${h.not_done_count} not done` : " · Not checked yet"}
          </p>
          {h.attachments.map((a) => (
            <a key={a.path} href={`${API_BASE_URL.replace("/api/v1", "")}${a.url}`} target="_blank" rel="noreferrer"
               className="mr-3 mt-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline">
              <Paperclip className="h-3.5 w-3.5" /> {a.name}
            </a>
          ))}
        </li>
      ))}
      {data.more && <li className="py-3 text-xs text-slate-500">Only the newest {data.data.length} are shown. Pick fewer days to see the rest.</li>}
    </ul>
  );
}

// A cell that starts like a formula gets a ' in front, so Excel shows it as text
const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

/** Every homework of these days in one file that Excel opens. */
function Export({ range }: { range: Range }) {
  const file = useMutation({
    mutationFn: async () => {
      const { data, more } = (await api.get("/homework", { params: { ...range, export: true } })).data as { data: Item[]; more: boolean };
      const rows = [["Given on", "Due on", "Class", "Section", "Subject", "Teacher", "Homework", "Details", "Done", "Not done"],
        ...data.map((h) => [h.given_on, h.due_on || "", h.class_name, h.section_name || "All", h.subject_name, h.teacher_name || "School admin", h.title, h.description, h.done_count, h.not_done_count])];
      downloadBlob(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }), `homework-${range.from}-to-${range.to}.csv`);
      return more;
    },
  });
  return (
    <>
      <button type="button" disabled={file.isPending} onClick={() => file.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
        {file.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Excel file
      </button>
      {file.error ? <span role="status" className="text-sm text-red-700">{errMsg(file.error, "Could not make the file")}</span>
        : file.data ? <span role="status" className="text-sm text-amber-700">Only the newest 5000 are in the file. Pick fewer days.</span> : null}
    </>
  );
}

/** Asks the teachers who gave none. The server picks them again and leaves out who is away. */
function Remind({ range, count }: { range: Range; count: number }) {
  const [asking, setAsking] = useState(false);
  const send = useMutation({
    mutationFn: () => api.post("/homework/remind", range).then((r) => r.data.data as { told: string[]; recent: string[]; away: string[]; no_phone: string[] }),
    onSettled: () => setAsking(false),
  });
  const d = send.data;
  const said = !d ? [] : [
    d.told.length ? `Reminder sent to ${d.told.join(", ")}.` : "",
    d.recent.length ? `Already had one today: ${d.recent.join(", ")}.` : "",
    d.no_phone.length ? `Not reminded, the app is not in use on their phone: ${d.no_phone.join(", ")}.` : "",
    d.away.length ? `Not reminded, away: ${d.away.join(", ")}.` : "",
  ].filter(Boolean);
  const plural = count === 1 ? "" : "s";
  return (
    <div className="mb-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1">
          {asking ? `Send a notification to the ${count} teacher${plural} without homework in these days? One a day for each. Who is away today is left out.`
            : `${count} teacher${plural} gave no homework in these days.`}
        </span>
        {asking && <button type="button" disabled={send.isPending} onClick={() => setAsking(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50">Cancel</button>}
        <button type="button" disabled={send.isPending} onClick={() => (asking ? send.mutate() : (send.reset(), setAsking(true)))}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
          {send.isPending ? "Sending…" : asking ? "Send" : "Send homework reminder"}
        </button>
      </div>
      <div role="status">
        {send.error ? <p className="mt-2 text-red-700">{errMsg(send.error, "Could not send the reminder")}</p>
          : d ? <p className="mt-2">{said.join(" ") || "Every teacher has given homework now."}</p> : null}
      </div>
    </div>
  );
}

export default function HomeworkPage() {
  const [range, setRange] = useState<Range>(() => lastDays(7));
  const [tab, setTab] = useState<"classes" | "teachers">("classes");
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, isFetching } = useQuery({
    queryKey: ["homework-overview", range],
    queryFn: () => api.get("/homework/overview", { params: range }).then((r) => r.data.data as Overview),
    enabled: !!range.from && !!range.to,
  });

  const rows = !data ? [] : tab === "classes"
    ? data.sections.map((s) => ({ id: s.id, name: classLabel(`${s.class_name}-${s.section_name}`), given: s.given, excuse: excuse(data.school_days),
        note: [s.without.length ? `No homework in: ${s.without.join(", ")}` : s.given > s.no_subject ? "Every subject had homework" : "",
          s.no_subject ? `${s.no_subject} given without a subject` : ""].filter(Boolean).join(" · ") }))
    : data.teachers.map((t) => ({ id: t.id, name: t.name, given: t.given, excuse: excuse(data.school_days, t.away_days),
        note: `${t.teaches} · ${t.last_given ? `Last homework: ${nice(t.last_given)}` : "No homework given so far"}${t.away_days && !t.given ? ` · Away ${t.away_days} of ${data.school_days} school days` : ""}` }));
  const none = data ? {
    classes: data.sections.filter((s) => !s.given && !excuse(data.school_days)).length,
    teachers: data.teachers.filter((t) => !t.given && !excuse(data.school_days, t.away_days)).length,
  } : null;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-5 flex items-start gap-4">
        <div className="mod-tile hidden h-12 w-12 items-center justify-center rounded-xl sm:flex"><NotebookPen className="h-6 w-6 text-indigo-600" /></div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground lg:text-3xl">Homework</h1>
          <p className="mt-1 text-sm text-slate-500">What teachers gave in the app, by class and by teacher</p>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {PRESETS.map(([label, n]) => {
          const r = lastDays(n), on = r.from === range.from && r.to === range.to;
          return (
            <button key={label} type="button" aria-pressed={on} onClick={() => setRange(r)}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
              {label}
            </button>
          );
        })}
        <input type="date" aria-label="From" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })}
               className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm" />
        <span className="text-sm text-slate-500">to</span>
        <input type="date" aria-label="To" value={range.to} min={range.from} onChange={(e) => setRange({ ...range, to: e.target.value })}
               className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm" />
        {!!data?.total && <Export range={range} />}
        {isFetching && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
      </div>

      {error ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{errMsg(error, "Could not load the homework")}</p>
      ) : !range.from || !range.to ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Pick both dates.</p>
      ) : !data || !none ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
      ) : (
        <>
          <p className="mb-4 text-sm text-slate-700">
            <b>{data.total}</b> homework given · <b>{none.classes}</b> of {data.sections.length} sections got none · <b>{none.teachers}</b> of {data.teachers.length} teachers gave none
          </p>
          <div className="mb-3 flex gap-2" role="tablist">
            {([["classes", "By class"], ["teachers", "By teacher"]] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setOpen(null); }}
                      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === k ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{label}</button>
            ))}
          </div>
          {tab === "teachers" && none.teachers > 0 && <Remind key={`${range.from} ${range.to}`} range={range} count={none.teachers} />}
          {rows.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              {tab === "classes" ? "No classes yet." : "No teacher has a class yet. Build the timetable or give teachers their subjects first."}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" disabled={!r.given} aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left enabled:hover:bg-slate-50">
                    {!r.given ? <span className="w-4" /> : open === r.id ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-slate-900">{r.name}</span>
                      <span className="block text-xs text-slate-500">{r.note}</span>
                    </span>
                    <Count n={r.given} excuse={r.excuse} />
                  </button>
                  {open === r.id && r.given > 0 && (
                    <div className="border-t border-slate-100 bg-slate-50/50">
                      <Items range={range} filter={tab === "classes" ? { section_id: r.id } : { staff_id: r.id }} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {tab === "teachers" && <p className="mt-3 text-xs text-slate-500">Lists teachers who have a class in the timetable or a subject assigned. Sundays, holidays and days away are left out.</p>}
        </>
      )}
    </div>
  );
}
