"use client";

import React, { useEffect, useState } from "react";
import { BookOpenCheck, ChevronDown, ChevronRight, Download, FileUp, Loader2, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

interface Subject { subject_id: string; subject_name: string; chapters: number; done: Record<string, number> }
interface ClassRow { class_id: string; class_name: string; sections: { id: string; name: string }[]; subjects: Subject[] }
interface Chapter { id: string; chapter_no: number; title: string; topics: string }
interface ImportResult { saved: boolean; rows: number; subjects: number; problems: { row: number; text: string; why: string }[]; problem_count: number }

const errMsg = (e: any, fb: string) => e?.response?.data?.error?.message || e?.response?.data?.detail || fb;
const pct = (d: number, t: number) => (t ? Math.round((d / t) * 100) : 0);
const barColour = (p: number) => (p >= 75 ? "bg-emerald-500" : p >= 40 ? "bg-amber-500" : "bg-red-500");

function Bar({ done, total }: { done: number; total: number }) {
  const p = pct(done, total);
  return (
    <div className="flex items-center gap-2 min-w-[110px]">
      <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full ${barColour(p)}`} style={{ width: `${p}%` }} />
      </div>
      <span className="text-xs text-slate-600 tabular-nums w-14 text-right">{done}/{total}</span>
    </div>
  );
}

// One class + subject: its chapter list, paste box to add many, edit / delete.
function ChapterEditor({ cls, sub, onClose, onChanged }: { cls: ClassRow; sub: Subject; onClose: () => void; onChanged: () => void }) {
  const [items, setItems] = useState<Chapter[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<Chapter | null>(null);

  const load = async () => {
    try {
      const r = await api.get("/syllabus/admin/chapters", { params: { class_id: cls.class_id, subject_id: sub.subject_id } });
      setItems(r.data.data);
    } catch (e) {
      toast.error(errMsg(e, "Could not load chapters"));
      setItems([]);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [cls.class_id, sub.subject_id]);

  const add = async () => {
    try {
      setBusy(true);
      const r = await api.post("/syllabus/admin/chapters/bulk", { class_id: cls.class_id, subject_id: sub.subject_id, text });
      toast.success(`${r.data.data.added} chapter(s) added`);
      setText("");
      load();
      onChanged();
    } catch (e) {
      toast.error(errMsg(e, "Could not add chapters"));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!edit) return;
    try {
      await api.patch(`/syllabus/chapters/${edit.id}`, { title: edit.title, topics: edit.topics });
      setEdit(null);
      load();
    } catch (e) {
      toast.error(errMsg(e, "Could not save chapter"));
    }
  };

  const remove = async (c: Chapter) => {
    if (!confirm(`Delete chapter "${c.title}"? Its ticks in every section go too.`)) return;
    try {
      await api.delete(`/syllabus/chapters/${c.id}`);
      load();
      onChanged();
    } catch (e) {
      toast.error(errMsg(e, "Could not delete chapter"));
    }
  };

  const lines = text.split("\n").filter((l) => l.trim()).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex justify-end" onClick={onClose}>
      <div className="w-full max-w-xl h-full bg-white overflow-y-auto p-5 space-y-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{cls.class_name} · {sub.subject_name}</h2>
            <p className="text-sm text-slate-500">Same chapters for every section of this class</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-2">
          <label htmlFor="paste" className="text-sm font-medium text-slate-800">Add chapters: one per line</label>
          <textarea id="paste" value={text} onChange={(e) => setText(e.target.value)} rows={8}
                    placeholder={"Knowing Our Numbers\nWhole Numbers\nPlaying with Numbers | factors, multiples, prime numbers"}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm font-mono" />
          <p className="text-xs text-slate-500">Copy the contents page of the book and paste it here. Topics are optional: write them after a | sign.</p>
          <button type="button" onClick={add} disabled={!lines || busy}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50">
            {busy ? "Adding…" : `Add ${lines || ""} chapter${lines === 1 ? "" : "s"}`}
          </button>
        </div>

        <div>
          <p className="text-sm font-medium text-slate-800 mb-2">Chapters ({items?.length ?? 0})</p>
          {!items ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : items.length === 0 ? (
            <p className="text-sm text-slate-500">No chapters yet.</p>
          ) : (
            <ol className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {items.map((c, i) => (
                <li key={c.id} className="p-3 text-sm">
                  {edit?.id === c.id ? (
                    <div className="space-y-2">
                      <input aria-label="Chapter name" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                             className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                      <input aria-label="Topics" value={edit.topics} placeholder="Topics (optional)" onChange={(e) => setEdit({ ...edit, topics: e.target.value })}
                             className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                      <div className="flex gap-2">
                        <button type="button" onClick={save} className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs">Save</button>
                        <button type="button" onClick={() => setEdit(null)} className="px-3 py-1 rounded-lg border border-slate-200 text-xs">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <span className="text-slate-400 tabular-nums w-6">{i + 1}.</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-900">{c.title}</p>
                        {c.topics && <p className="text-xs text-slate-500">{c.topics}</p>}
                      </div>
                      <button type="button" aria-label="Edit chapter" onClick={() => setEdit(c)} className="p-1 text-slate-500 hover:text-indigo-600"><Pencil className="h-4 w-4" /></button>
                      <button type="button" aria-label="Delete chapter" onClick={() => remove(c)} className="p-1 text-slate-500 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

// Whole-school sheet: Class, Subject, Chapter, Topics. Checked first, saved only when every row matches.
function ImportSheet({ classes, onClose, onDone }: { classes: ClassRow[]; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  const template = () => {
    const rows = ["Class,Subject,Chapter,Topics"];
    classes.forEach((c) => c.subjects.forEach((s) => rows.push(`"${c.class_name}","${s.subject_name}",,`)));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
    a.download = "syllabus-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const run = async (dry: boolean) => {
    try {
      setBusy(true);
      const r = await api.post("/syllabus/admin/import", { text, dry_run: dry });
      setResult(r.data.data);
      if (r.data.data.saved) {
        toast.success(`${r.data.data.rows} chapters saved for ${r.data.data.subjects} subjects`);
        onDone();
        onClose();
      }
    } catch (e) {
      toast.error(errMsg(e, "Could not read the sheet"));
    } finally {
      setBusy(false);
    }
  };

  const ok = result && !result.saved && result.problem_count === 0 && result.rows > 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Import the whole school&apos;s syllabus</h2>
            <p className="text-sm text-slate-500">One row per chapter: Class, Subject, Chapter, Topics (optional)</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
          <li><button type="button" onClick={template} className="text-indigo-700 font-medium inline-flex items-center gap-1"><Download className="h-4 w-4" /> Download the template</button> — it already lists every class and subject.</li>
          <li>Open it in Excel and fill one chapter per row (copy a row for each chapter).</li>
          <li>Select all the rows in Excel, copy, and paste them below. Or choose the saved CSV file.</li>
        </ol>
        <textarea aria-label="Sheet rows" value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} rows={10}
                  placeholder={"Class 6\tMaths\tKnowing Our Numbers\nClass 6\tMaths\tWhole Numbers"}
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs font-mono" />
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <FileUp className="h-4 w-4" /> Choose CSV file
          <input type="file" accept=".csv,text/csv" className="hidden"
                 onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setResult(null); } e.target.value = ""; }} />
        </label>
        {result && !result.saved && (
          result.problem_count > 0 ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm space-y-1">
              <p className="font-medium text-red-700">{result.problem_count} row(s) need fixing. Nothing was saved.</p>
              {result.problems.map((p) => <p key={p.row} className="text-red-700 text-xs">Row {p.row}: {p.why} — <span className="font-mono">{p.text}</span></p>)}
              <p className="text-xs text-red-700">Class and subject names must match the ones in the template.</p>
            </div>
          ) : result.rows > 0 ? (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">All good: {result.rows} chapters for {result.subjects} subjects. Press Save.</p>
          ) : <p className="text-sm text-slate-500">No chapter rows found.</p>
        )}
        <div className="flex gap-2">
          <button type="button" disabled={!text.trim() || busy} onClick={() => run(true)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium disabled:opacity-50">{busy && !ok ? "Checking…" : "Check"}</button>
          <button type="button" disabled={!ok || busy} onClick={() => run(false)}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50">{busy && ok ? "Saving…" : "Save"}</button>
        </div>
        <p className="text-xs text-slate-500">Chapters are added after the ones already there. Import the same sheet twice and you get them twice.</p>
      </div>
    </div>
  );
}

export default function SyllabusPage() {
  const [classes, setClasses] = useState<ClassRow[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ cls: ClassRow; sub: Subject } | null>(null);
  const [importing, setImporting] = useState(false);

  const load = async () => {
    try {
      const r = await api.get("/syllabus/admin/overview");
      setClasses(r.data.data);
    } catch (e) {
      toast.error(errMsg(e, "Could not load the syllabus"));
      setClasses([]);
    }
  };
  useEffect(() => { load(); }, []);

  const classTotals = (c: ClassRow) => {
    const total = c.subjects.reduce((a, s) => a + s.chapters, 0);
    return {
      total,
      set: c.subjects.filter((s) => s.chapters > 0).length,
      sections: c.sections.map((sec) => ({ ...sec, done: c.subjects.reduce((a, s) => a + (s.done[sec.id] ?? 0), 0) })),
    };
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
            <BookOpenCheck className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Syllabus</h1>
            <p className="text-sm text-slate-500 mt-1">Set the chapters once · teachers tick what they taught · parents see the progress</p>
          </div>
        </div>
        <button type="button" onClick={() => setImporting(true)} disabled={!classes?.length}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50">
          <FileUp className="h-4 w-4" /> Import from Excel
        </button>
      </div>

      {!classes ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
      ) : classes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No class has subjects yet. Add subjects to the classes first (Classes page).
        </div>
      ) : (
        <div className="space-y-3">
          {classes.map((c) => {
            const t = classTotals(c);
            const isOpen = open === c.class_id;
            return (
              <div key={c.class_id} className="rounded-2xl border border-slate-200 bg-white">
                <button type="button" onClick={() => setOpen(isOpen ? null : c.class_id)} aria-expanded={isOpen}
                        className="w-full flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-left">
                  {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                  <span className="font-semibold text-slate-900 w-28">{c.class_name}</span>
                  <span className={`text-xs rounded-full px-2 py-0.5 ${t.set === c.subjects.length ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    Chapters set: {t.set}/{c.subjects.length} subjects
                  </span>
                  <span className="flex flex-wrap gap-4 ml-auto">
                    {t.total > 0 && t.sections.map((s) => (
                      <span key={s.id} className="flex items-center gap-2 text-xs text-slate-600">
                        <span className="w-6 text-right">{s.name}</span>
                        <Bar done={s.done} total={t.total} />
                      </span>
                    ))}
                  </span>
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs text-slate-500">
                          <th className="px-4 py-2 font-medium">Subject</th>
                          <th className="px-4 py-2 font-medium">Chapters</th>
                          {c.sections.map((s) => <th key={s.id} className="px-4 py-2 font-medium">Section {s.name}</th>)}
                          <th className="px-4 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {c.subjects.map((s) => (
                          <tr key={s.subject_id}>
                            <td className="px-4 py-2 font-medium text-slate-800">{s.subject_name}</td>
                            <td className="px-4 py-2">{s.chapters || <span className="text-amber-700">Not set</span>}</td>
                            {c.sections.map((sec) => (
                              <td key={sec.id} className="px-4 py-2">{s.chapters ? <Bar done={s.done[sec.id] ?? 0} total={s.chapters} /> : "—"}</td>
                            ))}
                            <td className="px-4 py-2 text-right">
                              <button type="button" onClick={() => setEditing({ cls: c, sub: s })}
                                      className="px-3 py-1 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50">
                                {s.chapters ? "Chapters" : "Add chapters"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editing && <ChapterEditor cls={editing.cls} sub={editing.sub} onClose={() => setEditing(null)} onChanged={load} />}
      {importing && classes && <ImportSheet classes={classes} onClose={() => setImporting(false)} onDone={load} />}
    </div>
  );
}
