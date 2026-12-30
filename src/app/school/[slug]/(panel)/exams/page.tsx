"use client";

import React, { useState, useEffect } from "react";
import { FileText, Plus, Trash2, ArrowLeft, Loader2, Save, AlertTriangle, Eye, EyeOff, Settings, Printer } from "lucide-react";
import { byClassOrder } from "@/lib/classOrder";
import { toast } from "sonner";
import api from "@/lib/api";

interface Exam {
  id: string; name: string; exam_type: string; class_id: string; class_name: string;
  start_date: string | null; end_date: string | null; status: string;
  is_result_published: boolean; result_date: string | null;
  subjects: number; scheduled_subjects: number;
}
interface Paper {
  subject_id: string; subject_name: string; exam_date: string | null;
  start_time: string | null; end_time: string | null;
  max_theory_marks: number; max_practical_marks: number; pass_marks: number;
  room: string | null; invigilator_staff_id: string | null; warnings: string[];
  remove?: boolean;
}
interface Progress { section_id: string; section_name: string; subject_id: string; subject_name: string; students: number; entered: number; teachers: string; complete: boolean }
interface Result { student_id: string; student_name: string; roll_number: string; section_name: string; total_obtained: number; total_max: number; percentage: number; grade: string; class_rank: number | null; result_status: string; final_percentage?: number | null; final_grade?: string | null; final_rank?: number | null; final_passed?: boolean | null; final_failed?: string[] | null }
interface Final { formula: string; waiting: string; uncounted: string[]; ready: boolean }
interface CardNote { student_id: string; student_name: string; roll_number: string; grades: Record<string, string>; remark: string; dirty?: boolean }
interface CardSheet { remarks?: string[]; areas: string[]; removed?: string[]; grades: string[]; students: CardNote[] }
interface Stats { students: number; entered: number; absent: number; appeared: number; average: number | null; average_percent: number | null; highest: number | null; lowest: number | null; passed: number | null; pass_percent: number | null }
interface PaperStats extends Stats { subject_id: string; subject_name: string; max_marks: number; pass_marks: number; sections: (Stats & { section_id: string; section_name: string; teachers: string })[] }
interface SheetStudent { student_id: string; student_name: string; roll_number: string; theory_marks: number | null; practical_marks: number | null; total_marks: number | null; grade: string | null; is_absent: boolean; is_exempted: boolean; remarks: string }
interface Sheet { subject_id: string; subject_name: string; section_name: string; locked: boolean; max_theory_marks: number; max_practical_marks: number; students: SheetStudent[] }

