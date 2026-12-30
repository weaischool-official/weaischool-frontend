"use client";

import React, { useState, useEffect } from "react";
import { MessageSquareWarning, Pencil, Plus, Send, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

interface Complaint {
  id: string;
  category: string;
  subject: string;
  body: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  admin_reply: string;
  replied_at: string | null;
  created_at: string;
  student_name: string | null;
  class_section: string | null;
  raised_by: string | null;
  by_office: boolean;
}

type Kid = { id: string; name: string; admission_number: string; class_section: string };
const CATEGORIES = ["Transport", "Food/Canteen", "Teacher Behavior", "Facilities", "Fees", "Academic", "Other"];
const EMPTY = { caller: "", phone: "", how: "desk", category: "Other", subject: "", body: "" };
const FIELD = "mt-1 w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";
const LABEL = "block text-xs font-semibold text-slate-600";

const FILTERS = [
  { value: "", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "RESOLVED", label: "Resolved" },
];

const STATUS_CLASS: Record<string, string> = {
  OPEN: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  IN_PROGRESS: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30",
  RESOLVED: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
};

const fmt = (d?: string | null) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

// A complaint somebody told the office: at the desk, on the phone or in a letter
function NoteComplaint({ onSaved, onClose }: { onSaved: () => void; onClose: () => void }) {
  const [f, setF] = useState(EMPTY);
  const [kid, setKid] = useState<Kid | null>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Kid[] | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    setHits(null);
    if (kid || q.trim().length < 2) return;
    let on = true;
    const t = setTimeout(() => {
      api.get("/complaints/students", { params: { q: q.trim() } })
        .then((r) => on && setHits(r.data.data))
        .catch(() => on && toast.error("Could not search students"));
    }, 300);
    return () => { on = false; clearTimeout(t); };
  }, [q, kid]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim() && !kid) return void toast.error("Pick the student from the list, or clear the student box");
    try {
      setSaving(true);
      await api.post("/complaints/", { ...f, student_id: kid?.id ?? null });
      toast.success("Complaint noted");
      onSaved();
    } catch (err: any) {
      const d = err?.response?.data?.detail;
      toast.error(typeof d === "string" ? d : "Could not save the complaint");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-bold text-foreground">Note a complaint</h2>
      <p className="text-xs text-slate-500 mt-1">For a complaint told at the office, on the phone or in a letter. It is not shown in the parent&apos;s app.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className={LABEL}>Who complained
          <input required minLength={2} maxLength={100} value={f.caller} onChange={set("caller")} placeholder="Name" className={FIELD} />
        </label>
        <label className={LABEL}>Phone (optional)
          <input type="tel" maxLength={20} value={f.phone} onChange={set("phone")} className={FIELD} />
        </label>
        <label className={LABEL}>How
          <select value={f.how} onChange={set("how")} className={FIELD}>
            <option value="desk">At the office</option>
            <option value="phone">On the phone</option>
            <option value="letter">Letter or email</option>
          </select>
        </label>
        <div className="relative">
          <label className={LABEL}>Student (optional)
            <input value={kid ? `${kid.name}${kid.class_section ? ` (${kid.class_section})` : ""}` : q} readOnly={!!kid}
              onChange={(e) => setQ(e.target.value)} placeholder="Name or admission no." className={FIELD} />
          </label>
          {kid ? (
            <button type="button" onClick={() => { setKid(null); setQ(""); }} className="mt-1 text-xs font-semibold text-indigo-700">Change student</button>
          ) : hits ? (
            <div className="absolute z-30 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
              {hits.length ? hits.map((k) => (
                <button key={k.id} type="button" onClick={() => setKid(k)} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50">
                  {k.name} <span className="text-xs text-slate-500">{[k.class_section, k.admission_number].filter(Boolean).join(" · ")}</span>
                </button>
              )) : <p className="px-3 py-2 text-sm text-slate-500">No student found</p>}
            </div>
          ) : null}
        </div>
        <label className={LABEL}>About
          <select value={f.category} onChange={set("category")} className={FIELD}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className={LABEL}>Subject
          <input required minLength={2} maxLength={200} value={f.subject} onChange={set("subject")} className={FIELD} />
        </label>
        <label className={`${LABEL} sm:col-span-2 lg:col-span-3`}>Details
          <textarea required minLength={2} maxLength={3500} rows={3} value={f.body} onChange={set("body")} className={FIELD} />
        </label>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save complaint
        </button>
        <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
      </div>
    </form>
  );
}

