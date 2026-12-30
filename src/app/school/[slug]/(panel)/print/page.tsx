"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Award, Ban, BookMarked, FileText, IdCard, Loader2, Printer, Receipt as ReceiptIcon, Search, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { askReason } from "@/components/shared/ReasonDialog";
import api from "@/lib/api";
import { IdCards } from "@/components/school/IdCards";
import { pageOn, useModules } from "@/lib/modules";
import { useAuthStore } from "@/store/authStore";
import {
  buildPages, CERTS, certificateSlip, classOf, feeDueSlip, fitSlips, MODE, nextNumber, niceDate, PLACEHOLDERS, receiptSlip, rupees,
  type CertStudent, type FeeSlip, type Paper, type Receipt, type School, type TcFields,
} from "@/lib/printDocs";
import { printPaper } from "@/lib/printPaper";

interface Setup { school: School; classes: { id: string; name: string }[] }

const SIZES: Record<string, { label: string; w: number; h: number }> = {
  a4: { label: "A4 (210 × 297 mm)", w: 210, h: 297 },
  a4l: { label: "A4 landscape (297 × 210 mm)", w: 297, h: 210 },
  a5: { label: "A5 (148 × 210 mm)", w: 148, h: 210 },
  legal: { label: "Legal (216 × 356 mm)", w: 216, h: 356 },
  custom: { label: "Custom size", w: 0, h: 0 },
};
const err = (e: unknown, fallback: string) => {
  const data = (e as { response?: { data?: { detail?: unknown; error?: { message?: unknown } } } })?.response?.data;
  const d = data?.detail ?? data?.error?.message; // the API error handler sends {error: {message}}
  return typeof d === "string" ? d.replace(/^\d{3}: /, "") : fallback;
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
  const [picked, setTab] = useState<"receipts" | "dues" | "certificates" | "register" | "cards">("receipts");
  const fees = pageOn(useModules().data, "fees"); // receipts and due slips belong to Fees
  const tab = !fees && (picked === "receipts" || picked === "dues") ? "certificates" : picked;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    api.get("/print/school").then((r) => setSetup(r.data.data)).catch((e) => setFailed(err(e, "Could not load school details. Refresh the page.")));
  }, []);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><Printer className="w-6 h-6" />Print &amp; Certificates</h1>
        <p className="text-sm text-slate-500 mt-1">Monthly fee receipts and fee due slips class-wise, TC, character and other certificates, ID cards</p>
      </div>
      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto overflow-y-hidden" role="tablist">
        {([["receipts", "Fee receipts", ReceiptIcon], ["dues", "Fee due slips", FileText], ["certificates", "Certificates", Award], ["register", "Certificate register", BookMarked], ["cards", "ID cards", IdCard]] as const).filter(([key]) => fees || (key !== "receipts" && key !== "dues")).map(([key, label, Icon]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${tab === key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-900"}`}>
            <Icon className="w-4 h-4" />{label}
          </button>
        ))}
      </div>
      {failed ? <p className="text-sm text-red-700">{failed}</p>
        : !setup ? <div className="py-16 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>
        : tab === "receipts" ? <ReceiptsTab setup={setup} /> : tab === "dues" ? <DueSlipsTab setup={setup} /> : tab === "certificates" ? <CertificatesTab setup={setup} /> : tab === "cards" ? <IdCards school={setup.school} classes={setup.classes} /> : <RegisterTab setup={setup} />}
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

// ═════════════════ FEE DUE SLIPS ═════════════════
const monthEnd = () => { const d = new Date(); return todayISO().slice(0, 8) + String(new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()); };

function DueSlipsTab({ setup }: { setup: Setup }) {
  const [upto, setUpto] = useState(monthEnd());
  const [lastDate, setLastDate] = useState("");
  const [note, setNote] = useState("Please pay the fees by the last date. Ignore this slip if already paid.");
  const [classId, setClassId] = useState("");
  const [section, setSection] = useState("");
  const [rows, setRows] = useState<FeeSlip[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    let live = true;
    setRows(null); setSection(""); setPicked(new Set());
    if (!upto) { setRows([]); return; }
    api.get("/print/fee-slips", { params: { upto, class_id: classId || undefined } })
      .then((r) => { if (live) { setRows(r.data.data); setPicked(new Set(r.data.data.map((x: FeeSlip) => x.student_id))); } })
      .catch((e) => { if (live) { setRows([]); toast.error(err(e, "Could not load fee dues")); } });
    return () => { live = false; };
  }, [upto, classId]);

  const shown = useMemo(() => (rows || []).filter((r) => !section || r.section_name === section), [rows, section]);
  const chosen = shown.filter((r) => picked.has(r.student_id));

  return (
    <div className="space-y-6">
      <div className={`${card} p-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4`}>
        <label className={lab}>Dues up to<input type="date" className={input} value={upto} onChange={(e) => setUpto(e.target.value)} /></label>
        <label className={lab}>Class
          <select className={input} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">All classes</option>{setup.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <SectionSelect rows={rows || []} value={section} onChange={setSection} />
        <label className={lab}>Last date to pay<input type="date" className={input} value={lastDate} onChange={(e) => setLastDate(e.target.value)} /></label>
        <label className={`${lab} sm:col-span-2 lg:col-span-4`}>Note on the slip<input className={input} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></label>
      </div>
      <PickList rows={rows && shown} id={(r) => r.student_id} picked={picked} setPicked={setPicked} empty="No unpaid fees up to this date."
        cols={["Student", "Adm. no.", "Class", "Father", "Fees", "Total due"]}
        cells={(r) => [r.student_name, r.admission_number, classOf(r), r.father_name || "—", String(r.items.length), rupees(r.total)]} />
      <PrintPanel slips={chosen.map((r) => feeDueSlip(setup.school, r, { upto, lastDate, note: note.trim() }))} defaultPerPage={4} what="slip" />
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
  const [nextNo, setNextNo] = useState<Record<string, string>>({});
  const [noTyped, setNoTyped] = useState(false);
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
  // Next free number per type from the register (filled in until the user types their own)
  const loadNext = (key: string) => api.get("/print/certificates", { params: { cert_type: "zz" } })
    .then((r) => { setNextNo(r.data.data.next_no); setNo(r.data.data.next_no[key] || ""); setNoTyped(false); }).catch(() => {});
  useEffect(() => { loadNext(CERTS[0].key); }, []);
  // Printing saves every certificate in the register (a used number stops the print)
  const saveIssued = async (again = false): Promise<boolean> => {
    try {
      await api.post("/print/certificates", {
        cert_type: type.key, title, issued_on: issuedOn, again,
        items: chosen.map((s, i) => ({ student_id: s.id, cert_no: nextNumber(no.trim(), i), details: { student: s, title, body: type.key === "tc" ? "" : body, tc } })),
      });
      toast.success(`${chosen.length} certificate${chosen.length > 1 ? "s" : ""} saved in the register`);
      return true;
    } catch (e) {
      const why = err(e, "Could not save in the register");
      if (!again && (e as { response?: { status?: number } }).response?.status === 409)
        return confirm(`${why}\n\nFor a copy, print it again from the Certificate register. Give a new TC anyway?`) && saveIssued(true);
      toast.error(why);
      return false;
    }
  };
  const stillIn = chosen.filter((s) => s.status !== "transferred");
  // After the TC is printed: student leaves class lists, profile shows Transferred (undo from the profile)
  const markLeft = async () => {
    const leftOn = tc.leftOn || issuedOn;
    const owing = stillIn.filter((s) => s.due > 0);
    if (owing.length && !confirm(`Fees are still due:\n${owing.slice(0, 5).map((s) => `${s.name}: ₹${s.due.toLocaleString("en-IN")}`).join("\n")}${owing.length > 5 ? `\nand ${owing.length - 5} more` : ""}\n\nIssue the TC anyway?`)) return;
    const books = stillIn.filter((s) => s.books?.length);
    if (books.length && !confirm(`Library books are not given back:\n${books.slice(0, 5).map((s) => `${s.name}: ${s.books!.join(", ")}`).join("\n")}${books.length > 5 ? `\nand ${books.length - 5} more` : ""}\n\nIssue the TC anyway?`)) return;
    if (!confirm(`Mark ${stillIn.length} student${stillIn.length > 1 ? "s" : ""} as left (TC issued, leaving date ${niceDate(leftOn)})? They leave their class, attendance and exam lists. Fee dues stay. The parent app login is turned off if no brother or sister is still here. You can undo from the student's profile.`)) return;
    try {
      setMarking(true);
      const r = await api.post("/print/tc-issued", {
        left_on: leftOn, issued_on: issuedOn, reason: tc.reason, allow_dues: owing.length > 0,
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
            <select className={input} value={type.key} onChange={(e) => { const t = CERTS.find((c) => c.key === e.target.value)!; setType(t); setTitle(t.title); setBody(t.body); if (!noTyped) setNo(nextNo[t.key] || ""); }}>
              {CERTS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <label className={lab}>Heading<input className={input} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className={lab}>First certificate no.<input className={input} value={no} placeholder="e.g. TC/2026/001" maxLength={40} onChange={(e) => { setNo(e.target.value); setNoTyped(true); }} /></label>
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
          Every detail is filled from the school records (student profile, parents, results, attendance). Leave a box empty to use the record; what you type replaces it for all chosen students. The number goes up by one for each student and is filled in from the register; printing saves each certificate in the Certificate register (reprint or cancel there). A detail missing in the records prints as a line to fill by hand.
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
        defaultPerPage={1} what="certificate" beforePrint={() => saveIssued()} afterPrint={() => loadNext(type.key)} />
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

// ═════════════════ CERTIFICATE REGISTER ═════════════════
interface Issued {
  id: string; cert_type: string; cert_no: string; title: string; student_name: string; admission_number: string; class_name: string;
  issued_on: string; print_count: number; issued_by: string; cancelled: boolean; cancel_reason: string;
  details: { student: CertStudent; title: string; body: string; tc: TcFields };
}

function RegisterTab({ setup }: { setup: Setup }) {
  const isAdmin = ["SUPER_ADMIN", "SCHOOL_ADMIN"].includes(useAuthStore((st) => st.user?.role) || "");
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Issued[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      api.get("/print/certificates", { params: { cert_type: kind, search: search.trim() } })
        .then((r) => { if (live) setRows(r.data.data.items); })
        .catch((e) => { if (live) { setRows([]); toast.error(err(e, "Could not load the register")); } });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [kind, search, reload]);

  const label = (k: string) => CERTS.find((c) => c.key === k)?.label || k;
  const chosen = (rows || []).filter((r) => picked.has(r.id) && !r.cancelled);
  // A reprint is drawn again from the saved details, with the same number and date
  const slips = chosen.map((r) => certificateSlip(setup.school, r.details.student, {
    type: CERTS.find((c) => c.key === r.cert_type) || CERTS[CERTS.length - 1], title: r.details.title || r.title, body: r.details.body || "",
    no: r.cert_no, issuedOn: r.issued_on, tc: r.details.tc,
  }));
  const reprint = async () => {
    try {
      await Promise.all(chosen.map((r) => api.post(`/print/certificates/${r.id}/reprint`)));
      setReload((k) => k + 1);
      return true;
    } catch (e) { toast.error(err(e, "Could not reprint")); return false; }
  };
  const cancel = async (r: Issued) => {
    const reason = await askReason(`Cancel certificate ${r.cert_no || ""} of ${r.student_name}? It stays in the register, marked cancelled, and its number can be used again.`, 3);
    if (!reason) return;
    try { await api.post(`/print/certificates/${r.id}/cancel`, { reason }); toast.success("Certificate cancelled"); setReload((k) => k + 1); }
    catch (e) { toast.error(err(e, "Could not cancel")); }
  };
  const toggle = (id: string) => { const n = new Set(picked); if (n.has(id)) n.delete(id); else n.add(id); setPicked(n); };

  return (
    <div className="space-y-6">
      <div className={`${card} p-4 grid gap-4 sm:grid-cols-3`}>
        <label className={lab}>Certificate
          <select className={input} value={kind} onChange={(e) => { setKind(e.target.value); setPicked(new Set()); }}>
            <option value="">All certificates</option>{CERTS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </label>
        <label className={`${lab} sm:col-span-2`}>Search
          <span className="relative block"><Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input className={`${input} pl-9`} value={search} maxLength={60} placeholder="Student, admission no. or certificate no." onChange={(e) => setSearch(e.target.value)} /></span>
        </label>
      </div>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm min-w-[760px]">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3 w-10"><span className="sr-only">Pick to reprint</span></th>
              <th className="text-left font-medium px-4 py-3">Certificate no.</th><th className="text-left font-medium px-4 py-3">Type</th>
              <th className="text-left font-medium px-4 py-3">Student</th><th className="text-left font-medium px-4 py-3">Class</th>
              <th className="text-left font-medium px-4 py-3">Issued on</th><th className="text-left font-medium px-4 py-3">By</th>
              <th className="text-right font-medium px-4 py-3">Prints</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!rows ? <tr><td colSpan={9} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 inline" /></td></tr>
              : rows.length === 0 ? <tr><td colSpan={9} className="py-10 text-center text-slate-500">{search.trim() || kind ? "No certificate matches." : "No certificates yet. They are saved here when you print them on the Certificates tab."}</td></tr>
              : rows.map((r) => (
                <tr key={r.id} className={r.cancelled ? "opacity-60" : ""}>
                  <td className="px-4 py-3">{r.cancelled ? null : (
                    <input type="checkbox" className="w-4 h-4 accent-indigo-600" aria-label={`Pick ${r.cert_no || r.student_name} to reprint`} checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                  )}</td>
                  <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{r.cert_no || "—"}
                    {r.cancelled ? <span className="block text-xs font-normal text-red-700">Cancelled: {r.cancel_reason}</span> : null}</td>
                  <td className="px-4 py-3 text-slate-700">{label(r.cert_type)}</td>
                  <td className="px-4 py-3 text-slate-900">{r.student_name}<span className="block text-xs text-slate-500">{r.admission_number}</span></td>
                  <td className="px-4 py-3 text-slate-700">{r.class_name || "—"}</td>
                  <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{niceDate(r.issued_on)}</td>
                  <td className="px-4 py-3 text-slate-700">{r.issued_by || "—"}</td>
                  <td className="px-4 py-3 text-right text-slate-900">{r.print_count}</td>
                  <td className="px-4 py-3 text-right">{isAdmin && !r.cancelled ? (
                    <button type="button" className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700" aria-label={`Cancel ${r.cert_no || r.student_name}`} title="Cancel" onClick={() => cancel(r)}><Ban className="w-4 h-4" /></button>
                  ) : null}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <PrintPanel slips={slips} defaultPerPage={1} what="certificate" beforePrint={reprint} />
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

function PrintPanel({ slips, defaultPerPage, what, beforePrint, afterPrint }: {
  slips: string[]; defaultPerPage: 1 | 4; what: string; beforePrint?: () => Promise<boolean>; afterPrint?: () => void;
}) {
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
          onClick={async () => {
            if (beforePrint && !(await beforePrint())) return;
            if (what === "certificate") { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); } // both wait until the print window closes
            else await printPaper(html, { prepare: (doc) => { fitSlips(doc); }, party: what === "receipt" });
            afterPrint?.(); // only now: changing the numbers earlier would redraw the preview mid-print
          }}>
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
