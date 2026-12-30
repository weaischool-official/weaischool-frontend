"use client";

import React, { useEffect, useState } from "react";
import { BookOpenCheck, ChevronDown, ChevronRight, Download, FileUp, Loader2, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { useModal } from "@/components/shared/useModal";

interface Subject {
  subject_id: string; subject_name: string; chapters: number; topics: number; units: number;
  done: Record<string, number>; taught: Record<string, number>;
}
interface ClassRow { class_id: string; class_name: string; sections: { id: string; name: string }[]; subjects: Subject[] }
interface Topic { id: string; title: string }
interface Chapter { id: string; chapter_no: number; title: string; topic_list: Topic[] }
interface ReadChapter { title: string; topics: string[]; exists: boolean; new_topics: number }
interface ImportResult {
  saved: boolean; chapters: number; topics: number; problem_count: number;
  problems: { row: number; text: string; why: string }[];
  subjects: { class_name: string; subject_name: string; chapters: ReadChapter[] }[];
}

const errMsg = (e: any, fb: string) => e?.response?.data?.error?.message || e?.response?.data?.detail || fb;
const pct = (d: number, t: number) => (t ? Math.round((d / t) * 100) : 0);
const barColour = (p: number) => (p >= 75 ? "bg-emerald-500" : p >= 40 ? "bg-amber-500" : "bg-red-500");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function Bar({ done, total }: { done: number; total: number }) {
  const p = pct(done, total);
  return (
    <div className="flex items-center gap-2 min-w-[110px]" title={`${done} of ${total} topics taught`}>
      <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full ${barColour(p)}`} style={{ width: `${p}%` }} />
      </div>
      <span className="text-xs text-slate-600 tabular-nums w-10 text-right">{p}%</span>
    </div>
  );
}

// How the upload was read: each chapter with its topics, and what saving would add.
function ReadTree({ chapters }: { chapters: ReadChapter[] }) {
  return (
    <ol className="space-y-2">
      {chapters.map((c, i) => (
        <li key={i} className="rounded-lg border border-slate-200 p-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-slate-900">{c.title}</span>
            {!c.exists ? <span className="text-[11px] rounded-full px-2 py-0.5 bg-emerald-50 text-emerald-700">New chapter</span>
              : c.new_topics ? <span className="text-[11px] rounded-full px-2 py-0.5 bg-sky-50 text-sky-700">Already there · adds {plural(c.new_topics, "topic")}</span>
              : <span className="text-[11px] rounded-full px-2 py-0.5 bg-slate-100 text-slate-500">Already there · no change</span>}
          </div>
          {c.topics.length > 0 && (
            <ul className="mt-1.5 ml-4 list-disc text-xs text-slate-600 space-y-0.5">
              {c.topics.map((t, j) => <li key={j}>{t}</li>)}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

// One class + subject: paste an outline, see how it was read, save; edit or delete chapters and topics.
function ChapterEditor({ cls, sub, onClose, onChanged }: { cls: ClassRow; sub: Subject; onClose: () => void; onChanged: () => void }) {
  const [items, setItems] = useState<Chapter[] | null>(null);
  const [text, setText] = useState("");
  const [read, setRead] = useState<ReadChapter[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<{ id: string; title: string; topics: string } | null>(null);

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

  const send = async (dry: boolean) => {
    try {
      setBusy(true);
      const r = await api.post("/syllabus/admin/chapters/bulk", { class_id: cls.class_id, subject_id: sub.subject_id, text, dry_run: dry });
      if (dry) { setRead(r.data.data.chapters); return; }
      toast.success("Syllabus saved");
      setText("");
      setRead(null);
      load();
      onChanged();
    } catch (e) {
      toast.error(errMsg(e, "Could not read the chapters"));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!edit || busy) return;
    try {
      setBusy(true);
      await api.patch(`/syllabus/chapters/${edit.id}`, { title: edit.title, topics: edit.topics });
      setEdit(null);
      load();
      onChanged();
    } catch (e) {
      toast.error(errMsg(e, "Could not save chapter"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: Chapter) => {
    if (!confirm(`Delete chapter "${c.title}" and its topics? Teachers' ticks for it go too.`)) return;
    try {
      await api.delete(`/syllabus/chapters/${c.id}`);
      load();
      onChanged();
    } catch (e) {
      toast.error(errMsg(e, "Could not delete chapter"));
    }
  };

  const changes = read ? read.filter((c) => !c.exists || c.new_topics).length : 0;

  const box = useModal(onClose);
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="syllabus-box" className="fixed inset-0 z-50 bg-black/40 flex justify-end" onClick={onClose}>
      <div className="w-full max-w-xl h-full bg-white overflow-y-auto wrap-anywhere p-5 space-y-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="syllabus-box" className="text-lg font-semibold text-slate-900">{cls.class_name} · {sub.subject_name}</h2>
            <p className="text-sm text-slate-500">Same chapters for every section of this class</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-2">
          <label htmlFor="paste" className="text-sm font-medium text-slate-800">Add chapters and topics</label>
          <textarea id="paste" value={text} onChange={(e) => { setText(e.target.value); setRead(null); }} rows={9}
                    placeholder={"Chapter 1: Knowing Our Numbers\n  1.1 Comparing numbers\n  1.2 Large numbers\nChapter 2: Whole Numbers\n  • Predecessor and successor\n  • Number line"}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm font-mono" />
          <p className="text-xs text-slate-500">
            Copy the contents page from the book, Word or PDF and paste it. Numbered lines (Chapter 1, 1., Unit I) become
            chapters; sub-numbered (1.1, a), bulleted or indented lines become its topics. A plain list is all chapters.
          </p>
          {read && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-800">Read as {plural(read.length, "chapter")} — check before saving</p>
              <ReadTree chapters={read} />
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => send(true)} disabled={!text.trim() || busy}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium disabled:opacity-50">
              {busy && !read ? "Reading…" : "Preview"}
            </button>
            <button type="button" onClick={() => send(false)} disabled={!read || !changes || busy}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50">
              {busy && read ? "Saving…" : read && !changes ? "Nothing new" : "Save"}
            </button>
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-slate-800 mb-2">
            {plural(items?.length ?? 0, "chapter")} · {plural(items?.reduce((a, c) => a + c.topic_list.length, 0) ?? 0, "topic")}
          </p>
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
                      <textarea aria-label="Topics, one per line" value={edit.topics} rows={Math.max(3, edit.topics.split("\n").length + 1)}
                                placeholder="Topics, one per line" onChange={(e) => setEdit({ ...edit, topics: e.target.value })}
                                className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                      <p className="text-xs text-slate-500">One topic per line. Topics you keep keep their ticks.</p>
                      <div className="flex gap-2">
                        <button type="button" onClick={save} disabled={busy || !edit.title.trim()} className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs disabled:opacity-50">Save</button>
                        <button type="button" onClick={() => setEdit(null)} className="px-3 py-1 rounded-lg border border-slate-200 text-xs">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <span className="text-slate-400 tabular-nums w-6">{i + 1}.</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-900 font-medium">{c.title}</p>
                        {c.topic_list.length > 0 && (
                          <ul className="mt-1 ml-4 list-disc text-xs text-slate-600 space-y-0.5">
                            {c.topic_list.map((t) => <li key={t.id}>{t.title}</li>)}
                          </ul>
                        )}
                      </div>
                      <button type="button" aria-label={`Edit ${c.title}`} onClick={() => setEdit({ id: c.id, title: c.title, topics: c.topic_list.map((t) => t.title).join("\n") })}
                              className="p-1 text-slate-500 hover:text-indigo-600"><Pencil className="h-4 w-4" /></button>
                      <button type="button" aria-label={`Delete ${c.title}`} onClick={() => remove(c)} className="p-1 text-slate-500 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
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

// Whole-school sheet (Excel / CSV / pasted rows): read and shown first, saved only when every row matches.
function ImportSheet({ classes, onClose, onDone }: { classes: ClassRow[]; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  const template = () => {
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = ["Class,Subject,Chapter,Topic"];
    classes.forEach((c) => c.subjects.forEach((s) => rows.push(`${q(c.class_name)},${q(s.subject_name)},,`)));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.join("\n")], { type: "text/csv" }));
    a.download = "syllabus-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const run = async (dry: boolean) => {
    const form = new FormData();
    if (file) form.append("file", file);
    else form.append("text", text);
    form.append("dry_run", String(dry));
    try {
      setBusy(true);
      const r = await api.post("/syllabus/admin/import", form, { headers: { "Content-Type": "multipart/form-data" } });
      setResult(r.data.data);
      if (r.data.data.saved) {
        toast.success(`Saved ${plural(r.data.data.chapters, "chapter")} with ${plural(r.data.data.topics, "topic")}`);
        onDone();
        onClose();
      }
    } catch (e) {
      toast.error(errMsg(e, "Could not read the sheet"));
    } finally {
      setBusy(false);
    }
  };

  const changes = result ? result.subjects.reduce((a, s) => a + s.chapters.filter((c) => !c.exists || c.new_topics).length, 0) : 0;
  const ok = result && !result.saved && result.problem_count === 0 && changes > 0;

  const box = useModal(onClose);
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="syllabus-box" className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto wrap-anywhere bg-white rounded-2xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <h2 id="syllabus-box" className="text-lg font-semibold text-slate-900">Import the whole school&apos;s syllabus</h2>
            <p className="text-sm text-slate-500">Excel (.xlsx), CSV, or rows copied from Excel</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
          <li><button type="button" onClick={template} className="text-indigo-700 font-medium inline-flex items-center gap-1"><Download className="h-4 w-4" /> Download the template</button> — it lists every class and subject.</li>
          <li>Fill it in Excel: <b>Class, Subject, Chapter, Topic</b>. One row per topic; leave Class, Subject and Chapter blank to repeat the row above. Several topics in one cell (one per line, or with commas) also work.</li>
          <li>Choose the file, or copy the rows from Excel and paste them below. Your own sheet works too if its first row names the columns.</li>
        </ol>
        <div className="flex items-center gap-3 flex-wrap">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 border border-slate-300 rounded-lg px-3 py-2 cursor-pointer hover:bg-slate-50">
            <FileUp className="h-4 w-4" /> Choose Excel or CSV file
            <input type="file" accept=".xlsx,.csv,.txt,.tsv" className="sr-only"
                   onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setText(""); setResult(null); } e.target.value = ""; }} />
          </label>
          {file && <span className="text-sm text-slate-700">{file.name} <button type="button" onClick={() => { setFile(null); setResult(null); }} className="text-red-600 ml-1">Remove</button></span>}
        </div>
        {!file && (
          <textarea aria-label="Sheet rows" value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} rows={8}
                    placeholder={"Class\tSubject\tChapter\tTopic\nClass 6\tMaths\tKnowing Our Numbers\tComparing numbers\n\t\t\tLarge numbers\nClass 6\tMaths\tWhole Numbers\tNumber line"}
                    className="w-full rounded-xl border border-slate-200 p-3 text-xs font-mono" />
        )}
        {result && !result.saved && result.problem_count > 0 && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm space-y-1">
            <p className="font-medium text-red-700">{plural(result.problem_count, "row")} {result.problem_count === 1 ? "needs" : "need"} fixing. Nothing was saved.</p>
            {result.problems.map((p, i) => <p key={i} className="text-red-700 text-xs">Row {p.row}: {p.why} — <span className="font-mono">{p.text}</span></p>)}
            <p className="text-xs text-red-700">Class and subject names must match the ones in the template.</p>
          </div>
        )}
        {result && !result.saved && result.subjects.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-slate-800">Read as {plural(result.chapters, "chapter")} and {plural(result.topics, "topic")}{changes ? "" : " — all already there"}</p>
            {result.subjects.map((s, i) => (
              <details key={i} className="rounded-xl border border-slate-200 p-3" open={result.subjects.length <= 3}>
                <summary className="cursor-pointer text-sm font-semibold text-slate-900">{s.class_name} · {s.subject_name} <span className="font-normal text-slate-500">({plural(s.chapters.length, "chapter")})</span></summary>
                <div className="mt-2"><ReadTree chapters={s.chapters} /></div>
              </details>
            ))}
          </div>
        )}
        {result && !result.saved && !result.subjects.length && !result.problem_count && <p className="text-sm text-slate-500">No chapter rows found.</p>}
        <div className="flex gap-2">
          <button type="button" disabled={(!text.trim() && !file) || busy} onClick={() => run(true)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium disabled:opacity-50">{busy && !ok ? "Reading…" : "Check"}</button>
          <button type="button" disabled={!ok || busy} onClick={() => run(false)}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50">{busy && ok ? "Saving…" : "Save"}</button>
        </div>
        <p className="text-xs text-slate-500">Chapters already there are matched by name: only their missing topics are added. Importing the same sheet again adds nothing.</p>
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
    const units = c.subjects.reduce((a, s) => a + s.units, 0);
    return {
      units,
      set: c.subjects.filter((s) => s.chapters > 0).length,
      sections: c.sections.map((sec) => ({ ...sec, taught: c.subjects.reduce((a, s) => a + (s.taught[sec.id] ?? 0), 0) })),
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
            <p className="text-sm text-slate-500 mt-1">Set chapters and topics once · teachers tick each topic they taught · parents see the progress</p>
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
                    Syllabus set: {t.set}/{c.subjects.length} subjects
                  </span>
                  <span className="flex flex-wrap gap-4 ml-auto">
                    {t.units > 0 && t.sections.map((s) => (
                      <span key={s.id} className="flex items-center gap-2 text-xs text-slate-600">
                        <span className="w-6 text-right">{s.name}</span>
                        <Bar done={s.taught} total={t.units} />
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
                          <th className="px-4 py-2 font-medium">Syllabus</th>
                          {c.sections.map((s) => <th key={s.id} className="px-4 py-2 font-medium">Section {s.name}</th>)}
                          <th className="px-4 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {c.subjects.map((s) => (
                          <tr key={s.subject_id}>
                            <td className="px-4 py-2 font-medium text-slate-800">{s.subject_name}</td>
                            <td className="px-4 py-2 text-slate-600">
                              {s.chapters ? `${plural(s.chapters, "chapter")} · ${plural(s.topics, "topic")}` : <span className="text-amber-700">Not set</span>}
                            </td>
                            {c.sections.map((sec) => (
                              <td key={sec.id} className="px-4 py-2">
                                {s.chapters ? (
                                  <div>
                                    <Bar done={s.taught[sec.id] ?? 0} total={s.units} />
                                    <p className="text-[11px] text-slate-500 mt-0.5">{s.done[sec.id] ?? 0}/{s.chapters} chapters complete</p>
                                  </div>
                                ) : "—"}
                              </td>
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
