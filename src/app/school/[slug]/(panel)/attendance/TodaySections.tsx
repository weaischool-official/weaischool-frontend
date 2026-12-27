"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronRight, Loader2 } from "lucide-react";
import api from "@/lib/api";

interface Section {
  id: string; class_id: string; class_name: string; section_name: string; students: number; marked: boolean;
  present: number; absent: number; excused: number; absent_names: string[];
  teacher: string; away: "" | "leave" | "absent"; substitutes: string[]; // they may mark it too
}
interface Reminded { told: string[]; recent: string[]; nobody: string[]; no_phone: string[] }

const errMsg = (e: unknown, fb: string) => {
  const r = (e as { response?: { data?: { detail?: unknown; error?: { message?: unknown } } } })?.response?.data;
  const d = r?.detail || r?.error?.message;
  return typeof d === "string" ? d : fb;
};

function whoMarks(s: Section): string {
  if (!s.teacher) return "No class teacher chosen. Set one in Classes, or click to mark it yourself.";
  const subs = s.substitutes.length ? `Substitute: ${s.substitutes.join(", ")}` : "";
  if (!s.away) return `Class teacher: ${s.teacher}${subs && ` · ${subs}`}`;
  return `${s.teacher} is ${s.away === "leave" ? "on leave" : "absent"}. ${subs || "Choose a substitute, or click to mark it yourself."}`;
}

function remindedText(d: Reminded): string {
  return [
    d.told.length ? `Reminder sent to ${d.told.join(", ")}.` : "",
    d.recent.length ? `Reminded less than 15 minutes ago: ${d.recent.join(", ")}.` : "",
    d.no_phone.length ? `Not reminded, the app is not in use on their phone: ${d.no_phone.join(", ")}.` : "",
    d.nobody.length ? `No teacher to remind for ${d.nobody.join(", ")}.` : "",
  ].filter(Boolean).join(" ") || "Every section is marked now.";
}

/** Which sections have attendance today; the same as "Attendance today" in the principal app. */
export default function TodaySections({ tenantId, onOpen }: { tenantId: string; onOpen: (classId: string, sectionId: string) => void }) {
  const { data, error, refetch } = useQuery({
    queryKey: ["attendance-today", tenantId],
    queryFn: () => api.get("/attendance/today").then((r) => r.data.data as { off: string; sections: Section[] }),
    enabled: !!tenantId,
    staleTime: 0,
  });
  const remind = useMutation({
    mutationFn: () => api.post("/attendance/today/remind").then((r) => r.data.data as Reminded),
    onSettled: () => refetch(),
  });

  if (error) return <p className="rounded-xl border border-border p-6 text-sm text-red-700">{errMsg(error, "Could not load today's attendance")}. You can still choose a class and section above.</p>;
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>;
  if (!data.sections.length) return <p className="rounded-xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground">No section has students yet.</p>;

  const open = data.off ? [] : data.sections.filter((s) => !s.marked);
  const done = data.sections.filter((s) => s.marked);
  const list = (rows: Section[], line: (s: Section) => React.ReactNode) => (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {rows.map((s) => (
        <li key={s.id}>
          <button type="button" onClick={() => onOpen(s.class_id, s.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{[s.class_name, s.section_name].filter(Boolean).join("-")}</span>
              {line(s)}
            </span>
            <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-4">
      {data.off && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Today is {data.off}. Attendance is not taken.</p>}
      {open.length > 0 && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Not marked today ({open.length} of {data.sections.length})</h2>
            {open.some((s) => (s.teacher && !s.away) || s.substitutes.length > 0) && (
              <button type="button" disabled={remind.isPending} onClick={() => remind.mutate()}
                      className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
                {remind.isPending ? "Sending…" : "Remind the teachers"}
              </button>
            )}
          </div>
          <div role="status">
            {remind.error ? <p className="text-sm text-red-700">{errMsg(remind.error, "Could not send the reminder")}</p>
              : remind.data ? <p className="text-sm text-slate-700">{remindedText(remind.data)}</p> : null}
          </div>
          {list(open, (s) => <span className="block text-sm text-muted-foreground">{s.students} student{s.students === 1 ? "" : "s"} · {whoMarks(s)}</span>)}
        </section>
      )}
      {done.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Marked today ({done.length})</h2>
          {list(done, (s) => (
            <>
              <span className="block text-sm text-muted-foreground">Present {s.present} · Absent {s.absent}{s.excused ? ` · On leave ${s.excused}` : ""}</span>
              {s.absent_names.length > 0 && <span className="block text-sm text-red-700">Absent: {s.absent_names.join(", ")}</span>}
            </>
          ))}
        </section>
      )}
    </div>
  );
}
