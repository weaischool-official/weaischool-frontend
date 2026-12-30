"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { DoorOpen, Loader2, LogIn, LogOut, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { StudentQuickSearch, type Hit } from "@/components/school/StudentQuickSearch";

interface Row {
  id: string; day: string; name: string; phone: string; relation: string; meets: string; reason: string;
  in_at: string | null; out_at: string | null; student_id: string | null; student_name: string; admission_number: string;
  class_section: string; noted_by: string;
}

const FIELD = "mt-1 w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";
const LABEL = "block text-xs font-semibold text-slate-600";
const PRIMARY = "inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40";
const PLAIN = "inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";

const time = (d: string | null) => (d ? new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "");
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const why = (e: any, fallback: string) => {
  const d = e?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function printPass(r: Row, school: string) {
  const w = window.open("", "_blank", "width=560,height=640");
  if (!w) return void toast.error("Allow pop-ups to print");
  const line = (k: string, v: string) => (v ? `<tr><td>${k}</td><td><b>${esc(v)}</b></td></tr>` : "");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Gate pass</title><style>
    body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:28px;max-width:440px} h1{font-size:20px;margin:0 0 12px}
    table{width:100%;border-collapse:collapse;font-size:14px} td{border-bottom:1px solid #e2e8f0;padding:8px 4px} td:first-child{color:#475569;width:38%}
    .sign{display:flex;justify-content:space-between;margin-top:56px;font-size:13px}
  </style></head><body><p style="margin:0 0 4px;font-weight:600">${esc(school)}</p><h1>Gate pass</h1><table>
    ${line("Student", r.student_name)}${line("Class", r.class_section)}${line("Admission no.", r.admission_number)}
    ${line("Date and time", `${day(r.day)}, ${time(r.out_at)}`)}${line("Leaves with", [r.name, r.relation && `(${r.relation})`].filter(Boolean).join(" "))}
    ${line("Phone", r.phone)}${line("Reason", r.reason)}</table>
    <div class="sign"><span>Signature of the person</span><span>School office</span></div>
    <script>window.onload=()=>{window.print()}<\/script></body></html>`);
  w.document.close();
}

const EMPTY = { name: "", phone: "", meets: "", relation: "", reason: "" };

function Entry({ kind, slug, onSaved, onClose }: { kind: "visitor" | "student"; slug: string; onSaved: () => void; onClose: () => void }) {
  const [f, setF] = useState(EMPTY);
  const [student, setStudent] = useState<Hit | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const pass = kind === "student";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pass && !student) return void toast.error("Choose the student first");
    const { meets, relation, ...rest } = f;
    try {
      setSaving(true);
      await api.post(pass ? "/gate/students" : "/gate/visitors", pass ? { ...rest, relation, student_id: student!.id } : { ...rest, meets });
      toast.success(pass ? "Noted. The family gets a notification in the app." : "Visitor noted");
      onSaved();
    } catch (err) {
      toast.error(why(err, "Could not save the entry"));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-bold text-foreground">{pass ? "Student leaves early" : "Visitor comes in"}</h2>
      <p className="mt-1 text-xs text-slate-500">
        {pass ? "The time is noted now. The family and the class teacher get a notification with the name of the person who takes the child."
          : "The time is noted now. Press “Went out” when the visitor leaves."}
      </p>
      {pass && (
        <div className="mt-4">
          {student ? (
            <p className="flex flex-wrap items-center gap-2 text-sm text-foreground">
              <span className="font-semibold">{student.full_name}</span>
              <span className="text-slate-500">{student.class_section || "No class"} · Adm. {student.admission_number}</span>
              <button type="button" onClick={() => setStudent(null)} className="font-semibold text-indigo-700 hover:underline">Change</button>
            </p>
          ) : <StudentQuickSearch slug={slug} onPick={setStudent} />}
        </div>
      )}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className={LABEL}>{pass ? "Who takes the child" : "Visitor's name"}
          <input required minLength={2} maxLength={100} value={f.name} onChange={set("name")} className={FIELD} />
        </label>
        {pass ? (
          <label className={LABEL}>Relation (optional)
            <input maxLength={50} value={f.relation} onChange={set("relation")} placeholder="Father, aunt, driver…" className={FIELD} />
          </label>
        ) : (
          <label className={LABEL}>Meets whom (optional)
            <input maxLength={100} value={f.meets} onChange={set("meets")} placeholder="Principal, office…" className={FIELD} />
          </label>
        )}
        <label className={LABEL}>Phone (optional)
          <input type="tel" maxLength={20} value={f.phone} onChange={set("phone")} className={FIELD} />
        </label>
        <label className={`${LABEL} sm:col-span-2 lg:col-span-3`}>Reason
          <input required minLength={2} maxLength={300} value={f.reason} onChange={set("reason")} placeholder={pass ? "Not well, doctor's appointment…" : "Admission, delivery, meeting…"} className={FIELD} />
        </label>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={saving} className={PRIMARY}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} Save</button>
        <button type="button" onClick={onClose} className={PLAIN}>Close</button>
      </div>
    </form>
  );
}

export default function GatePage() {
  const { slug } = useParams<{ slug: string }>();
  const [date, setDate] = useState(""); // "" = today
  const [data, setData] = useState<{ day: string; today: string; school?: string; data: Row[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState<"visitor" | "student" | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setData((await api.get("/gate", { params: date ? { day: date } : {} })).data);
    } catch {
      setFailed(true);
    }
  }, [date]);
  useEffect(() => { setData(null); load(); }, [load]);

  const act = async (r: Row, call: () => Promise<unknown>, done: string) => {
    try {
      setBusy(r.id);
      await call();
      toast.success(done);
    } catch (e) {
      toast.error(why(e, "Could not update the entry"));
    } finally {
      setBusy("");
      load();
    }
  };
  const remove = (r: Row) => {
    if (confirm(r.student_id ? `Remove the entry of ${r.student_name}? The family is told that it was a mistake.` : `Remove the entry of ${r.name}?`)) {
      act(r, () => api.delete(`/gate/${r.id}`), "Entry removed");
    }
  };

  const rows = data?.data || [];
  const inside = rows.filter((r) => !r.student_id && !r.out_at).length;
  const isToday = !!data && data.day === data.today;

  return (
    <div className="max-w-7xl mx-auto">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile"><DoorOpen className="h-6 w-6 text-indigo-600" /></div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Gate Register</h1>
            <p className="mt-1 text-sm text-slate-500">Visitors, and students who leave early{isToday && inside ? ` · ${inside} visitor${inside === 1 ? "" : "s"} inside now` : ""}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setAdding("visitor")} className={PRIMARY}><LogIn className="h-4 w-4" /> Visitor in</button>
          <button type="button" onClick={() => setAdding("student")} className={PRIMARY}><LogOut className="h-4 w-4" /> Student leaves</button>
          <input type="date" aria-label="Day" value={date || data?.today || ""} max={data?.today} onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-foreground focus:outline-none focus:border-indigo-500" />
        </div>
      </div>

      {adding && <Entry key={adding} kind={adding} slug={slug} onClose={() => setAdding(null)} onSaved={() => { setAdding(null); if (date) setDate(""); else load(); }} />}

      {failed ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
          <p className="text-sm text-slate-600">Could not load the gate register.</p>
          <button type="button" onClick={load} className={`${PLAIN} mt-3`}>Try again</button>
        </div>
      ) : !data ? (
        <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" aria-label="Loading" /></div>
      ) : !rows.length ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-20 text-center">
          <h3 className="text-lg font-semibold text-foreground">Nothing noted {isToday ? "today" : `on ${day(data.day)}`}</h3>
          <p className="mt-2 text-sm text-slate-500">Note visitors when they come in, and students who go home before the end of school.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground">
                  {r.student_id ? `${r.student_name}${r.class_section ? ` (${r.class_section})` : ""}` : r.name}
                  <span className="ml-2 rounded-lg border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">{r.student_id ? "Student" : "Visitor"}</span>
                </p>
                <p className="mt-1 text-sm text-slate-700">{r.reason}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {[r.student_id ? `With ${r.name}${r.relation ? ` (${r.relation})` : ""}` : r.meets && `Meets ${r.meets}`, r.phone, r.noted_by && `Noted by ${r.noted_by}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <p className="text-sm text-slate-700 md:w-52">
                {r.day !== data.day && <span className="block font-semibold text-amber-700">Since {day(r.day)}</span>}
                {r.student_id
                  ? <>Left {time(r.out_at)}{r.in_at ? `, back ${time(r.in_at)}` : ""}</>
                  : <>In {time(r.in_at)}{r.out_at ? `, out ${time(r.out_at)}` : <b className="text-amber-700"> · inside</b>}</>}
              </p>
              <div className="flex flex-wrap gap-2">
                {(r.student_id ? !r.in_at && isToday : !r.out_at) && (
                  <button type="button" disabled={!!busy} className={PLAIN}
                    onClick={() => act(r, () => api.post(`/gate/${r.id}/close`), r.student_id ? "Marked as back" : "Marked as gone")}>
                    {busy === r.id && <Loader2 className="h-4 w-4 animate-spin" />}{r.student_id ? "Came back" : "Went out"}
                  </button>
                )}
                {r.student_id && <button type="button" onClick={() => printPass(r, data?.school || "")} className={PLAIN}><Printer className="h-4 w-4" /> Pass</button>}
                {r.day === data.today && (
                  <button type="button" disabled={!!busy} onClick={() => remove(r)} aria-label={`Remove the entry of ${r.student_name || r.name}`} className={`${PLAIN} text-rose-700`}><Trash2 className="h-4 w-4" /></button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
