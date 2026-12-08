"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Award, Loader2, Printer, Receipt as ReceiptIcon, Search, UserMinus } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import {
  buildPages, CERTS, certificateSlip, classOf, fitSlips, MODE, nextNumber, niceDate, PLACEHOLDERS, receiptSlip, rupees,
  type CertStudent, type Paper, type Receipt, type School, type TcFields,
} from "@/lib/printDocs";

interface Setup { school: School; classes: { id: string; name: string }[] }

const SIZES: Record<string, { label: string; w: number; h: number }> = {
  a4: { label: "A4 (210 × 297 mm)", w: 210, h: 297 },
  a4l: { label: "A4 landscape (297 × 210 mm)", w: 297, h: 210 },
  a5: { label: "A5 (148 × 210 mm)", w: 148, h: 210 },
  legal: { label: "Legal (216 × 356 mm)", w: 216, h: 356 },
  custom: { label: "Custom size", w: 0, h: 0 },
};
const err = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
};
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const input = "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const lab = "text-sm text-slate-700 font-medium space-y-1.5 block";

export default function PrintPage() {
  const [tab, setTab] = useState<"receipts" | "certificates">("receipts");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    api.get("/print/school").then((r) => setSetup(r.data.data)).catch((e) => setFailed(err(e, "Could not load school details. Refresh the page.")));
  }, []);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><Printer className="w-6 h-6" />Print &amp; Certificates</h1>
        <p className="text-sm text-slate-500 mt-1">Monthly fee receipts class-wise, TC, character and other certificates</p>
      </div>
      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {([["receipts", "Fee receipts", ReceiptIcon], ["certificates", "Certificates", Award]] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${tab === key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-900"}`}>
            <Icon className="w-4 h-4" />{label}
          </button>
        ))}
      </div>
      {failed ? <p className="text-sm text-red-700">{failed}</p>
        : !setup ? <div className="py-16 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>
        : tab === "receipts" ? <ReceiptsTab setup={setup} /> : <CertificatesTab setup={setup} />}
    </div>
  );
}

// ═════════════════ FEE RECEIPTS ═════════════════
function ReceiptsTab({ setup }: { setup: Setup }) {
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [classId, setClassId] = useState("");
  const [section, setSection] = useState("");
  const [rows, setRows] = useState<Receipt[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    let live = true;
    setRows(null); setSection(""); setPicked(new Set());
    if (!month) { setRows([]); return; }
    api.get("/print/receipts", { params: { month, class_id: classId || undefined } })
      .then((r) => { if (live) { setRows(r.data.data); setPicked(new Set(r.data.data.map((x: Receipt) => x.receipt_no))); } })
      .catch((e) => { if (live) { setRows([]); toast.error(err(e, "Could not load receipts")); } });
    return () => { live = false; };
  }, [month, classId]);

  const shown = useMemo(() => (rows || []).filter((r) => !section || r.section_name === section), [rows, section]);
  const chosen = shown.filter((r) => picked.has(r.receipt_no));

  return (
    <div className="space-y-6">
      <div className={`${card} p-4 grid gap-4 sm:grid-cols-3`}>
        <label className={lab}>Month (payment date)<input type="month" className={input} value={month} onChange={(e) => setMonth(e.target.value)} /></label>
        <label className={lab}>Class
          <select className={input} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">All classes</option>{setup.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <SectionSelect rows={rows || []} value={section} onChange={setSection} />
      </div>
      <PickList rows={rows && shown} id={(r) => r.receipt_no} picked={picked} setPicked={setPicked} empty="No fee receipts in this month."
        cols={["Receipt", "Student", "Class", "Date", "Mode", "Amount"]}
        cells={(r) => [r.receipt_no, r.student_name, classOf(r), niceDate(r.paid_on), MODE[r.mode] || r.mode, rupees(r.total)]} />
      <PrintPanel slips={chosen.map((r) => receiptSlip(setup.school, r))} defaultPerPage={4} what="receipt" />
    </div>
  );
}