const input = "rounded-lg bg-white border border-slate-200 px-2 py-1.5 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";
const btn = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-40";
const card = "rounded-2xl border border-slate-200 bg-white";
const errMsg = (e: any, fb: string) => {
  const d = e?.response?.data?.detail;
  return typeof d === "string" ? d : d?.message || (Array.isArray(d) ? d[0]?.msg : null) || e?.response?.data?.error?.message || fb;
};
const fmtDate = (d?: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const list = (raw: any): any[] => {
  const d = raw?.data ?? raw;
  return Array.isArray(d) ? d : Array.isArray(d?.items) ? d.items : Array.isArray(raw?.items) ? raw.items : [];
};
const STATUS: Record<string, string> = {
  draft: "bg-slate-500/15 text-slate-700 border-slate-500/30",
  scheduled: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30",
  completed: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  published: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
};

export default function ExamsPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<Exam | null>(null);
  const [settings, setSettings] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await api.get("/exam-portal/exams");
      const data: Exam[] = res.data?.data || [];
      setExams(data);
      setOpen((o) => (o ? data.find((x) => x.id === o.id) || null : null));
    } catch (e) {
      toast.error(errMsg(e, "Failed to load exams"));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const remove = async (x: Exam) => {
    if (!confirm(`Delete "${x.name}" for ${x.class_name}? Marks entered for it will be hidden.`)) return;
    try {
      await api.delete(`/exam-portal/exams/${x.id}`);
      toast.success("Exam deleted");
      load();
    } catch (e) {
      toast.error(errMsg(e, "Could not delete exam"));
    }
  };

  if (settings) return <ExamSettings onBack={() => setSettings(false)} />;
  if (open) return <ExamDetail exam={open} onBack={() => { setOpen(null); load(); }} onChanged={load} />;

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
            <FileText className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Exams & Results</h1>
            <p className="text-sm text-slate-500 mt-1">Date sheet, marks entry progress and result publishing</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setSettings(true)} className={`${btn} bg-slate-100 border border-slate-200 text-slate-800 hover:bg-slate-200`}>
            <Settings className="w-4 h-4" /> Settings
          </button>
          <button type="button" onClick={() => setCreating((c) => !c)} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}>
            <Plus className="w-4 h-4" /> New exam
          </button>
        </div>
      </div>

      {creating && <CreateExam onDone={() => { setCreating(false); load(); }} />}

      {loading ? (
        <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-indigo-700" /></div>
      ) : exams.length === 0 ? (
        <div className={`${card} px-6 py-20 text-center`}>
          <h3 className="text-lg font-semibold text-foreground">No exams yet</h3>
          <p className="mt-2 text-sm text-slate-500">Click “New exam” to create one for one or more classes.</p>
        </div>
      ) : (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
            <thead className="text-left text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr><th className="p-3">Exam</th><th className="p-3">Class</th><th className="p-3">Dates</th><th className="p-3">Date sheet</th><th className="p-3">Status</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {exams.map((x) => {
                const st = x.is_result_published ? "published" : x.status;
                return (
                  <tr key={x.id} className="border-b border-slate-200 hover:bg-slate-100 cursor-pointer" onClick={() => setOpen(x)}>
                    <td className="p-3"><button type="button" className="font-semibold text-foreground hover:underline">{x.name}</button><p className="text-xs text-slate-500">{x.exam_type}</p></td>
                    <td className="p-3 text-slate-700">{x.class_name}</td>
                    <td className="p-3 text-slate-500">{fmtDate(x.start_date)} – {fmtDate(x.end_date)}</td>
                    <td className="p-3 text-slate-700">{x.scheduled_subjects}/{x.subjects} scheduled</td>
                    <td className="p-3">
                      <span className={`rounded-lg border px-2 py-1 text-[11px] font-bold uppercase ${STATUS[st] || STATUS.draft}`}>{st}</span>
                      {x.is_result_published && x.result_date ? <p className="text-[11px] text-slate-500 mt-1">Parents see from {fmtDate(x.result_date)}</p> : null}
                    </td>
                    <td className="p-3 text-right">
                      <button type="button" title="Delete" aria-label={`Delete ${x.name}, ${x.class_name}`} onClick={(e) => { e.stopPropagation(); remove(x); }} disabled={x.is_result_published}
                        className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-500/10 disabled:opacity-30">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function CreateExam({ onDone }: { onDone: () => void }) {
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [f, setF] = useState({ name: "", exam_type: "Half Yearly", start_date: "", end_date: "" });
  const [picked, setPicked] = useState<string[]>([]);
  const [types, setTypes] = useState(["Unit Test", "Periodic Test", "Half Yearly", "Annual", "Pre-Board"]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/classes").then((r) => {
      const c = list(r.data).map((x: any) => ({ id: x.id, name: x.name, numeric_level: x.numeric_level }));
      setClasses(c.sort(byClassOrder));
    }).catch(() => toast.error("Failed to load classes"));
    api.get("/exam-types").then((r) => {
      const saved: string[] = (r.data?.data ?? r.data).items.map((t: any) => t.name);
      setTypes((d) => [...saved, ...d.filter((x) => !saved.some((y) => y.toLowerCase() === x.toLowerCase()))]);
    }).catch(() => {});
  }, []);

  const submit = async () => {
    try {
      setSaving(true);
      const res = await api.post("/exam-portal/exams", {
        ...f, class_ids: picked, start_date: f.start_date || null, end_date: f.end_date || null,
      });
      toast.success(`Exam created for ${res.data?.data?.length || picked.length} class(es). Now set the date sheet.`);
      onDone();
    } catch (e) {
      toast.error(errMsg(e, "Could not create exam"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`${card} p-5 mb-6 space-y-4`}>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="text-xs text-slate-500">Exam name
          <input className={`${input} w-full mt-1`} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Half Yearly 2026" />
        </label>
        <label className="text-xs text-slate-500">Exam type
          <input className={`${input} w-full mt-1`} list="exam-types" value={f.exam_type} onChange={(e) => setF({ ...f, exam_type: e.target.value })} />
          <datalist id="exam-types">{types.map((t) => <option key={t} value={t} />)}</datalist>
        </label>
        <label className="text-xs text-slate-500">Start date
          <input type="date" className={`${input} w-full mt-1`} value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} />
        </label>
        <label className="text-xs text-slate-500">End date
          <input type="date" className={`${input} w-full mt-1`} value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} />
        </label>
      </div>
      <div>
        <div className="flex items-center gap-3 mb-2">
          <p className="text-xs text-slate-500">Classes ({picked.length} selected)</p>
          <button type="button" className="text-xs text-indigo-700" onClick={() => setPicked(picked.length === classes.length ? [] : classes.map((c) => c.id))}>
            {picked.length === classes.length ? "Clear" : "Select all"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {classes.map((c) => {
            const on = picked.includes(c.id);
            return (
              <button key={c.id} type="button" aria-pressed={on} onClick={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])}
                className={`rounded-lg px-3 py-1.5 text-sm border ${on ? "bg-indigo-600 border-indigo-500 text-white" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-100"}`}>
                {c.name}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-slate-500">Each class gets its own exam with all its subjects added. You set dates, times and invigilators next.</p>
      <button type="button" disabled={saving || f.name.trim().length < 2 || !f.exam_type.trim() || !picked.length} onClick={submit}
        className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}>
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Create exam
      </button>
    </div>
  );
}

// Something typed in the open exam and not saved yet; asked about before leaving that sheet
const unsaved = { on: false };
const mayLeave = () => {
  if (unsaved.on && !confirm("Leave without saving your changes?")) return false;
  unsaved.on = false;
  return true;
};

function ExamDetail({ exam, onBack, onChanged }: { exam: Exam; onBack: () => void; onChanged: () => void }) {
  const [tab, setTab] = useState<"sheet" | "marks" | "remarks" | "results" | "analysis">("sheet");
  return (
    <div className="max-w-7xl mx-auto">
      <button type="button" onClick={() => mayLeave() && onBack()} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-foreground mb-4">
        <ArrowLeft className="w-4 h-4" /> All exams
      </button>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{exam.name} · {exam.class_name}</h1>
      <p className="text-sm text-slate-500 mt-1">{exam.exam_type} · {fmtDate(exam.start_date)} – {fmtDate(exam.end_date)}</p>
      <div className="flex flex-wrap gap-2 my-5">
        {([["sheet", "Date sheet"], ["marks", "Marks entry"], ["remarks", "Remarks & grades"], ["results", "Results"], ["analysis", "Analysis"]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => tab !== k && mayLeave() && setTab(k)}
            className={`rounded-lg px-4 py-2 text-sm font-medium border ${tab === k ? "bg-indigo-600 border-indigo-500 text-white" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-100"}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === "sheet" && <DateSheet exam={exam} onChanged={onChanged} />}
      {tab === "marks" && <MarksProgress exam={exam} />}
      {tab === "remarks" && <CardNotes exam={exam} />}
      {tab === "results" && <Results exam={exam} onChanged={onChanged} />}
      {tab === "analysis" && <Analysis exam={exam} />}
    </div>
  );
}

/** Report cards / admit cards for the whole class or one section: opens a printable page in a new tab */
function PrintCards({ exam, items }: { exam: Exam; items: { label: string; path: string; params?: Record<string, unknown> }[] }) {
  const [sections, setSections] = useState<{ id: string; name: string }[]>([]);
  const [section, setSection] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    api.get(`/sections`, { params: { class_id: exam.class_id } }).then((r) => setSections(list(r.data))).catch(() => {});
  }, [exam.class_id]);

  const open = async (label: string, path: string, params?: Record<string, unknown>) => {
    const tab = window.open("", "_blank"); // opened on the click itself, or the browser blocks it as a pop-up
    if (!tab) return toast.error("Allow pop-ups for this site to open the print page.");
    tab.document.write("<p style='font:16px Arial;padding:24px'>Preparing cards…</p>");
    try {
      setBusy(label);
      const r = await api.get(`/exam-portal/exams/${exam.id}/${path}`, { params: { ...params, section_id: section || undefined }, timeout: 60000 });
      tab.document.open();
      tab.document.write(r.data.data.html);
      tab.document.close();
    } catch (e) {
      tab.close();
      toast.error(errMsg(e, "Could not prepare the cards"));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {sections.length > 1 && (
        <select aria-label="Section to print" className={input} value={section} onChange={(e) => setSection(e.target.value)}>
          <option value="">All sections</option>
          {sections.map((s) => <option key={s.id} value={s.id}>Section {s.name}</option>)}
        </select>
      )}
      {items.map((i) => (
        <button key={i.label} type="button" disabled={!!busy} onClick={() => open(i.label, i.path, i.params)} className={`${btn} bg-slate-100 border border-slate-200 text-slate-800 hover:bg-slate-200`}>
          {busy === i.label ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} {i.label}
        </button>
      ))}
    </div>
  );
}

function DateSheet({ exam, onChanged }: { exam: Exam; onChanged: () => void }) {
  const [rows, setRows] = useState<Paper[] | null>(null);
  const [staff, setStaff] = useState<{ id: string; name: string; left: boolean }[]>([]);
  const [saving, setSaving] = useState(false);
  const [allSubjects, setAllSubjects] = useState<{ id: string; name: string }[]>([]);
  const [pick, setPick] = useState("");
  const [newName, setNewName] = useState("");

  useEffect(() => {
    api.get(`/exam-portal/exams/${exam.id}/date-sheet`).then((r) => setRows(r.data.data.subjects))
      .catch((e) => toast.error(errMsg(e, "Failed to load date sheet")));
    api.get("/exam-portal/subjects").then((r) => setAllSubjects(r.data.data || [])).catch(() => {});
    // /staff gives at most 200 per page: load every page so big schools see all staff
    (async () => {
      const all: any[] = [];
      for (let page = 1; page <= 50; page++) {
        const r = await api.get("/staff", { params: { per_page: 200, page } });
        all.push(...list(r.data));
        if (page >= (r.data?.total_pages || 1)) break;
      }
      setStaff(all.map((s: any) => ({ id: s.id, left: !["active", "on_leave"].includes(s.status), name: `${s.first_name || ""} ${s.last_name || ""}`.trim() || s.email })));
    })().catch(() => {});
  }, [exam.id]);

  const set = (i: number, patch: Partial<Paper>) => {
    unsaved.on = true;
    setRows((r) => r!.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  };

  const save = async () => {
    try {
      setSaving(true);
      const keep = rows!.filter((r) => !r.remove);
      const res = await api.put(`/exam-portal/exams/${exam.id}/date-sheet`, {
        subjects: keep.map((r) => ({
          subject_id: r.subject_id, exam_date: r.exam_date || null,
          start_time: r.start_time?.slice(0, 5) || null, end_time: r.end_time?.slice(0, 5) || null,
          max_theory_marks: Number(r.max_theory_marks) || 0, max_practical_marks: Number(r.max_practical_marks) || 0,
          pass_marks: Number(r.pass_marks) || 0, invigilator_staff_id: r.invigilator_staff_id || null, room: r.room || null,
        })),
        remove_subject_ids: rows!.filter((r) => r.remove).map((r) => r.subject_id),
      });
      setRows(res.data.data.subjects);
      unsaved.on = false;
      const warn = res.data.data.subjects.some((s: Paper) => s.warnings.length);
      warn ? toast.warning("Saved. Some papers need a look: see the red notes") : toast.success("Date sheet saved");
      onChanged();
    } catch (e) {
      toast.error(errMsg(e, "Could not save date sheet"));
    } finally {
      setSaving(false);
    }
  };

  // A new row is saved to the exam with "Save date sheet".
  const addRow = (id: string, name: string) => { unsaved.on = true; setRows((rs) => [...(rs || []), {
    subject_id: id, subject_name: name, exam_date: null, start_time: null, end_time: null,
    max_theory_marks: 100, max_practical_marks: 0, pass_marks: 33, room: null, invigilator_staff_id: null, warnings: [],
  }]); };
  const createSubject = async () => {
    const name = newName.trim();
    const same = allSubjects.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (same) { if (!rows?.some((r) => r.subject_id === same.id)) addRow(same.id, same.name); setNewName(""); return; }
    try {
      const s = (await api.post("/exam-portal/subjects", { name })).data.data;
      setAllSubjects((a) => a.some((x) => x.id === s.id) ? a : [...a, s]);
      addRow(s.id, s.name);
      setNewName("");
    } catch (e) {
      toast.error(errMsg(e, "Could not create the subject"));
    }
  };

  if (!rows) return <div className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-indigo-700" /></div>;
  const locked = exam.is_result_published;

  return (
    <div className={`${card} p-4`}>
      {locked && <p className="text-sm text-amber-700 mb-3">Results are published. Unpublish them to change the date sheet.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr><th className="p-2">Subject</th><th className="p-2">Date</th><th className="p-2">Start</th><th className="p-2">End</th>
              <th className="p-2">Theory</th><th className="p-2">Practical</th><th className="p-2">Pass</th><th className="p-2">Invigilator</th><th className="p-2">Room</th><th className="p-2">Remove</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <React.Fragment key={r.subject_id}>
                <tr className={`border-t border-slate-200 ${r.remove ? "opacity-40" : ""}`}>
                  <td className="p-2 font-medium text-foreground whitespace-nowrap">{r.subject_name}</td>
                  <td className="p-2"><input aria-label={`${r.subject_name}: date`} type="date" disabled={locked} className={input} value={r.exam_date || ""} onChange={(e) => set(i, { exam_date: e.target.value })} /></td>
                  <td className="p-2"><input aria-label={`${r.subject_name}: start time`} type="time" disabled={locked} className={input} value={r.start_time?.slice(0, 5) || ""} onChange={(e) => set(i, { start_time: e.target.value })} /></td>
                  <td className="p-2"><input aria-label={`${r.subject_name}: end time`} type="time" disabled={locked} className={input} value={r.end_time?.slice(0, 5) || ""} onChange={(e) => set(i, { end_time: e.target.value })} /></td>
                  <td className="p-2"><input aria-label={`${r.subject_name}: theory marks`} type="number" min={0} disabled={locked} className={`${input} w-20`} value={r.max_theory_marks} onChange={(e) => set(i, { max_theory_marks: e.target.value as any })} /></td>
                  <td className="p-2"><input aria-label={`${r.subject_name}: practical marks`} type="number" min={0} disabled={locked} className={`${input} w-20`} value={r.max_practical_marks} onChange={(e) => set(i, { max_practical_marks: e.target.value as any })} /></td>
                  <td className="p-2"><input aria-label={`${r.subject_name}: pass marks`} type="number" min={0} disabled={locked} className={`${input} w-20`} value={r.pass_marks} onChange={(e) => set(i, { pass_marks: e.target.value as any })} /></td>
                  <td className="p-2">
                    <select aria-label={`${r.subject_name}: invigilator`} disabled={locked} className={`${input} max-w-[170px]`} value={r.invigilator_staff_id || ""} onChange={(e) => set(i, { invigilator_staff_id: e.target.value || null })}>
                      <option value="">— None —</option>
                      {staff.filter((s) => !s.left || s.id === r.invigilator_staff_id).map((s) => <option key={s.id} value={s.id}>{s.name}{s.left ? " · left the school" : ""}</option>)}
                    </select>
                  </td>
                  <td className="p-2"><input aria-label={`${r.subject_name}: room`} disabled={locked} className={`${input} w-24`} value={r.room || ""} placeholder="R-101" onChange={(e) => set(i, { room: e.target.value })} /></td>
                  <td className="p-2 text-center"><input type="checkbox" aria-label={`Remove ${r.subject_name}`} disabled={locked} checked={!!r.remove} onChange={(e) => set(i, { remove: e.target.checked })} /></td>
                </tr>
                {r.warnings.map((w) => (
                  <tr key={w}><td colSpan={10} className="px-2 pb-2 text-xs text-red-700"><AlertTriangle className="inline w-3 h-3 mr-1" />{r.subject_name}: {w}</td></tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="text-sm text-slate-500 p-4">No subjects in this exam yet. Add them below, then save the date sheet.</p>}
      {!locked && (
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <select aria-label="Subject to add" className={`${input} max-w-[220px]`} value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">— Add a subject —</option>
            {allSubjects.filter((s) => !rows.some((r) => r.subject_id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button type="button" disabled={!pick} onClick={() => { addRow(pick, allSubjects.find((s) => s.id === pick)!.name); setPick(""); }}
            className={`${btn} bg-slate-100 text-slate-700 hover:bg-slate-200`}><Plus className="w-4 h-4" /> Add</button>
          <input aria-label="New subject name" className={`${input} max-w-[200px]`} placeholder="Or a new subject name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button type="button" disabled={newName.trim().length < 2} onClick={createSubject}
            className={`${btn} bg-slate-100 text-slate-700 hover:bg-slate-200`}><Plus className="w-4 h-4" /> Create and add</button>
        </div>
      )}
      <button type="button" disabled={saving || locked} onClick={save} className={`${btn} mt-4 bg-indigo-600 text-white hover:bg-indigo-700`}>
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save date sheet
      </button>
      {exam.scheduled_subjects > 0 && (
        <div className="mt-4 pt-4 border-t border-slate-200">
          <PrintCards exam={exam} items={[{ label: "Print admit cards", path: "admit-cards" }]} />
          <p className="text-xs text-slate-500 mt-2">Uses the saved date sheet. Save your changes first.</p>
        </div>
      )}
    </div>
  );
}

function MarksProgress({ exam }: { exam: Exam }) {
  const [data, setData] = useState<{ items: Progress[]; total_entered: number; total_expected: number } | null>(null);
  const [sheet, setSheet] = useState<Progress | null>(null);

  const load = () => api.get(`/exam-portal/exams/${exam.id}/progress`).then((r) => setData(r.data.data))
    .catch((e) => toast.error(errMsg(e, "Failed to load progress")));
  useEffect(() => { load(); }, [exam.id]);

  if (sheet) return <MarksSheet exam={exam} p={sheet} onClose={() => { setSheet(null); load(); }} />;
  if (!data) return <div className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-indigo-700" /></div>;

  return (
    <div className={`${card} p-4`}>
      <p className="text-sm text-slate-700 mb-3">
        Teachers enter marks from their app. Overall: <b className="text-foreground">{data.total_entered}/{data.total_expected}</b> marks entered.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr><th className="p-2">Section</th><th className="p-2">Subject</th><th className="p-2">Teacher</th><th className="p-2">Entered</th><th className="p-2" /></tr>
          </thead>
          <tbody>
            {data.items.map((p) => (
              <tr key={p.section_id + p.subject_id} className="border-t border-slate-200">
                <td className="p-2 text-foreground">{p.section_name}</td>
                <td className="p-2 text-slate-700">{p.subject_name}</td>
                <td className="p-2 text-slate-500">{p.teachers || "—"}</td>
                <td className="p-2">
                  <span className={p.complete ? "text-emerald-700" : p.entered ? "text-amber-700" : "text-slate-500"}>{p.entered}/{p.students}</span>
                </td>
                <td className="p-2 text-right">
                  <button type="button" onClick={() => setSheet(p)} aria-label={`View or edit marks: ${p.subject_name}, section ${p.section_name}`} className="text-xs text-indigo-700 hover:underline">View / edit</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!data.items.length && <p className="text-sm text-slate-500 p-4">No students or subjects in this class yet.</p>}
    </div>
  );
}

function MarksSheet({ exam, p, onClose }: { exam: Exam; p: Progress; onClose: () => void }) {
  const [s, setS] = useState<Sheet | null>(null);
  const [saving, setSaving] = useState(false);
  const url = `/exam-portal/exams/${exam.id}/sheet`;

  useEffect(() => {
    api.get(url, { params: { subject_id: p.subject_id, section_id: p.section_id } }).then((r) => setS(r.data.data))
      .catch((e) => { toast.error(errMsg(e, "Failed to load marks")); onClose(); });
  }, [p.subject_id, p.section_id]);

  const set = (i: number, patch: Partial<SheetStudent>) => {
    unsaved.on = true;
    setS((x) => x && { ...x, students: x.students.map((st, j) => (j === i ? { ...st, ...patch } : st)) });
  };
  const num = (v: string) => (v === "" ? null : Number(v));

  const save = async () => {
    try {
      setSaving(true);
      const res = await api.post(url, {
        subject_id: p.subject_id, section_id: p.section_id,
        marks: s!.students.map((st) => ({
          student_id: st.student_id, theory_marks: st.is_absent ? null : st.theory_marks,
          practical_marks: st.is_absent ? null : st.practical_marks, is_absent: st.is_absent, is_exempted: !!st.is_exempted, remarks: st.remarks || null,
        })),
      });
      setS(res.data.data);
      unsaved.on = false;
      toast.success("Marks saved");
    } catch (e) {
      toast.error(errMsg(e, "Could not save marks"));
    } finally {
      setSaving(false);
    }
  };

  if (!s) return <div className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-indigo-700" /></div>;
  const prac = s.max_practical_marks > 0;

  return (
    <div className={`${card} p-4`}>
      <button type="button" onClick={() => mayLeave() && onClose()} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-foreground mb-3"><ArrowLeft className="w-4 h-4" /> Back to progress</button>
      <h3 className="text-lg font-bold text-foreground">{s.subject_name} · Section {s.section_name}</h3>
      <p className="text-xs text-slate-500 mb-3">Max theory {s.max_theory_marks}{prac ? ` · practical ${s.max_practical_marks}` : ""}. Clear a row to remove its marks. Tick Not taken for a student who does not have this subject: it is left out of their total and percentage.</p>
      {s.locked && <p className="text-sm text-amber-700 mb-3">Results are published — marks are locked.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr><th className="p-2">Roll</th><th className="p-2">Student</th><th className="p-2">Theory</th>{prac && <th className="p-2">Practical</th>}<th className="p-2">Absent</th><th className="p-2">Not taken</th><th className="p-2">Total</th><th className="p-2">Grade</th></tr>
          </thead>
          <tbody>
            {s.students.map((st, i) => (
              <tr key={st.student_id} className="border-t border-slate-200">
                <td className="p-2 text-slate-500">{st.roll_number}</td>
                <td className="p-2 text-foreground">{st.student_name}</td>
                <td className="p-2"><input type="number" aria-label={`${st.student_name}: theory marks`} min={0} max={s.max_theory_marks} step="0.5" disabled={s.locked || st.is_absent || st.is_exempted} className={`${input} w-20`}
                  value={st.is_absent || st.is_exempted ? "" : st.theory_marks ?? ""} onChange={(e) => set(i, { theory_marks: num(e.target.value) })} /></td>
                {prac && <td className="p-2"><input type="number" aria-label={`${st.student_name}: practical marks`} min={0} max={s.max_practical_marks} step="0.5" disabled={s.locked || st.is_absent || st.is_exempted} className={`${input} w-20`}
                  value={st.is_absent || st.is_exempted ? "" : st.practical_marks ?? ""} onChange={(e) => set(i, { practical_marks: num(e.target.value) })} /></td>}
                <td className="p-2"><input type="checkbox" aria-label={`${st.student_name} absent`} disabled={s.locked || st.is_exempted} checked={st.is_absent} onChange={(e) => set(i, { is_absent: e.target.checked })} /></td>
                <td className="p-2"><input type="checkbox" aria-label={`${st.student_name} does not take this subject`} disabled={s.locked} checked={!!st.is_exempted} onChange={(e) => set(i, { is_exempted: e.target.checked, ...(e.target.checked ? { is_absent: false } : {}) })} /></td>
                <td className="p-2 text-slate-700">{st.total_marks ?? "—"}</td>
                <td className="p-2 text-slate-700">{st.grade || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" disabled={saving || s.locked || !s.students.length} onClick={save} className={`${btn} mt-4 bg-indigo-600 text-white hover:bg-indigo-700`}>
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save marks
      </button>
    </div>
  );
}

/** Class teacher's remark and co-scholastic grades (Art, Discipline...) printed on the report card */
function CardNotes({ exam }: { exam: Exam }) {
  const [sections, setSections] = useState<{ id: string; name: string }[] | null>(null);
  const [section, setSection] = useState("");
  const [s, setS] = useState<CardSheet | null>(null);
  const [saving, setSaving] = useState(false);
  const url = `/exam-portal/exams/${exam.id}/card-notes`;

  useEffect(() => {
    api.get(`/sections`, { params: { class_id: exam.class_id } }).then((r) => { const l = list(r.data); setSections(l); setSection(l[0]?.id || ""); })
      .catch((e) => toast.error(errMsg(e, "Failed to load sections")));
  }, [exam.class_id]);
  useEffect(() => {
    if (!section) return;
    let old = false;
    api.get(url, { params: { section_id: section } }).then((r) => { if (!old) setS(r.data.data); }).catch((e) => toast.error(errMsg(e, "Failed to load remarks")));
    return () => { old = true; };
  }, [url, section]);

  const dirty = s?.students.filter((x) => x.dirty) || [];
  const cols = s ? [...new Set([...s.areas, ...(s.removed || [])])] : [];
  const set = (i: number, patch: Partial<CardNote>) => {
    unsaved.on = true;
    setS((x) => x && { ...x, students: x.students.map((n, j) => (j === i ? { ...n, ...patch, dirty: true } : n)) });
  };
  const save = async () => {
    try {
      setSaving(true);
      const r = await api.post(url, { section_id: section, notes: dirty.map(({ student_id, grades, remark }) => ({ student_id, grades, remark })) });
      setS(r.data.data);
      unsaved.on = false;
      toast.success("Saved");
    } catch (e) {
      toast.error(errMsg(e, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  if (sections && !sections.length) return <p className="text-sm text-slate-500 p-4">This class has no section yet.</p>;
  return (
    <div className={`${card} p-4`}>
      <p className="text-sm text-slate-700">Printed on the report card. The class teacher can also fill this in the app: Exams &amp; Marks &gt; Report cards.</p>
      <p className="text-xs text-slate-500 mt-1 mb-3">{exam.is_result_published ? "Results are published: the teacher cannot change this any more, you can. Parents see a change at once." : "The teacher can change this until the results are published."} The areas and grades are set in Exams &gt; Settings.</p>
      {(sections?.length || 0) > 1 && (
        <select aria-label="Section" className={`${input} mb-3`} value={section}
          onChange={(e) => { if (!mayLeave()) return; setS(null); setSection(e.target.value); }}>
          {sections!.map((x) => <option key={x.id} value={x.id}>Section {x.name}</option>)}
        </select>
      )}
      {!s ? <div className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-indigo-700" /></div> : !s.students.length ? (
        <p className="text-sm text-slate-500">No students in this section.</p>
      ) : (
        <>
          <datalist id="ready-remarks">{(s.remarks || []).map((r) => <option key={r} value={r} />)}</datalist>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead className="text-left text-xs uppercase text-slate-500 align-bottom">
                <tr><th className="p-2">Roll</th><th className="p-2">Student</th>{cols.map((a) => <th key={a} className="p-2 max-w-[120px]">{a}{s.removed?.includes(a) && <span className="block normal-case text-amber-700">Not used any more</span>}</th>)}<th className="p-2">Class teacher&apos;s remark</th></tr>
              </thead>
              <tbody>
                {s.students.map((n, i) => (
                  <tr key={n.student_id} className="border-t border-slate-200">
                    <td className="p-2 text-slate-500">{n.roll_number}</td>
                    <td className="p-2 text-foreground whitespace-nowrap">{n.student_name}</td>
                    {cols.map((a) => (
                      <td key={a} className="p-2">
                        <select aria-label={`${a}, ${n.student_name}`} className={input} value={n.grades[a] || ""} onChange={(e) => set(i, { grades: { ...n.grades, [a]: e.target.value } })}>
                          <option value="">—</option>
                          {[...(s.removed?.includes(a) ? [] : s.grades), ...(n.grades[a] && (s.removed?.includes(a) || !s.grades.includes(n.grades[a])) ? [n.grades[a]] : [])].map((g) => <option key={g}>{g}</option>)}
                        </select>
                      </td>
                    ))}
                    <td className="p-2"><input list="ready-remarks" aria-label={`Remark, ${n.student_name}`} maxLength={250} className={`${input} w-full min-w-[260px]`} value={n.remark} placeholder="e.g. Hard working, reads well" onChange={(e) => set(i, { remark: e.target.value })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" disabled={saving || !dirty.length} onClick={save} className={`${btn} mt-4 bg-indigo-600 text-white hover:bg-indigo-700`}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
          </button>
        </>
      )}
    </div>
  );
}

function Results({ exam, onChanged }: { exam: Exam; onChanged: () => void }) {
  const [today] = useState(() => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)); // IST
  const [rows, setRows] = useState<Result[] | null>(null);
  const [final, setFinal] = useState<Final | null>(null);
  const [reveal, setReveal] = useState(exam.result_date || today);
  const [missing, setMissing] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = () => api.get(`/exam-portal/exams/${exam.id}/results`).then((r) => { setRows(r.data.data); setFinal(r.data.final ?? null); })
    .catch((e) => toast.error(errMsg(e, "Failed to load results")));
  useEffect(() => { load(); }, [exam.id, exam.is_result_published]);

  const publish = async (force: boolean) => {
    try {
      setBusy(true);
      const res = await api.post(`/exam-portal/exams/${exam.id}/publish`, { result_date: reveal, force });
      const d = res.data.data;
      toast.success(`Results ready: ${d.passed ?? 0} passed, ${d.failed ?? 0} failed. Parents see them from ${fmtDate(d.result_date)}.`);
      setMissing([]);
      onChanged();
    } catch (e: any) {
      if (e?.response?.status === 409) setMissing(e.response.data?.error?.details?.missing || []);
      else toast.error(errMsg(e, "Could not publish results"));
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async () => {
    if (!confirm("Hide results from parents and unlock marks for editing?")) return;
    try {
      setBusy(true);
      await api.post(`/exam-portal/exams/${exam.id}/unpublish`);
      toast.success("Results hidden. Marks are unlocked.");
      onChanged();
    } catch (e) {
      toast.error(errMsg(e, "Could not unpublish"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className={`${card} p-4`}>
        {exam.is_result_published ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-emerald-700 flex-1">Published. Parents and students see results from <b>{fmtDate(exam.result_date)}</b>.</p>
            <button type="button" disabled={busy} onClick={unpublish} className={`${btn} bg-slate-100 border border-slate-200 text-slate-800 hover:bg-slate-100`}>
              <EyeOff className="w-4 h-4" /> Unpublish
            </button>
            <div className="w-full">
              <PrintCards exam={exam} items={[{ label: "Print report cards", path: "report-cards" }, { label: "Print full session cards", path: "report-cards", params: { session: true } }]} />
              <p className="text-xs text-slate-500 mt-2">Full session cards show every published exam of this class side by side. Parents can open their own child&apos;s card in the app.</p>
              {final && <p className={`text-xs mt-1 ${final.waiting ? "text-amber-700" : "text-slate-500"}`}>
                {final.ready ? `Final result = ${final.formula}. It is also on the full session cards, with a year % for every subject. PASS / FAIL for the year is shown only here and in Session change.`
                  : final.waiting ? `No final result yet (${final.formula}). ${final.waiting}`
                  : "To get one final result for the year, set how much each exam type counts: Exams > Settings > Exam types."}
              </p>}
              {!!final?.uncounted.length && <p className="text-xs mt-1 text-amber-700">Not counted in the final result: {final.uncounted.join(", ")} (its exam type has Final % 0 in Settings).</p>}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-slate-500">Reveal results to parents on
              <input type="date" min={today} className={`${input} block mt-1`} value={reveal} onChange={(e) => setReveal(e.target.value)} />
            </label>
            <button type="button" disabled={busy || !reveal} onClick={() => publish(false)} className={`${btn} bg-emerald-600 text-white hover:bg-emerald-500`}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />} Generate & publish results
            </button>
            <p className="text-xs text-slate-500 w-full">Results (total, %, grade, rank, pass/fail) are calculated from the entered marks. Marks get locked after publishing.</p>
          </div>
        )}
        {missing.length > 0 && (
          <div className="mt-4 rounded-xl bg-amber-500/10 border border-amber-500/20 p-3">
            <p className="text-sm font-semibold text-amber-700">Some marks are not entered yet:</p>
            <ul className="text-xs text-slate-700 mt-1 list-disc pl-5 max-h-40 overflow-y-auto">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
            <p className="text-xs text-slate-600 mt-2">If you publish now, a student with a paper missing gets the result "Withheld" (no %, no rank) until the marks are entered and results are published again.</p>
            <button type="button" disabled={busy} onClick={() => publish(true)} className={`${btn} mt-3 bg-amber-600 text-white hover:bg-amber-500`}>Publish anyway</button>
          </div>
        )}
      </div>

      <div className={`${card} p-4 overflow-x-auto`}>
        {!rows ? (
          <div className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-indigo-700" /></div>
        ) : !rows.length ? (
          <p className="text-sm text-slate-500 p-4">No results yet. They appear here after you publish.</p>
        ) : (
          <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="p-2">Rank</th><th className="p-2">Student</th><th className="p-2">Section</th><th className="p-2">Marks</th><th className="p-2">%</th><th className="p-2">Grade</th><th className="p-2">Result</th>{final?.ready && <><th className="p-2">Final %</th><th className="p-2">Final grade</th><th className="p-2">Final rank</th><th className="p-2">Year</th></>}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.student_id} className="border-t border-slate-200">
                  <td className="p-2 text-slate-700">{r.class_rank ?? "—"}</td>
                  <td className="p-2 text-foreground">{r.student_name} <span className="text-xs text-slate-500">{r.roll_number}</span></td>
                  <td className="p-2 text-slate-500">{r.section_name}</td>
                  <td className="p-2 text-slate-700">{r.total_obtained}/{r.total_max}</td>
                  <td className="p-2 text-slate-700">{r.percentage}</td>
                  <td className="p-2 text-slate-700">{r.grade}</td>
                  <td className={`p-2 font-semibold ${r.result_status === "PASS" ? "text-emerald-700" : r.result_status === "WITHHELD" ? "text-amber-700" : "text-red-700"}`}>{r.result_status}</td>
                  {final?.ready && <><td className="p-2 font-semibold text-foreground">{r.final_percentage ?? "—"}</td><td className="p-2 text-slate-700">{r.final_grade ?? "—"}</td><td className="p-2 text-slate-700">{r.final_rank ?? "—"}</td>
                    <td className={`p-2 font-semibold ${r.final_passed ? "text-emerald-700" : "text-red-700"}`}>{r.final_passed == null ? <span className="text-slate-400">—</span> : r.final_passed ? "PASS" : `FAIL: ${r.final_failed?.join(", ") || "total"}`}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/** Average, highest and pass % of every paper: the whole class first, then each section with its teacher */
function Analysis({ exam }: { exam: Exam }) {
  const [papers, setPapers] = useState<PaperStats[] | null>(null);
  useEffect(() => {
    api.get(`/exam-portal/exams/${exam.id}/analysis`).then((r) => setPapers(r.data.data))
      .catch((e) => { setPapers([]); toast.error(errMsg(e, "Failed to load the analysis")); });
  }, [exam.id]);

  if (!papers) return <div className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-indigo-700" /></div>;
  if (!papers.some((p) => p.entered)) return <p className={`${card} p-6 text-sm text-slate-500`}>No marks yet. The numbers appear as soon as teachers enter marks.</p>;

  const cells = (s: Stats, teachers: string) => (
    <>
      <td className="p-2 text-slate-700">{s.average === null ? "—" : `${s.average} (${s.average_percent}%)`}</td>
      <td className="p-2 text-slate-700">{s.highest ?? "—"}</td>
      <td className="p-2 text-slate-700">{s.lowest ?? "—"}</td>
      <td className="p-2 text-slate-700">{s.pass_percent === null ? "—" : `${s.pass_percent}% (${s.passed} of ${s.appeared})`}</td>
      <td className="p-2"><span className={s.entered >= s.students ? "text-emerald-700" : "text-amber-700"}>{s.entered}/{s.students}</span></td>
      <td className="p-2 text-slate-700">{s.absent}</td>
      <td className="p-2 text-slate-500">{teachers}</td>
    </>
  );
  return (
    <div className={`${card} p-4`}>
      <p className="text-sm text-slate-700 mb-3">Average, highest, lowest and pass % count only the students who sat the paper. Absent students and marks not entered yet are left out.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[820px] whitespace-nowrap">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr><th className="p-2">Subject</th><th className="p-2">Average</th><th className="p-2">Highest</th><th className="p-2">Lowest</th><th className="p-2">Passed</th><th className="p-2">Entered</th><th className="p-2">Absent</th><th className="p-2">Teacher</th></tr>
          </thead>
          {papers.map((p) => (
            <tbody key={p.subject_id} className="border-t border-slate-200">
              <tr>
                <td className="p-2 font-semibold text-foreground">{p.subject_name}<span className="block text-xs font-normal text-slate-500">out of {p.max_marks}, pass {p.pass_marks}</span></td>
                {cells(p, p.sections.length === 1 ? p.sections[0].teachers || "—" : "")}
              </tr>
              {p.sections.length > 1 && p.sections.map((s) => (
                <tr key={s.section_id}>
                  <td className="p-2 pl-6 text-slate-700">Section {s.section_name}</td>
                  {cells(s, s.teachers || "—")}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}

interface ExamType { id: string; name: string; short_name: string | null; weightage_percent: number | string }
interface Band { id: string; grade_name: string; min_marks: number | string; max_marks: number | string; grade_point: number | string | null; remark: string | null; dirty?: boolean }
const BOARDS = [["cbse", "CBSE"], ["icse", "ICSE"], ["state", "State board"], ["ib", "IB"], ["igcse", "IGCSE"]] as const;
const body = (r: any) => r.data?.data ?? r.data;

function ExamSettings({ onBack }: { onBack: () => void }) {
  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-foreground">
        <ArrowLeft className="w-4 h-4" /> All exams
      </button>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Exam settings</h1>
      <ExamTypes />
      <Grading />
      <CoScholastic />
          <FamilyView />
    </div>
  );
}

function ExamTypes() {
  const [rows, setRows] = useState<(ExamType & { dirty?: boolean })[] | null>(null);
  const [add, setAdd] = useState({ name: "", short_name: "" });
  const [busy, setBusy] = useState(false);
  const load = () => api.get("/exam-types").then((r) => setRows(body(r).items)).catch((e) => toast.error(errMsg(e, "Failed to load exam types")));
  useEffect(() => { load(); }, []);

  const run = async (fn: () => Promise<any>, ok: string) => {
    try { setBusy(true); await fn(); toast.success(ok); load(); }
    catch (e) { toast.error(errMsg(e, "Something went wrong")); }
    finally { setBusy(false); }
  };
  const set = (i: number, patch: Partial<ExamType>) => setRows((r) => r!.map((x, j) => (j === i ? { ...x, ...patch, dirty: true } : x)));

  return (
    <div className={`${card} p-5`}>
      <h2 className="text-lg font-semibold text-foreground">Exam types</h2>
      <p className="text-xs text-slate-500 mb-3">Shown as suggestions when you create an exam. A type used by an exam cannot be deleted.</p>
      <p className="text-xs text-slate-500 mb-3"><b>Final %</b> is how much this type counts in the final result of the year, for all classes. The types a class sits must add up to 100. Two exams of one type share its part. Leave 0 for exams that do not count. Add every type of the year first, also the ones not held yet, or the final result comes too early.</p>
      {!rows ? <Loader2 className="h-6 w-6 animate-spin text-indigo-700" /> : (
        <div className="space-y-2">
          {rows.map((t, i) => (
            <div key={t.id} className="flex flex-wrap items-center gap-2">
              <input aria-label="Exam type name" className={`${input} flex-1 min-w-[160px]`} value={t.name} onChange={(e) => set(i, { name: e.target.value })} />
              <input aria-label="Short name" className={`${input} w-24`} value={t.short_name || ""} placeholder="Short" onChange={(e) => set(i, { short_name: e.target.value })} />
              <label className="flex items-center gap-1 text-xs text-slate-500">Final %
                <input type="number" min={0} max={100} step="0.5" className={`${input} w-20`} value={t.weightage_percent} onChange={(e) => set(i, { weightage_percent: e.target.value })} />
              </label>
              <button type="button" disabled={busy || !t.dirty || t.name.trim().length < 2} title="Save"
                onClick={() => run(() => api.put(`/exam-types/${t.id}`, { name: t.name.trim(), short_name: t.short_name?.trim() || null, weightage_percent: Number(t.weightage_percent) || 0 }), "Exam type saved")}
                className="p-2 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-500/10 disabled:opacity-30"><Save className="w-4 h-4" /></button>
              <button type="button" disabled={busy} title="Delete"
                onClick={() => confirm(`Delete exam type "${t.name}"?`) && run(() => api.delete(`/exam-types/${t.id}`), "Exam type deleted")}
                className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-500/10 disabled:opacity-30"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          {rows.length > 0 && <p className="text-xs text-slate-700">All types together: <b>{rows.reduce((n, t) => n + (Number(t.weightage_percent) || 0), 0)}%</b></p>}
          {!rows.length && <p className="text-sm text-slate-500">No exam types yet. They are also added when you create an exam.</p>}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200">
            <input aria-label="New exam type name" className={`${input} flex-1 min-w-[160px]`} value={add.name} placeholder="e.g. Unit Test 1" onChange={(e) => setAdd({ ...add, name: e.target.value })} />
            <input aria-label="New short name" className={`${input} w-24`} value={add.short_name} placeholder="UT1" onChange={(e) => setAdd({ ...add, short_name: e.target.value })} />
            <button type="button" disabled={busy || add.name.trim().length < 2}
              onClick={() => run(async () => { await api.post("/exam-types", { name: add.name.trim(), short_name: add.short_name.trim() || null }); setAdd({ name: "", short_name: "" }); }, "Exam type added")}
              className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}><Plus className="w-4 h-4" /> Add</button>
          </div>
        </div>
      )}
    </div>
  );
}

function FamilyView() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get("/exam-portal/family-view").then((r) => setOn(body(r).class_marks)).catch((e) => toast.error(errMsg(e, "Failed to load what families see"))); }, []);
  const save = async (v: boolean) => {
    try { setBusy(true); setOn(body(await api.put("/exam-portal/family-view", { class_marks: v })).class_marks); toast.success(v ? "Families now see the class marks" : "Families no longer see the class marks"); }
    catch (e) { toast.error(errMsg(e, "Could not save")); }
    finally { setBusy(false); }
  };
  return (
    <div className={`${card} p-5`}>
      <h2 className="text-lg font-semibold text-foreground">What families see</h2>
      <label className="mt-3 flex items-start gap-3 text-sm text-slate-700">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-indigo-600" checked={!!on} disabled={on === null || busy} onChange={(e) => save(e.target.checked)} />
        <span>Show the class average and the highest marks of each subject in the parent and student app
          <span className="block text-xs text-slate-500">No names are shown. A subject with fewer than 5 marks never shows them.</span></span>
      </label>
    </div>
  );
}

function CoScholastic() {
  const [f, setF] = useState<{ areas: string; grades: string; remarks: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const show = (r: any) => { const d = body(r); setF({ areas: d.areas.join("\n"), grades: d.grades.join(", "), remarks: (d.remarks || []).join("\n") }); };
  useEffect(() => { api.get("/exam-portal/co-scholastic").then(show).catch((e) => toast.error(errMsg(e, "Failed to load co-scholastic areas"))); }, []);
  const save = async () => {
    try { setBusy(true); show(await api.put("/exam-portal/co-scholastic", { areas: f!.areas.split("\n"), grades: f!.grades.split(","), remarks: f!.remarks.split("\n") })); toast.success("Saved"); }
    catch (e) { toast.error(errMsg(e, "Could not save")); }
    finally { setBusy(false); }
  };
  return (
    <div className={`${card} p-5`}>
      <h2 className="text-lg font-semibold text-foreground">Co-scholastic areas and remarks</h2>
      <p className="text-xs text-slate-500 mb-3">The class teacher gives each student a grade in these for every exam, and they print on the report card. At most 8. Leave the list empty if your school does not use them. Grades already given stay on their cards.</p>
      {!f ? <Loader2 className="h-6 w-6 animate-spin text-indigo-700" /> : (
        <div className="space-y-3">
          <label className="block text-xs text-slate-500">Areas, one per line
            <textarea rows={6} className={`${input} block mt-1 w-full max-w-md`} value={f.areas} onChange={(e) => setF({ ...f, areas: e.target.value })} />
          </label>
          <label className="block text-xs text-slate-500">Grades, best first, with a comma between
            <input className={`${input} block mt-1 w-full max-w-md`} value={f.grades} onChange={(e) => setF({ ...f, grades: e.target.value })} />
          </label>
          <label className="block text-xs text-slate-500">Ready remarks for class teachers, one per line. They tap one in the app instead of writing it.
            <textarea rows={8} className={`${input} block mt-1 w-full max-w-md`} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} />
          </label>
          <button type="button" disabled={busy} onClick={save} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save</button>
        </div>
      )}
    </div>
  );
}

function Grading() {
  const [rows, setRows] = useState<Band[] | null>(null);
  const [board, setBoard] = useState("cbse");
  const [pick, setPick] = useState("cbse");
  const [busy, setBusy] = useState(false);
  const load = () => api.get("/grading-scales").then((r) => { const d = body(r); setRows(d.items); setBoard(d.board_type); setPick(d.board_type); })
    .catch((e) => toast.error(errMsg(e, "Failed to load grading scale")));
  useEffect(() => { load(); }, []);

  const applyBoard = async () => {
    if (rows?.length && !confirm("Replace the current grade bands with the default ones for this board? Your edits to the bands will be lost.")) return;
    try { setBusy(true); await api.post("/grading-scales/setup", { board_type: pick }); toast.success("Grade bands set"); load(); }
    catch (e) { toast.error(errMsg(e, "Could not set grade bands")); }
    finally { setBusy(false); }
  };
  const save = async (b: Band) => {
    try {
      setBusy(true);
      await api.put(`/grading-scales/${b.id}`, {
        grade_name: b.grade_name.trim(), min_marks: Number(b.min_marks), max_marks: Number(b.max_marks),
        grade_point: b.grade_point === "" || b.grade_point == null ? null : Number(b.grade_point), remark: b.remark?.trim() || null,
      });
      toast.success(`Grade ${b.grade_name} saved`);
      load();
    } catch (e) { toast.error(errMsg(e, "Could not save grade")); }
    finally { setBusy(false); }
  };
  const set = (i: number, patch: Partial<Band>) => setRows((r) => r!.map((x, j) => (j === i ? { ...x, ...patch, dirty: true } : x)));

  return (
    <div className={`${card} p-5`}>
      <h2 className="text-lg font-semibold text-foreground">Grading scale</h2>
      <p className="text-xs text-slate-500 mb-3">A student gets the highest grade whose “From %” they reach. Changes apply to marks saved from now on; published results keep their grades until you publish again.</p>
      <div className="flex flex-wrap items-end gap-2 mb-4">
        <label className="text-xs text-slate-500">Board
          <select className={`${input} block mt-1`} value={pick} onChange={(e) => setPick(e.target.value)}>
            {BOARDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <button type="button" disabled={busy || (pick === board && !!rows?.length)} onClick={applyBoard} className={`${btn} bg-slate-100 border border-slate-200 text-slate-800 hover:bg-slate-200`}>
          Use {BOARDS.find(([k]) => k === pick)?.[1]} default grades
        </button>
      </div>
      {!rows ? <Loader2 className="h-6 w-6 animate-spin text-indigo-700" /> : !rows.length ? (
        <p className="text-sm text-slate-500">No grading scale yet. CBSE grades are set up automatically on the first exam, or pick a board above.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[560px] whitespace-nowrap">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="p-2">Grade</th><th className="p-2">From %</th><th className="p-2">To %</th><th className="p-2">Grade point</th><th className="p-2">Remark</th><th className="p-2" /></tr>
            </thead>
            <tbody>
              {rows.map((b, i) => (
                <tr key={b.id} className="border-t border-slate-200">
                  <td className="p-2"><input aria-label="Grade" className={`${input} w-16`} value={b.grade_name} onChange={(e) => set(i, { grade_name: e.target.value })} /></td>
                  <td className="p-2"><input aria-label="From %" type="number" min={0} max={100} step="0.01" className={`${input} w-20`} value={b.min_marks} onChange={(e) => set(i, { min_marks: e.target.value })} /></td>
                  <td className="p-2"><input aria-label="To %" type="number" min={0} max={100} step="0.01" className={`${input} w-20`} value={b.max_marks} onChange={(e) => set(i, { max_marks: e.target.value })} /></td>
                  <td className="p-2"><input aria-label="Grade point" type="number" min={0} max={10} step="0.1" className={`${input} w-20`} value={b.grade_point ?? ""} onChange={(e) => set(i, { grade_point: e.target.value })} /></td>
                  <td className="p-2"><input aria-label="Remark" className={`${input} w-40`} value={b.remark || ""} onChange={(e) => set(i, { remark: e.target.value })} /></td>
                  <td className="p-2 text-right">
                    <button type="button" disabled={busy || !b.dirty || !b.grade_name.trim()} onClick={() => save(b)} title="Save"
                      className="p-2 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-500/10 disabled:opacity-30"><Save className="w-4 h-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