// Only for a complaint the office noted: correct the text
function CorrectComplaint({ c, onSaved, onClose }: { c: Complaint; onSaved: (x: Partial<Complaint>) => void; onClose: () => void }) {
  const [f, setF] = useState({ category: c.category, subject: c.subject, body: c.body });
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      onSaved((await api.put(`/complaints/${c.id}`, f)).data.data);
      toast.success("Complaint corrected");
    } catch (err: any) {
      const d = err?.response?.data?.detail;
      toast.error(typeof d === "string" ? d : "Could not save the complaint");
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <label className={LABEL}>About
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={FIELD}>
          {CATEGORIES.map((x) => <option key={x}>{x}</option>)}
        </select>
      </label>
      <label className={LABEL}>Subject
        <input required minLength={2} maxLength={200} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} className={FIELD} />
      </label>
      <label className={`${LABEL} sm:col-span-2`}>Details
        <textarea required minLength={2} maxLength={4000} rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} className={FIELD} />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save
        </button>
        <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
      </div>
    </form>
  );
}

export default function ComplaintsPage() {
  const [items, setItems] = useState<Complaint[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState("");
  const [find, setFind] = useState("");
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((c) => {
    const all = [c.subject, c.body, c.student_name, c.class_section, c.raised_by, c.category].join(" ").toLowerCase();
    return words.every((w) => all.includes(w));
  });

  const remove = async (c: Complaint) => {
    if (!confirm(`Delete the complaint "${c.subject}"? It is removed for good, with its note.`)) return;
    try {
      setSaving(c.id);
      await api.delete(`/complaints/${c.id}`);
      setItems((list) => list.filter((x) => x.id !== c.id));
      toast.success("Complaint deleted");
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Could not delete the complaint");
    } finally {
      setSaving(null);
    }
  };

  const [failed, setFailed] = useState(false);
  const load = async () => {
    try {
      setLoading(true);
      const res = await api.get("/complaints/", { params: filter ? { status: filter } : {} });
      setItems(res.data?.data || []);
      setFailed(false);
    } catch {
      setItems([]);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const update = async (c: Complaint, data: { status?: string; admin_reply?: string }) => {
    try {
      setSaving(c.id);
      const res = await api.patch(`/complaints/${c.id}`, data);
      setItems((list) => list.map((x) => (x.id === c.id ? { ...x, ...res.data.data } : x)));
      setDrafts((d) => ({ ...d, [c.id]: "" }));
      toast.success(!data.admin_reply ? "Status updated" : c.by_office ? "Note saved" : "Reply sent to parent");
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Could not update complaint");
    } finally {
      setSaving(null);
    }
  };

  const openCount = items.filter((c) => c.status === "OPEN").length;

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
            <MessageSquareWarning className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Complaints</h1>
            <p className="text-sm text-slate-500 mt-1">
              Raised by parents from the app or noted by the office{!filter && openCount ? ` · ${openCount} open` : ""}
            </p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Note a complaint
          </button>
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium border transition-all ${
                filter === f.value
                  ? "bg-indigo-600 border-indigo-500 text-white"
                  : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {adding && <NoteComplaint onClose={() => setAdding(false)} onSaved={() => { setAdding(false); if (filter) setFilter(""); else load(); }} />}

      {items.length > 0 && (
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search complaints"
          placeholder="Search by name, phone, student or words…" className={`${FIELD} mb-4 max-w-md`} />
      )}

      {loading ? (
        <div className="flex justify-center py-24">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-500/30 border-t-indigo-500" />
        </div>
      ) : failed ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-6 py-12 text-center text-sm text-red-700">
          <p>Could not load the complaints.</p>
          <button type="button" onClick={load} className="mt-3 rounded-xl border border-red-200 bg-white px-4 py-2 font-semibold hover:bg-red-50">Try again</button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-20 text-center">
          <h3 className="text-lg font-semibold text-foreground">No complaints</h3>
          <p className="mt-2 text-sm text-slate-500">Complaints parents send from the app, or that the office notes, will appear here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {!shown.length && <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500">No complaint matches your search.</p>}
          {shown.map((c) => (
            <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase ${STATUS_CLASS[c.status] || ""}`}>
                  {c.status.replace("_", " ")}
                </span>
                <span className="rounded-lg bg-slate-100 border border-slate-200 px-2 py-1 text-[11px] text-slate-700">
                  {c.category}
                </span>
                <span className="text-xs text-slate-500 ml-auto">{fmt(c.created_at)}</span>
              </div>
              {editing === c.id ? (
                <CorrectComplaint c={c} onClose={() => setEditing("")}
                  onSaved={(x) => { setItems((list) => list.map((y) => (y.id === c.id ? { ...y, ...x } : y))); setEditing(""); }} />
              ) : (
                <>
                  <h3 className="text-base font-bold text-foreground wrap-anywhere">{c.subject}</h3>
                  <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap wrap-anywhere">{c.body}</p>
                </>
              )}
              <p className="text-xs text-slate-500 mt-2">
                Student: {c.student_name || "—"}
                {c.class_section ? ` (${c.class_section})` : ""} · {c.by_office ? "Noted by" : "From"}: {c.raised_by || (c.by_office ? "Office" : "Parent")}
              </p>
              {c.by_office && editing !== c.id && (
                <div className="mt-2 flex gap-4 text-xs font-semibold">
                  <button type="button" onClick={() => setEditing(c.id)} className="inline-flex items-center gap-1 text-indigo-700 hover:underline"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                  <button type="button" disabled={saving === c.id} onClick={() => remove(c)} className="inline-flex items-center gap-1 text-rose-700 hover:underline disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                </div>
              )}

              {c.admin_reply ? (
                <div className="mt-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3">
                  <p className="text-[11px] font-semibold text-emerald-700 uppercase">{c.by_office ? "What was done" : "Your reply"} · {fmt(c.replied_at)}</p>
                  <p className="text-sm text-slate-800 mt-1 whitespace-pre-wrap wrap-anywhere">{c.admin_reply}</p>
                </div>
              ) : null}

              <div className="mt-4 flex flex-col md:flex-row gap-2">
                <input
                  value={drafts[c.id] || ""}
                  onChange={(e) => setDrafts((d) => ({ ...d, [c.id]: e.target.value }))}
                  aria-label={c.by_office ? "Office note" : "Reply to the parent"}
                  placeholder={c.by_office ? "What was done or told to them (only the school sees this)…" : c.admin_reply ? "Update your reply…" : "Write a reply to the parent…"}
                  className="flex-1 min-w-0 rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  disabled={!drafts[c.id]?.trim() || saving === c.id}
                  onClick={() => update(c, { admin_reply: drafts[c.id].trim(), status: c.status === "OPEN" ? "IN_PROGRESS" : undefined })}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                >
                  {saving === c.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {c.by_office ? "Save note" : "Reply"}
                </button>
                <select
                  aria-label="Status"
                  value={c.status}
                  disabled={saving === c.id}
                  onChange={(e) => update(c, { status: e.target.value })}
                  className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-foreground focus:outline-none"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="RESOLVED">Resolved</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