// ═════════════════ CERTIFICATES ═════════════════
const EMPTY_TC: TcFields = { result: "", promoted: "", workingDays: "", presentDays: "", conduct: "Good", leftOn: "", reason: "", remarks: "" };

function CertificatesTab({ setup }: { setup: Setup }) {
  const [type, setType] = useState(CERTS[0]);
  const [title, setTitle] = useState(CERTS[0].title);
  const [body, setBody] = useState(CERTS[0].body);
  const [no, setNo] = useState("");
  const [issuedOn, setIssuedOn] = useState(todayISO());
  const [tc, setTc] = useState<TcFields>(EMPTY_TC);
  const [classId, setClassId] = useState("");
  const [section, setSection] = useState("");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<CertStudent[] | null>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [reload, setReload] = useState(0);
  const [marking, setMarking] = useState(false);
  const isAdmin = ["SUPER_ADMIN", "SCHOOL_ADMIN"].includes(useAuthStore((st) => st.user?.role) || "");

  useEffect(() => {
    let live = true;
    const q = search.trim();
    setSection(""); setPicked(new Set());
    if (!classId && q.length < 2) { setRows([]); return; }
    setRows(null);
    const t = setTimeout(() => {
      api.get("/print/students", { params: { class_id: classId || undefined, search: q } })
        .then((r) => { if (live) setRows(r.data.data); })
        .catch((e) => { if (live) { setRows([]); toast.error(err(e, "Could not load students")); } });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [classId, search, reload]);

  const shown = useMemo(() => (rows || []).filter((r) => !section || r.section_name === section), [rows, section]);
  const chosen = shown.filter((r) => picked.has(r.id));
  const withDues = chosen.filter((s) => s.due > 0);
  const stillIn = chosen.filter((s) => s.status !== "transferred");
  // After the TC is printed: student leaves class lists, profile shows Transferred (undo from the profile)
  const markLeft = async () => {
    const leftOn = tc.leftOn || issuedOn;
    if (!confirm(`Mark ${stillIn.length} student${stillIn.length > 1 ? "s" : ""} as left (TC issued, leaving date ${niceDate(leftOn)})? They leave their class, attendance and exam lists. Fee dues stay. You can undo from the student's profile.`)) return;
    try {
      setMarking(true);
      const r = await api.post("/print/tc-issued", {
        left_on: leftOn, issued_on: issuedOn, reason: tc.reason,
        students: stillIn.map((s) => ({ student_id: s.id, tc_no: nextNumber(no.trim(), chosen.indexOf(s)) })),
      });
      toast.success(`${r.data.data.marked} marked as left (Transferred)`);
      setReload((k) => k + 1);
    } catch (e) { toast.error(err(e, "Could not mark students as left")); }
    finally { setMarking(false); }
  };
  const tcInput = (key: keyof TcFields, label: string, placeholder = "", kind = "text") => (
    <label className={lab}>{label}<input type={kind} className={input} value={tc[key]} placeholder={placeholder} maxLength={150} onChange={(e) => setTc({ ...tc, [key]: e.target.value })} /></label>
  );

  return (
    <div className="space-y-6">
      <div className={`${card} p-4 space-y-4`}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className={lab}>Certificate
            <select className={input} value={type.key} onChange={(e) => { const t = CERTS.find((c) => c.key === e.target.value)!; setType(t); setTitle(t.title); setBody(t.body); }}>
              {CERTS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <label className={lab}>Heading<input className={input} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className={lab}>First certificate no.<input className={input} value={no} placeholder="e.g. TC/2026/001" maxLength={40} onChange={(e) => setNo(e.target.value)} /></label>
          <label className={lab}>Date of issue<input type="date" className={input} value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} /></label>
        </div>
        {type.key === "tc" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {tcInput("leftOn", "Date of leaving", "", "date")}
            {tcInput("reason", "Reason for leaving", "e.g. Parent's request")}
            {tcInput("result", "Last exam and result", "From results")}
            {tcInput("promoted", "Qualified for promotion", "From results")}
            {tcInput("workingDays", "Total working days", "From attendance")}
            {tcInput("presentDays", "Days present", "From attendance")}
            {tcInput("conduct", "General conduct")}
            {tcInput("remarks", "Other remarks")}
          </div>
        ) : (
          <label className={lab}>Text (you can change it)
            <textarea className={`${input} h-40 py-2 font-normal`} value={body} maxLength={3000} onChange={(e) => setBody(e.target.value)} />
            <span className="block text-xs font-normal text-slate-500">Filled for each student: {PLACEHOLDERS.map((p) => `{${p}}`).join(" ")}</span>
          </label>
        )}
        <p className="text-xs text-slate-500">
          Every detail is filled from the school records (student profile, parents, results, attendance). Leave a box empty to use the record; what you type replaces it for all chosen students. The number goes up by one for each student. A detail missing in the records prints as a line to fill by hand.
        </p>
      </div>
      <div className={`${card} p-4 grid gap-4 sm:grid-cols-3`}>
        <label className={lab}>Class
          <select className={input} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">All classes (type a name)</option>{setup.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <SectionSelect rows={rows || []} value={section} onChange={setSection} />
        <label className={lab}>Search
          <span className="relative block"><Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input className={`${input} pl-9`} value={search} maxLength={60} placeholder="Name or admission no." onChange={(e) => setSearch(e.target.value)} /></span>
        </label>
      </div>
      <PickList rows={rows && shown} id={(s) => s.id} picked={picked} setPicked={setPicked}
        empty={classId || search.trim().length > 1 ? "No students found." : "Pick a class or search a student."}
        cols={["Student", "Adm. no.", "Class", "Father", "Status", "Fee due"]}
        cells={(s) => [s.name, s.admission_number, classOf(s), s.father_name || "—", s.status.charAt(0).toUpperCase() + s.status.slice(1), s.due > 0 ? rupees(s.due) : "—"]} />
      {type.key === "tc" && withDues.length > 0 && (
        <p className="rounded-lg bg-amber-50 ring-1 ring-amber-200 text-amber-800 text-sm px-4 py-3">
          Fee is pending for {withDues.map((s) => `${s.name} (${rupees(s.due)})`).join(", ")}. The TC will say so.
        </p>
      )}
      <PrintPanel slips={chosen.map((s, i) => certificateSlip(setup.school, s, { type, title, body, no: nextNumber(no.trim(), i), issuedOn, tc }))}
        defaultPerPage={1} what="certificate" />
      {type.key === "tc" && isAdmin && stillIn.length > 0 && (
        <div className={`${card} p-4 flex flex-wrap items-center gap-3`}>
          <p className="text-sm text-slate-700 flex-1 min-w-[220px]">TC printed? Mark {stillIn.length === 1 ? stillIn[0].name : `these ${stillIn.length} students`} as left: status becomes Transferred and the name leaves class, attendance and exam lists.</p>
          <button type="button" className={btnPrimary} disabled={marking} onClick={markLeft}>
            {marking ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserMinus className="w-4 h-4" />} Mark as left (TC issued)
          </button>
        </div>
      )}
    </div>
  );
}

// ═════════════════ SHARED ═════════════════
function SectionSelect({ rows, value, onChange }: { rows: { section_name: string }[]; value: string; onChange: (v: string) => void }) {
  const names = [...new Set(rows.map((r) => r.section_name).filter(Boolean))].sort();
  return (
    <label className={lab}>Section
      <select className={input} value={value} disabled={!names.length} onChange={(e) => onChange(e.target.value)}>
        <option value="">All sections</option>{names.map((n) => <option key={n}>{n}</option>)}
      </select>
    </label>
  );
}

function PickList<T>({ rows, id, picked, setPicked, cols, cells, empty }: {
  rows: T[] | null; id: (r: T) => string; picked: Set<string>; setPicked: (s: Set<string>) => void; cols: string[]; cells: (r: T) => string[]; empty: string;
}) {
  if (!rows) return <div className={`${card} py-12 grid place-items-center`}><Loader2 className="w-5 h-5 animate-spin text-indigo-600" /></div>;
  if (!rows.length) return <div className={`${card} py-12 text-center text-sm text-slate-500`}>{empty}</div>;
  const all = rows.every((r) => picked.has(id(r)));
  const flip = (k: string) => { const n = new Set(picked); if (!n.delete(k)) n.add(k); setPicked(n); };
  return (
    <div className={`${card} max-h-96 overflow-auto`}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500">
          <tr>
            <th className="px-4 py-2.5 w-10"><input type="checkbox" aria-label="Select all" checked={all} onChange={() => setPicked(new Set(all ? [] : rows.map(id)))} /></th>
            {cols.map((c) => <th key={c} className="px-3 py-2.5 font-semibold whitespace-nowrap">{c}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => {
            const k = id(r), c = cells(r);
            return (
              <tr key={k} className="hover:bg-slate-50 cursor-pointer" onClick={() => flip(k)}>
                <td className="px-4 py-2.5"><input type="checkbox" aria-label={`Select ${c[0]} ${c[1]}`} checked={picked.has(k)} onClick={(e) => e.stopPropagation()} onChange={() => flip(k)} /></td>
                {c.map((x, i) => <td key={i} className="px-3 py-2.5 text-slate-700 whitespace-nowrap">{x}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PrintPanel({ slips, defaultPerPage, what }: { slips: string[]; defaultPerPage: 1 | 4; what: string }) {
  const [size, setSize] = useState("a4");
  const [custom, setCustom] = useState({ w: "105", h: "148" });
  const [perPage, setPerPage] = useState<Paper["perPage"]>(defaultPerPage);
  const [bad, setBad] = useState(0);
  const [ready, setReady] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);

  const w = size === "custom" ? Number(custom.w) : SIZES[size].w;
  const h = size === "custom" ? Number(custom.h) : SIZES[size].h;
  const sizeOk = w >= 50 && w <= 500 && h >= 50 && h <= 500;
  const html = slips.length && sizeOk ? buildPages(slips, { w, h, perPage }) : "";

  const onLoad = () => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    setBad(fitSlips(doc));
    setReady(html);
  };

  return (
    <div className={`${card} p-4 space-y-4`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className={`${lab} w-60`}>Paper size
          <select className={input} value={size} onChange={(e) => { setSize(e.target.value); if (e.target.value === "custom") setPerPage(1); }}>
            {Object.entries(SIZES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </label>
        {size === "custom" && (["w", "h"] as const).map((k) => (
          <label key={k} className={`${lab} w-28`}>{k === "w" ? "Width (mm)" : "Height (mm)"}
            <input type="number" min={50} max={500} className={input} value={custom[k]} onChange={(e) => setCustom({ ...custom, [k]: e.target.value })} /></label>
        ))}
        <label className={`${lab} w-48`}>On one page
          <select className={input} value={perPage} onChange={(e) => setPerPage(Number(e.target.value) as Paper["perPage"])}>
            <option value={1}>1 (full page)</option><option value={2}>2 (half page each)</option><option value={4}>4 (1/4 page each)</option>
          </select>
        </label>
        <button type="button" className={btnPrimary} disabled={!html || ready !== html}
          onClick={() => { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); }}>
          <Printer className="w-4 h-4" />Print {slips.length || ""} {what}{slips.length === 1 ? "" : "s"}
        </button>
        {html ? <p className="text-sm text-slate-500 pb-2.5">{Math.ceil(slips.length / perPage)} page(s)</p> : null}
      </div>
      {!sizeOk && <p className="text-sm text-red-700">Width and height must be 50 to 500 mm.</p>}
      {html && bad > 0 ? <p className="text-sm text-red-700">{bad} {what}(s) do not fit and would be cut. Pick a bigger paper or fewer on one page.</p> : null}
      {html ? <iframe ref={frame} title="Print preview" srcDoc={html} onLoad={onLoad} className="w-full h-[75vh] rounded-lg border border-slate-200 bg-slate-200" />
        : sizeOk && <p className="text-sm text-slate-500">Select at least one {what} to see the preview.</p>}
      <p className="text-xs text-slate-500">In the print window choose the same paper size and keep Scale at 100%.</p>
    </div>
  );
}
