"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowLeft, History, Loader2 } from "lucide-react";
import api from "@/lib/api";

type Row = { created_at: string; action: string; section: string | null; description: string | null; support: boolean; who: string; role: string | null; about: string | null };

// First part of the server address -> the name schools know
const SECTIONS: Record<string, string> = {
  "academic-years": "Academic years", admissions: "Admissions", ai: "AI tools", attendance: "Attendance", "class-subjects": "Subjects of a class",
  classes: "Classes", complaints: "Complaints", devices: "Card readers", departments: "Departments", designations: "Designations", events: "Events and meetings",
  "exam-portal": "Exams", exams: "Exams", expenses: "Expenses", fees: "Fees", finance: "Items and sales", gate: "Gate register", holidays: "Holidays",
  homework: "Homework", "lesson-plans": "Lesson plans", leaves: "Leave", library: "Library", messages: "SMS and WhatsApp", notices: "Notices", "parent-logins": "Parent logins",
  print: "Printing and certificates", salaries: "Salaries", "school-profile": "School settings", sections: "Sections", "session-change": "Session change",
  staff: "Staff", "staff-attendance": "Staff attendance", students: "Students", subjects: "Subjects", syllabus: "Syllabus",
  teacher: "Classroom work", timetable: "Timetable", "timetable-grid": "Timetable", transport: "Transport", udise: "UDISE+",
};
// One line per name: "Exams" and "Timetable" are each kept under two keys
const OPTIONS = [...new Set(Object.values(SECTIONS))].map((name) => [name, Object.keys(SECTIONS).filter((k) => SECTIONS[k] === name).join(",")]);
const ROLES: Record<string, string> = { SCHOOL_ADMIN: "Admin", NON_TEACHING_STAFF: "Office", TEACHER: "Teacher" };
const ACTIONS: Record<string, { label: string; tone: string }> = {
  SAVED: { label: "Saved", tone: "bg-emerald-100 text-emerald-800" },
  EDITED: { label: "Edited", tone: "bg-amber-100 text-amber-800" },
  DELETED: { label: "Deleted", tone: "bg-red-100 text-red-700" },
};

const sectionName = (s: string | null) => (s ? SECTIONS[s] ?? s.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : "");
/** "Saved · fees/receipts/…/cancel" -> "receipts, cancel"; other rows carry a sentence of their own. */
const detail = (r: Row) =>
  ACTIONS[r.action]
    ? (r.description?.split(" · ")[1] ?? "").split("/").slice(1).filter((p) => p && p !== "…").join(", ").replace(/[-_]/g, " ")
    : r.description ?? "";

const input = "rounded-xl bg-white border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-indigo-500";

export default function ChangeLogPage() {
  const { slug } = useParams() as { slug: string };
  const [f, setF] = useState({ who: "", section: "", day_from: "", day_to: "" });
  const [page, setPage] = useState(1);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF({ ...f, [k]: e.target.value }); setPage(1); };
  const { data, isError, isFetching } = useQuery({
    queryKey: ["change-log", f, page],
    queryFn: () => api.get("/school-profile/change-log", {
      params: { page, who: f.who || undefined, section: f.section || undefined, day_from: f.day_from || undefined, day_to: f.day_to || undefined },
    }).then((r) => r.data.data as { more: boolean; items: Row[] }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <Link href={`/school/${slug}/settings`} className="inline-flex items-center gap-1 text-sm text-indigo-700 hover:underline"><ArrowLeft className="w-4 h-4" /> Settings</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><History className="w-6 h-6 text-indigo-600" /> Change log</h1>
        <p className="text-sm text-slate-500 mt-1">What your staff saved, edited or deleted, newest first. Only you and other admins can see this page.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm text-slate-600">Person<br /><input className={input} value={f.who} onChange={set("who")} placeholder="Name or email" maxLength={100} /></label>
        <label className="text-sm text-slate-600">Section<br />
          <select className={input} value={f.section} onChange={set("section")}>
            <option value="">All sections</option>
            {OPTIONS.map(([name, keys]) => <option key={name} value={keys}>{name}</option>)}
          </select>
        </label>
        <label className="text-sm text-slate-600">From<br /><input type="date" className={input} value={f.day_from} onChange={set("day_from")} /></label>
        <label className="text-sm text-slate-600">To<br /><input type="date" className={input} value={f.day_to} onChange={set("day_to")} /></label>
        {isFetching && <Loader2 className="w-5 h-5 mb-2 animate-spin text-slate-400" />}
      </div>
      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        {isError ? <p className="p-5 text-sm text-red-700">The change log could not be loaded. Refresh the page.</p>
          : !data ? <p className="p-5 text-sm text-slate-500">Loading…</p>
          : !data.items.length ? <p className="p-5 text-sm text-slate-500">No changes found.</p>
          : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600"><tr>{["When", "Who", "Did", "Where", "Details"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100 text-slate-900">
                {data.items.map((r, i) => (
                  <tr key={r.created_at + i}>
                    <td className="px-4 py-3 whitespace-nowrap">{new Date(r.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="px-4 py-3">{r.who}{r.role && <span className="ml-2 text-xs text-slate-500">{ROLES[r.role] ?? r.role}</span>}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ACTIONS[r.action]?.tone ?? "bg-slate-100 text-slate-700"}`}>{ACTIONS[r.action]?.label ?? "Changed"}</span></td>
                    <td className="px-4 py-3 whitespace-nowrap">{ACTIONS[r.action] ? sectionName(r.section) : "School settings"}</td>
                    <td className="px-4 py-3 text-slate-600">{[r.about, detail(r)].filter(Boolean).join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      {data && (page > 1 || data.more) && (
        <div className="flex items-center gap-3 text-sm">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="rounded-xl border border-slate-300 px-4 py-2 disabled:opacity-40">Newer</button>
          <span className="text-slate-500">Page {page}</span>
          <button type="button" disabled={!data.more} onClick={() => setPage(page + 1)} className="rounded-xl border border-slate-300 px-4 py-2 disabled:opacity-40">Older</button>
        </div>
      )}
    </div>
  );
}
