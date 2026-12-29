// AI Assistant: write a draft (lesson plan, paper, homework, summary, notice), old drafts, the school's use, settings.
"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Printer, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { aiError, aiGenerate, useAiInfo, type AiDraft, type AiInfo, type AiToolKey } from "@/lib/ai";
import { textPaper, type School } from "@/lib/printDocs";
import { Figures } from "@/components/shared/Figures";

interface ClassRow { class_id: string; class_name: string; sections: { id: string; name: string }[]; subjects: { subject_id: string; subject_name: string; chapters: number }[] }
interface Chapter { id: string; chapter_no: number; title: string }
interface Use {
  monthly_limit: number; used_month: number; teacher_daily_limit: number;
  tools: { key: AiToolKey; title: string; description: string; on: boolean; used: number }[];
  people: { name: string; made: number; reused: number; last_at: string }[];
}

const TABS = ["Create", "Drafts", "Use this month", "Settings"] as const;
const box = "rounded-xl border border-slate-200 bg-white p-5";
const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50";
const plain = "inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

type Field = { key: string; label: string; start: string } & ({ min: number; max: number } | { choices: [string, string][] });
const DIFFICULTY: Field = { key: "difficulty", label: "Difficulty", start: "mixed", choices: [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"], ["mixed", "Mixed"]] };
const FIELDS: Record<AiToolKey, Field[]> = {
  lesson_plan: [{ key: "periods", label: "Periods", start: "5", min: 1, max: 15 }, { key: "period_minutes", label: "Minutes in a period", start: "40", min: 20, max: 90 }],
  question_paper: [
    { key: "total_marks", label: "Total marks", start: "40", min: 10, max: 100 }, { key: "duration_minutes", label: "Time (minutes)", start: "90", min: 15, max: 180 },
    { key: "mcq", label: "MCQs", start: "10", min: 0, max: 20 }, { key: "short", label: "Short answers", start: "5", min: 0, max: 15 },
    { key: "long", label: "Long answers", start: "3", min: 0, max: 8 }, DIFFICULTY],
  chapter_summary: [{ key: "length", label: "Length", start: "short", choices: [["short", "Short"], ["detailed", "Detailed"]] }],
  homework: [{ key: "questions", label: "Questions", start: "5", min: 1, max: 15 }, DIFFICULTY],
  notice: [{ key: "audience", label: "For", start: "parents", choices: [["parents", "Parents"], ["all", "Everyone"], ["staff", "Staff"], ["students", "Students"]] }],
};

function printText(title: string, text: string) {
  const w = window.open("", "_blank");
  if (!w) return toast.error("Allow pop-ups for this site, then press Print again.");
  api.get("/print/school").then((r) => r.data.data.school as School).catch(() => null).then((school) => {
    w.document.write(textPaper(school, title, text));
    w.document.close();
    setTimeout(() => w.print(), 600); // time for the logo to load
  });
}

function Result({ draft, onAgain, busy }: { draft: AiDraft; onAgain?: () => void; busy?: boolean }) {
  const [text, setText] = useState(draft.output);
  return (
    <section className={box} aria-live="polite">
      <h2 className="text-base font-semibold text-slate-900">{draft.title}</h2>
      <p className="mt-1 text-sm text-slate-600">
        AI can make mistakes. Read and correct it before you use it.
        {draft.from_cache && " Your school had already made this one, so it did not use the limit."}
      </p>
      <textarea aria-label="Draft text" value={text} onChange={(e) => setText(e.target.value)} rows={22} className={`${input} mt-3 leading-relaxed`} />
      <p className="mt-1 text-xs text-slate-500">Your changes here are not saved. Copy or print when you are done.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={primary} onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Copied"), () => toast.error("Could not copy. Select the text and copy it."))}><Copy className="h-4 w-4" /> Copy</button>
        <button type="button" className={plain} onClick={() => printText(draft.title, text)}><Printer className="h-4 w-4" /> Print</button>
        {onAgain && <button type="button" className={plain} disabled={busy} onClick={onAgain}><RefreshCw className="h-4 w-4" /> Write a new version</button>}
      </div>
    </section>
  );
}

function Create({ info, base }: { info: AiInfo; base: string }) {
  const qc = useQueryClient();
  const [toolKey, setToolKey] = useState<AiToolKey>(info.tools[0]?.key);
  const [language, setLanguage] = useState("english");
  const [values, setValues] = useState<Record<string, string>>({});
  const [answerKey, setAnswerKey] = useState(true);
  const [text, setText] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<AiDraft | null>(null);

  const tool = info.tools.find((t) => t.key === toolKey);
  const { data: classes, isError } = useQuery({ queryKey: ["ai-classes"], queryFn: async () => (await api.get("/syllabus/admin/overview")).data.data as ClassRow[] });
  const cls = classes?.find((c) => c.class_id === classId);
  const { data: chapters } = useQuery({
    queryKey: ["ai-chapters", classId, subjectId],
    queryFn: async () => (await api.get("/syllabus/admin/chapters", { params: { class_id: classId, subject_id: subjectId } })).data.data as Chapter[],
    enabled: !!classId && !!subjectId,
  });
  if (!tool) return <p className={`${box} text-sm text-slate-600`}>All AI tools are switched off in Settings.</p>;

  const ready = tool.needs_chapters ? !!cls?.sections.length && picked.length > 0 : text.trim().length >= 5;
  const run = async (fresh = false) => {
    const options: Record<string, unknown> = { language, ...Object.fromEntries(FIELDS[tool.key].map((f) => [f.key, values[f.key] ?? f.start])) };
    if (tool.key === "question_paper") options.answer_key = answerKey;
    setBusy(true);
    try {
      setDraft(await aiGenerate(tool.needs_chapters
        ? { tool: tool.key, section_id: cls!.sections[0].id, subject_id: subjectId, chapter_ids: picked, options, fresh }
        : { tool: tool.key, text, options, fresh }));
    } catch (e) {
      toast.error(aiError(e, "Could not write this. Please try again."));
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ["ai-info"] });
      qc.invalidateQueries({ queryKey: ["ai-drafts"] });
      qc.invalidateQueries({ queryKey: ["ai-school"] });
    }
  };

  return (
    <div className="space-y-5">
      <section className={`${box} space-y-5`}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="What to write">
          {info.tools.map((t) => (
            <button key={t.key} type="button" aria-pressed={t.key === tool.key} disabled={busy} onClick={() => { setToolKey(t.key); setDraft(null); }}
                    className={`rounded-lg border p-3 text-left ${t.key === tool.key ? "border-indigo-600 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}>
              <span className="block text-sm font-semibold text-slate-900">{t.title}</span>
              <span className="mt-0.5 block text-xs text-slate-600">{t.description}</span>
            </button>
          ))}
        </div>

        {tool.needs_chapters ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm text-slate-700">Class
                <select className={input} value={classId} onChange={(e) => { setClassId(e.target.value); setSubjectId(""); setPicked([]); }}>
                  <option value="">Choose a class</option>
                  {classes?.map((c) => <option key={c.class_id} value={c.class_id}>{c.class_name}</option>)}
                </select>
              </label>
              <label className="text-sm text-slate-700">Subject
                <select className={input} value={subjectId} disabled={!cls} onChange={(e) => { setSubjectId(e.target.value); setPicked([]); }}>
                  <option value="">Choose a subject</option>
                  {cls?.subjects.map((s) => <option key={s.subject_id} value={s.subject_id}>{s.subject_name} ({s.chapters} {s.chapters === 1 ? "chapter" : "chapters"})</option>)}
                </select>
              </label>
            </div>
            {isError && <p className="text-sm text-red-700">Could not load classes. Refresh the page.</p>}
            {cls && !cls.sections.length && <p className="text-sm text-amber-800">This class has no section yet. Add one in Classes.</p>}
            {subjectId && chapters && (chapters.length ? (
              <fieldset>
                <legend className="text-sm text-slate-700">Chapters (up to {info.max_chapters})</legend>
                <div className="mt-1 grid gap-1 sm:grid-cols-2">
                  {chapters.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-800 hover:bg-slate-50">
                      <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={picked.includes(c.id)}
                             disabled={!picked.includes(c.id) && picked.length >= info.max_chapters}
                             onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} />
                      {c.chapter_no}. {c.title}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <p className="text-sm text-slate-700">No chapters for this subject yet. <Link href={`${base}/syllabus`} className="font-medium text-indigo-700 underline">Add them in Syllabus</Link>, then come back.</p>
            ))}
          </>
        ) : (
          <label className="block text-sm text-slate-700">What is the notice about?
            <textarea className={input} rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. School closed on Friday for sports day. Children come at 8 am on the ground, white dress." />
            <span className="mt-1 block text-xs text-slate-500">A few points are enough. Do not write names or phone numbers of students: this text goes to the AI company.</span>
          </label>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="text-sm text-slate-700">Language
            <select className={input} value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="english">English</option><option value="hindi">Hindi</option><option value="hinglish">Hinglish</option>
            </select>
          </label>
          {FIELDS[tool.key].map((f) => {
            const value = values[f.key] ?? f.start;
            const set = (v: string) => setValues({ ...values, [f.key]: v });
            return (
              <label key={f.key} className="text-sm text-slate-700">{f.label}
                {"choices" in f
                  ? <select className={input} value={value} onChange={(e) => set(e.target.value)}>{f.choices.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                  : <input type="number" className={input} min={f.min} max={f.max} value={value} onChange={(e) => set(e.target.value)} />}
              </label>
            );
          })}
        </div>
        {tool.key === "question_paper" && (
          <label className="flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={answerKey} onChange={(e) => setAnswerKey(e.target.checked)} /> Add an answer key (prints on its own page)</label>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={primary} disabled={!ready || busy} onClick={() => run()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy ? "Writing…" : "Write it"}
          </button>
          <p className="text-sm text-slate-600" role="status">{busy ? "This can take a minute or two. The draft is saved even if you leave this page." : `${info.month_remaining} drafts left this month for the school`}</p>
        </div>
      </section>
      {draft && <Result key={draft.id} draft={draft} busy={busy} onAgain={() => run(true)} />}
    </div>
  );
}

function Drafts() {
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({ queryKey: ["ai-drafts"], queryFn: async () => (await api.get("/ai/history")).data.data as AiDraft[] });
  const [open, setOpen] = useState<AiDraft | null>(null);
  const show = (id: string) => api.get(`/ai/history/${id}`).then((r) => setOpen(r.data.data)).catch((e) => toast.error(aiError(e, "Could not open the draft.")));
  const remove = async (d: AiDraft) => {
    if (!confirm(`Remove "${d.title}" from your drafts?`)) return;
    try {
      await api.delete(`/ai/history/${d.id}`);
      if (open?.id === d.id) setOpen(null);
      qc.invalidateQueries({ queryKey: ["ai-drafts"] });
    } catch (e) {
      toast.error(aiError(e, "Could not remove the draft."));
    }
  };
  if (isLoading) return <Loader2 className="h-6 w-6 animate-spin text-indigo-600" aria-label="Loading" />;
  if (isError) return <p className="text-sm text-red-700">Could not load drafts. Refresh the page.</p>;
  if (!data?.length) return <p className={`${box} text-sm text-slate-600`}>No drafts yet. What you write with AI is kept here.</p>;
  return (
    <div className="space-y-5">
      <ul className={`${box} divide-y divide-slate-100 !p-0`}>
        {data.map((d) => (
          <li key={d.id} className="flex items-center gap-2 px-4 py-2">
            <button type="button" onClick={() => show(d.id)} className="min-w-0 flex-1 py-1 text-left">
              <span className="block truncate text-sm font-medium text-slate-900">{d.title}</span>
              <span className="text-xs text-slate-500">{when(d.created_at)}</span>
            </button>
            <button type="button" aria-label={`Remove ${d.title}`} onClick={() => remove(d)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      {open && <Result key={open.id} draft={open} />}
    </div>
  );
}

const useSchoolUse = () => useQuery({ queryKey: ["ai-school"], queryFn: async () => (await api.get("/ai/school")).data.data as Use });

function UseTab() {
  const { data, isError } = useSchoolUse();
  if (isError) return <p className="text-sm text-red-700">Could not load this. Refresh the page.</p>;
  if (!data) return <Loader2 className="h-6 w-6 animate-spin text-indigo-600" aria-label="Loading" />;
  const share = data.monthly_limit ? Math.min(100, Math.round((data.used_month / data.monthly_limit) * 100)) : 0;
  return (
    <div className="space-y-5">
      <section className={box}>
        <p className="text-sm text-slate-600">Drafts written this month</p>
        <p className="mt-1 text-2xl font-semibold text-slate-900"><Figures value={data.used_month} /> <span className="text-base font-normal text-slate-500">of {data.monthly_limit}</span></p>
        <div className="mt-3 h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${share >= 90 ? "bg-red-600" : "bg-indigo-600"}`} style={{ width: `${share}%` }} /></div>
        <p className="mt-3 text-sm text-slate-600">{data.tools.filter((t) => t.used).map((t) => `${t.title}: ${t.used}`).join(" · ") || "Nothing written yet."}</p>
      </section>
      {data.people.length > 0 && (
        <div className={`${box} overflow-x-auto !p-0`}>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600"><tr><th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 font-medium">Written</th><th className="px-4 py-2 font-medium">Reused (free)</th><th className="px-4 py-2 font-medium">Last used</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.people.map((p, i) => <tr key={i}><td className="px-4 py-2 text-slate-900">{p.name}</td><td className="px-4 py-2">{p.made}</td><td className="px-4 py-2">{p.reused}</td><td className="whitespace-nowrap px-4 py-2">{when(p.last_at)}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SettingsTab() {
  const qc = useQueryClient();
  const { data, isError } = useSchoolUse();
  // Only what the admin changed; the rest comes from the server
  const [newLimit, setLimit] = useState<string | null>(null);
  const [newOff, setOff] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  if (isError) return <p className="text-sm text-red-700">Could not load settings. Refresh the page.</p>;
  if (!data) return <Loader2 className="h-6 w-6 animate-spin text-indigo-600" aria-label="Loading" />;
  const limit = newLimit ?? String(data.teacher_daily_limit);
  const off = newOff ?? data.tools.filter((t) => !t.on).map((t) => t.key as string);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put("/ai/school", { teacher_daily_limit: Number(limit), tools_off: off });
      qc.invalidateQueries({ queryKey: ["ai-info"] });
      qc.invalidateQueries({ queryKey: ["ai-school"] });
      toast.success("Saved");
    } catch (err) {
      toast.error(aiError(err, "Could not save."));
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} className={`${box} max-w-2xl space-y-5`}>
      <fieldset>
        <legend className="text-sm font-semibold text-slate-900">Tools teachers and you can use</legend>
        {data.tools.map((t) => (
          <label key={t.key} className="mt-2 flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-indigo-600" checked={!off.includes(t.key)} onChange={(e) => setOff(e.target.checked ? off.filter((k) => k !== t.key) : [...off, t.key])} />
            <span><span className="font-medium text-slate-900">{t.title}</span><span className="block text-slate-600">{t.description}</span></span>
          </label>
        ))}
      </fieldset>
      <label className="block text-sm font-semibold text-slate-900">Drafts one teacher can write in a day
        <input type="number" min={1} max={100} required className={`${input} max-w-32 font-normal`} value={limit} onChange={(e) => setLimit(e.target.value)} />
      </label>
      <p className="text-sm text-slate-600">The whole school shares {data.monthly_limit} drafts a month. To raise it, contact support.</p>
      <button type="submit" className={primary} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
    </form>
  );
}

export default function AiPage() {
  const { slug } = useParams<{ slug: string }>();
  const base = `/school/${slug}`;
  const { data: info, isError } = useAiInfo();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Create");
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI Assistant</h1>
        <p className="mt-1 text-sm text-slate-600">Question papers, lesson plans, homework, summaries and notices, ready for you to check.</p>
      </div>
      {isError ? <p className="text-sm text-red-700">Could not load the AI Assistant. Refresh the page.</p>
        : !info ? <Loader2 className="h-6 w-6 animate-spin text-indigo-600" aria-label="Loading" />
        : !info.connected ? (
          <div className={`${box} text-center`}>
            <Sparkles className="mx-auto h-8 w-8 text-indigo-600" aria-hidden="true" />
            <p className="mt-3 font-semibold text-slate-900">AI is not switched on for your school yet</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">Contact support to start it. Until then you can <Link href={`${base}/syllabus`} className="font-medium text-indigo-700 underline">add chapters in Syllabus</Link>: papers and lesson plans are written from them.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-1 border-b border-slate-200" role="tablist">
              {TABS.map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                        className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-600 hover:text-slate-900"}`}>{t}</button>
              ))}
            </div>
            {/* Create stays in the page, so a draft being written is not lost when you look at another tab */}
            <div hidden={tab !== "Create"}><Create info={info} base={base} /></div>
            {tab === "Drafts" && <Drafts />}
            {tab === "Use this month" && <UseTab />}
            {tab === "Settings" && <SettingsTab />}
          </>
        )}
    </div>
  );
}
