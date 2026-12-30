"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Copy, Loader2, MessageCircle, Pencil, Phone, Plus, Search, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { useModal } from "@/components/shared/useModal";

interface Note { at: string; by: string; text: string }
interface Enquiry {
  id: string; seq: number; source: string; status: string; session: string; class_name: string; child_name: string; date_of_birth: string | null; gender: string;
  parent_name: string; relation: string; phone: string; email: string; address: string; previous_school: string; message: string;
  follow_up_on: string | null; notes: Note[]; student_id: string | null; created_at: string;
}
interface FormSetup { open: boolean; session: string; note: string; classes: string[]; stages: Record<string, string> }
interface Counts { new: number; open: number; due: number; admitted: number }

const input = "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const lab = "block space-y-1.5 text-sm font-medium text-slate-700";
const primary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const secondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const SOURCE: Record<string, string> = { online: "Online form", walk_in: "Walk-in", phone: "Phone call", referral: "Referral", other: "Other" };
const TONE: Record<string, string> = {
  new: "bg-indigo-50 text-indigo-800", contacted: "bg-sky-50 text-sky-800", visit: "bg-amber-50 text-amber-800", admitted: "bg-emerald-50 text-emerald-800", closed: "bg-slate-100 text-slate-700",
};
const day = (d: string | null) => (d ? new Date(d.length === 10 ? `${d}T00:00` : d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
const today = () => new Date().toLocaleDateString("en-CA");
const fail = (e: unknown, text: string) => toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || text);

export default function AdmissionsPage() {
  const { slug } = useParams<{ slug: string }>();
  const isAdmin = useAuthStore((s) => s.user?.role) !== "NON_TEACHING_STAFF";
  const [setup, setSetup] = useState<FormSetup | null>(null);
  const [filter, setFilter] = useState("open");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<{ items: Enquiry[]; total: number; counts: Counts } | null>(null);
  const [open, setOpen] = useState<Enquiry | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => { api.get("/admissions/form").then((r) => setSetup(r.data.data)).catch((e) => fail(e, "Could not load the form settings")); }, []);
  useEffect(() => { const t = setTimeout(() => { setSearch(typed); setPage(1); }, 300); return () => clearTimeout(t); }, [typed]);
  const load = useCallback(() => {
    let live = true;
    api.get("/admissions", { params: { status: filter, search, page } }).then((r) => live && setList(r.data.data))
      .catch((e) => { if (live) { setList({ items: [], total: 0, counts: { new: 0, open: 0, due: 0, admitted: 0 } }); fail(e, "Could not load the enquiries"); } });
    return () => { live = false; };
  }, [filter, search, page]);
  useEffect(() => load(), [load]);

  const c = list?.counts;
  const tabs: [string, string, number | undefined][] = [["open", "Open", c?.open], ["due", "Follow up today", c?.due], ["new", "New", c?.new], ["admitted", "Admitted", c?.admitted], ["closed", "Not coming", undefined], ["all", "All", undefined]];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admissions</h1>
          <p className="text-sm text-slate-600 mt-1">Enquiries from the online form and the office, with follow-ups</p>
        </div>
        <button type="button" className={primary} onClick={() => setAdding(true)}><Plus className="w-4 h-4" />Add enquiry</button>
      </div>

      {setup ? <OnlineForm slug={slug} setup={setup} isAdmin={isAdmin} onSaved={(s) => setSetup({ ...setup, ...s })} /> : null}

      <div className={card}>
        <div className="flex flex-wrap items-center gap-3 p-4 border-b border-slate-200">
          <div className="flex flex-wrap gap-1">
            {tabs.map(([k, label, n]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => { setFilter(k); setPage(1); }}
                className={`h-9 rounded-lg px-3 text-sm font-medium ${filter === k ? "bg-indigo-600 text-white" : "text-slate-700 hover:bg-slate-100"}`}>{label}{n ? ` (${n})` : ""}</button>
            ))}
          </div>
          <label className="relative ml-auto w-full sm:w-64">
            <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" aria-hidden="true" />
            <input className={`${input} pl-9`} aria-label="Search enquiries" placeholder="Name, mobile or class" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        </div>
        {!list ? <div className="py-16 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>
          : !list.items.length ? <p className="py-16 text-center text-sm text-slate-500">No enquiries here.</p> : (
            <ul className="divide-y divide-slate-100">
              {list.items.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => setOpen(e)} className="grid w-full gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-slate-50 sm:grid-cols-[1fr_1fr_10rem] sm:items-center">
                    <span className="min-w-0"><span className="block truncate font-medium text-slate-900">{e.child_name}</span>
                      <span className="block text-sm text-slate-600">No. {e.seq}{e.class_name ? ` · ${e.class_name}` : ""} · {SOURCE[e.source]}</span></span>
                    <span className="min-w-0 text-sm text-slate-600"><span className="block truncate">{e.parent_name}</span>{e.phone}</span>
                    <span className="flex items-center gap-2 sm:flex-col sm:items-end">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[e.status]}`}>{setup?.stages[e.status] || e.status}</span>
                      <span className={`text-xs ${e.follow_up_on && e.follow_up_on <= today() ? "font-medium text-red-700" : "text-slate-500"}`}>{e.follow_up_on ? `Follow up ${day(e.follow_up_on)}` : day(e.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        {list && list.total > 50 ? (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 p-4 text-sm text-slate-600">
            <button type="button" className={secondary} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            Page {page} of {Math.ceil(list.total / 50)}
            <button type="button" className={secondary} disabled={page * 50 >= list.total} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        ) : null}
      </div>

      {adding && setup ? <EnquiryForm classes={setup.classes} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} /> : null}
      {open && setup ? <EnquiryBox key={open.id} slug={slug} enquiry={open} classes={setup.classes} stages={setup.stages} isAdmin={isAdmin} onClose={() => setOpen(null)} onChanged={(e) => { setOpen(e); load(); }} /> : null}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useModal(onClose);
  return (
    <div ref={box} className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3"><h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="w-5 h-5" /></button></div>
        {children}
      </div>
    </div>
  );
}

function OnlineForm({ slug, setup, isAdmin, onSaved }: { slug: string; setup: FormSetup; isAdmin: boolean; onSaved: (s: Partial<FormSetup>) => void }) {
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ open: setup.open, session: setup.session, note: setup.note });
  const [busy, setBusy] = useState(false);
  const link = `${window.location.origin}/school/${slug}/admission`;
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.put("/admissions/form", f);
      onSaved(r.data.data); setEdit(false); toast.success(r.data.message);
    } catch (e) { fail(e, "Could not save"); } finally { setBusy(false); }
  };
  return (
    <div className={`${card} p-4`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <p className="font-medium text-slate-900">Online form <span className={`ml-1 rounded-full px-2.5 py-0.5 text-xs ${setup.open ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{setup.open ? "Open" : "Closed"}</span></p>
          {setup.open ? <a href={link} target="_blank" rel="noopener noreferrer" className="block break-all text-sm text-indigo-700 hover:underline">{link}</a>
            : <p className="text-sm text-slate-600">Parents cannot send the form from home until the school admin opens it.</p>}
        </div>
        {setup.open ? <button type="button" className={secondary} onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Link copied"), () => toast.error("Could not copy the link"))}><Copy className="w-4 h-4" />Copy link</button> : null}
        {isAdmin && !edit ? <button type="button" className={secondary} onClick={() => { setF({ open: setup.open, session: setup.session, note: setup.note }); setEdit(true); }}>Settings</button> : null}
      </div>
      {edit ? (
        <div className="mt-4 grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 sm:col-span-2"><input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={f.open} onChange={(e) => setF({ ...f, open: e.target.checked })} />Parents can send the form online</label>
          <label className={lab}>Session<input className={input} maxLength={20} placeholder="2027-28" value={f.session} onChange={(e) => setF({ ...f, session: e.target.value })} /></label>
          <label className={`${lab} sm:col-span-2`}>Note shown on top of the form<textarea className={`${input} h-20 py-2`} maxLength={500} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
          <div className="flex gap-2 sm:col-span-2"><button type="button" className={primary} disabled={busy} onClick={save}>Save</button><button type="button" className={secondary} onClick={() => setEdit(false)}>Cancel</button></div>
        </div>
      ) : null}
    </div>
  );
}

/** Adds an enquiry, or changes the details of `enquiry` (its stage and follow-up date have their own place in EnquiryBox). */
function EnquiryForm({ classes, enquiry: e, onClose, onSaved }: { classes: string[]; enquiry?: Enquiry; onClose: () => void; onSaved: (e?: Enquiry) => void }) {
  const [start] = useState({ source: "walk_in", child_name: e?.child_name || "", class_name: e?.class_name || "", date_of_birth: e?.date_of_birth || "", gender: e?.gender || "", parent_name: e?.parent_name || "", relation: e?.relation || "father", phone: e?.phone || "", email: e?.email || "", previous_school: e?.previous_school || "", address: e?.address || "", message: e?.message || "", follow_up_on: "" });
  const [f, setF] = useState(start);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    // Only what was changed is sent: a colleague may have changed something else meanwhile
    const changed = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== start[k as keyof typeof f]));
    if (e && !Object.keys(changed).length) return onClose();
    setBusy(true);
    try {
      const r = e ? await api.patch(`/admissions/${e.id}`, { ...changed, note: "Details changed" }) : await api.post("/admissions", f);
      toast.success(r.data.message); onSaved(e && r.data.data);
    } catch (x) { fail(x, "Could not save the enquiry"); setBusy(false); }
  };
  return (
    <Modal title={e ? `Edit enquiry no. ${e.seq}` : "Add enquiry"} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <label className={lab}>Child&apos;s name *<input autoFocus className={input} required minLength={2} maxLength={150} value={f.child_name} onChange={set("child_name")} /></label>
        <label className={lab}>Class wanted<select className={input} value={f.class_name} onChange={set("class_name")}><option value="">Not sure</option>{[...new Set([...classes, start.class_name])].filter(Boolean).map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className={lab}>Parent&apos;s name *<input className={input} required minLength={2} maxLength={150} value={f.parent_name} onChange={set("parent_name")} /></label>
        <label className={lab}>Relation<select className={input} value={f.relation} onChange={set("relation")}><option value="father">Father</option><option value="mother">Mother</option><option value="guardian">Guardian</option></select></label>
        <label className={lab}>Mobile number *<input type="tel" className={input} required maxLength={16} value={f.phone} onChange={set("phone")} /></label>
        {e ? <label className={lab}>Email<input type="email" className={input} maxLength={200} value={f.email} onChange={set("email")} /></label>
          : <label className={lab}>How did it come?<select className={input} value={f.source} onChange={set("source")}>{Object.entries(SOURCE).filter(([k]) => k !== "online").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
        <label className={lab}>Date of birth<input type="date" className={input} value={f.date_of_birth} onChange={set("date_of_birth")} /></label>
        <label className={lab}>Gender<select className={input} value={f.gender} onChange={set("gender")}><option value="">Select</option><option value="male">Boy</option><option value="female">Girl</option><option value="other">Other</option></select></label>
        <label className={lab}>Present school<input className={input} maxLength={200} value={f.previous_school} onChange={set("previous_school")} /></label>
        {e ? null : <label className={lab}>Follow up on<input type="date" className={input} value={f.follow_up_on} onChange={set("follow_up_on")} /></label>}
        <label className={`${lab} sm:col-span-2`}>Address<input className={input} maxLength={300} value={f.address} onChange={set("address")} /></label>
        <label className={`${lab} sm:col-span-2`}>Remarks<input className={input} maxLength={500} value={f.message} onChange={set("message")} /></label>
        <div className="flex gap-2 sm:col-span-2"><button className={primary} disabled={busy}>{e ? "Save changes" : "Save enquiry"}</button><button type="button" className={secondary} onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

function EnquiryBox({ slug, enquiry: e, stages, classes, isAdmin, onClose, onChanged }: { slug: string; enquiry: Enquiry; stages: Record<string, string>; classes: string[]; isAdmin: boolean; onClose: () => void; onChanged: (e: Enquiry | null) => void }) {
  const router = useRouter();
  const [f, setF] = useState({ status: e.status, follow_up_on: e.follow_up_on || "", note: "" });
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [editing, setEditing] = useState(false);
  const facts: [string, string][] = [["Class wanted", e.class_name], ["Session", e.session], ["Date of birth", day(e.date_of_birth)], ["Gender", { male: "Boy", female: "Girl", other: "Other" }[e.gender] || ""],
    [e.relation === "mother" ? "Mother" : e.relation === "guardian" ? "Guardian" : "Father", e.parent_name], ["Email", e.email], ["Present school", e.previous_school], ["Address", e.address], ["Message", e.message], ["Came from", SOURCE[e.source]], ["Received", day(e.created_at)]];
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.patch(`/admissions/${e.id}`, f);
      setF({ status: r.data.data.status, follow_up_on: r.data.data.follow_up_on || "", note: "" });
      toast.success(r.data.message); onChanged(r.data.data);
    } catch (x) { fail(x, "Could not save"); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api.delete(`/admissions/${e.id}`); toast.success("Enquiry deleted"); onChanged(null); } catch (x) { fail(x, "Could not delete"); setBusy(false); }
  };
  const edited = (x?: Enquiry) => {
    setEditing(false);
    if (!x) return;
    // A stage or date a colleague set meanwhile shows here too, unless this one was already changed by hand
    setF((p) => ({ ...p, status: p.status === e.status ? x.status : p.status, follow_up_on: p.follow_up_on === (e.follow_up_on || "") ? x.follow_up_on || "" : p.follow_up_on }));
    onChanged(x);
  };
  if (editing) return <EnquiryForm classes={classes} enquiry={e} onClose={() => setEditing(false)} onSaved={edited} />;
  return (
    <Modal title={`${e.child_name} · No. ${e.seq}`} onClose={onClose}>
      <div className="flex flex-wrap gap-2">
        <a className={secondary} href={`tel:+91${e.phone}`}><Phone className="w-4 h-4" />{e.phone}</a>
        <a className={secondary} target="_blank" rel="noopener noreferrer" href={`https://wa.me/91${e.phone}`}><MessageCircle className="w-4 h-4" />WhatsApp</a>
        {e.status === "admitted" ? (e.student_id ? <button type="button" className={primary} onClick={() => router.push(`/school/${slug}/students/${e.student_id}`)}>Open student</button> : null)
          : isAdmin ? <button type="button" className={primary} onClick={() => router.push(`/school/${slug}/students/new?enquiry=${e.id}`)}><UserPlus className="w-4 h-4" />Admit</button> : null}
        {e.status !== "admitted" ? <button type="button" className={secondary} onClick={() => setEditing(true)}><Pencil className="w-4 h-4" />Edit</button> : null}
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-2"><dt className="shrink-0 text-slate-500">{k}</dt><dd className="min-w-0 break-words font-medium text-slate-900">{v}</dd></div>)}
      </dl>
      {e.status !== "admitted" ? (
        <div className="mt-5 grid gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-2">
          <label className={lab}>Stage<select className={input} value={f.status} onChange={(x) => setF({ ...f, status: x.target.value })}>{Object.entries(stages).filter(([k]) => k !== "admitted").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className={lab}>Next follow-up<input type="date" className={input} disabled={f.status === "closed"} value={f.status === "closed" ? "" : f.follow_up_on} onChange={(x) => setF({ ...f, follow_up_on: x.target.value })} /></label>
          <label className={`${lab} sm:col-span-2`}>Note<input className={input} maxLength={500} placeholder="What did the parent say?" value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} /></label>
          <button type="button" className={`${primary} sm:w-32`} disabled={busy} onClick={save}>Save</button>
        </div>
      ) : null}
      {e.notes.length ? (
        <ul className="mt-5 space-y-2">
          {[...e.notes].reverse().map((n, i) => <li key={i} className="border-l-2 border-slate-200 pl-3 text-sm"><p className="break-words text-slate-900">{n.text}</p><p className="text-xs text-slate-500">{n.by} · {new Date(n.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p></li>)}
        </ul>
      ) : null}
      {isAdmin ? (
        <div className="mt-5 border-t border-slate-200 pt-4">
          {sure ? <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">Delete this enquiry for good?
            <button type="button" disabled={busy} onClick={remove} className="h-9 rounded-lg bg-red-600 px-3 font-medium text-white hover:bg-red-700 disabled:opacity-50">Yes, delete</button><button type="button" className="h-9 px-3 font-medium" onClick={() => setSure(false)}>No</button></div>
            : <button type="button" onClick={() => setSure(true)} className="inline-flex items-center gap-1.5 text-sm font-medium text-red-700 hover:underline"><Trash2 className="w-4 h-4" />Delete enquiry</button>}
        </div>
      ) : null}
    </Modal>
  );
}
