"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  IndianRupee, Search, Loader2, Receipt, Printer, Ban, BellRing, Plus, Trash2, Wallet, CalendarClock,
  AlertTriangle, Users, Percent, X,
} from "lucide-react";
import { byClassOrder } from "@/lib/classOrder";
import { toast } from "sonner";
import api from "@/lib/api";
import { StatCard } from "@/components/shared/StatCard";

// ─── Types (shapes from backend /fees, routers/fee_desk.py) ───
interface Head { id: string; name: string; frequency: string; is_mandatory: boolean }
interface Structure { id: string; fee_head_id: string; class_id: string | null; class_name: string; amount: number; due_day: number | null; late_fee: number }
interface ClassItem { id: string; name: string }
interface Setup { year: { id: string; name: string }; heads: Head[]; structures: Structure[]; classes: ClassItem[]; modes: string[] }
interface StudentRow { id: string; name: string; admission_number: string; class_name: string; section_name: string; phone: string; due: number; overdue: number; old_due: number; status: string }
interface FeeRecord { id: string; fee_name: string; label: string; due_date: string | null; amount: number; late_fee: number; discount: number; net: number; paid: number; balance: number; status: string; overdue: boolean; discount_reason: string; waiver_reason: string; from_bill: boolean; year: string; old: boolean }
interface ReceiptRow { receipt_no: string; paid_on: string | null; amount: number; mode: string; cancelled: boolean; reference: string; student_name: string; class_name: string; section_name: string; collected_by: string }
interface ReceiptFull { receipt_no: string; paid_on: string | null; mode: string; reference: string; cancelled: boolean; collected_by: string; notes: string; total: number; items: { fee_name: string; label: string; amount: number }[]; student: { name: string; admission_number: string; class_name: string; section_name: string; parent_name: string; phone: string }; school: { name: string; address: string; phone: string; logo_url: string } }
// Students who left keep their dues; show why they have no class now
const LEFT: Record<string, string> = { GRADUATED: "Passed out", TRANSFERRED: "Left (TC)", DROPPED: "Dropped out", INACTIVE: "Inactive", SUSPENDED: "Suspended" };
const where = (s: { class_name: string; section_name: string; status?: string }) =>
  LEFT[s.status || ""] || `${s.class_name}${s.section_name ? `-${s.section_name}` : ""}`;
interface Summary { today: number; this_month: number; outstanding: number; overdue: number; overdue_students: number }

const FREQ: Record<string, string> = { one_time: "One time", monthly: "Monthly", quarterly: "Quarterly", half_yearly: "Half-yearly", annual: "Yearly" };
const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", cheque: "Cheque", bank_transfer: "Bank transfer", dd: "Demand draft" };
const STATUS: Record<string, string> = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  partial: "bg-amber-50 text-amber-700 ring-amber-200",
  pending: "bg-slate-100 text-slate-700 ring-slate-200",
  overdue: "bg-red-50 text-red-700 ring-red-200",
  waived: "bg-slate-100 text-slate-500 ring-slate-200",
  cancelled: "bg-slate-100 text-slate-500 ring-slate-200",
};

const rupees = (n: number) => "₹" + (n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const niceDate = (d?: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const err = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
};
const input = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";

type Tab = "collect" | "dues" | "daybook" | "setup";

export default function FeesPage() {
  const [tab, setTab] = useState<Tab>("collect");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [receipt, setReceipt] = useState<ReceiptFull | null>(null);
  const [feesVersion, setFeesVersion] = useState(0); // bumped when a receipt is cancelled: the open student reloads

  const loadSetup = useCallback(async () => {
    try {
      const d: Setup = (await api.get("/fees/setup")).data.data;
      // Play Group … UKG, then "Class 2" before "Class 10"
      d.classes.sort(byClassOrder);
      setSetup(d);
    } catch (e) {
      toast.error(err(e, "Could not load fee settings"));
    }
  }, []);
  const loadSummary = useCallback(async () => {
    try {
      setSummary((await api.get("/fees/summary")).data.data);
    } catch {
      /* summary is optional */
    }
  }, []);
  useEffect(() => { loadSetup(); loadSummary(); }, [loadSetup, loadSummary]);

  const openReceipt = async (no: string) => {
    try {
      setReceipt((await api.get(`/fees/receipts/${encodeURIComponent(no)}`)).data.data);
    } catch (e) {
      toast.error(err(e, "Could not open receipt"));
    }
  };

  const TABS: { key: Tab; label: string }[] = [
    { key: "collect", label: "Collect fee" },
    { key: "dues", label: "Pending dues" },
    { key: "daybook", label: "Day book" },
    { key: "setup", label: "Fee setup" },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
            <IndianRupee className="w-6 h-6" />
            Fees
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Collect fees, print receipts and track dues{setup ? ` · ${setup.year.name}` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Collected today" value={rupees(summary?.today ?? 0)} icon={Wallet} />
        <StatCard title="This month" value={rupees(summary?.this_month ?? 0)} icon={CalendarClock} />
        <StatCard title="Still to collect" value={rupees(summary?.outstanding ?? 0)} icon={IndianRupee} />
        <StatCard title="Overdue" value={rupees(summary?.overdue ?? 0)} subtitle={`${summary?.overdue_students ?? 0} students`} icon={AlertTriangle} />
      </div>

      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${tab === t.key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-900"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "collect" && <CollectTab setup={setup} version={feesVersion} onReceipt={setReceipt} onOpenReceipt={openReceipt} onChanged={loadSummary} />}
      {tab === "dues" && <DuesTab setup={setup} onPick={() => setTab("collect")} />}
      {tab === "daybook" && <DayBookTab onOpenReceipt={openReceipt} />}
      {tab === "setup" && <SetupTab setup={setup} reload={() => { loadSetup(); loadSummary(); }} />}

      {receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} onChanged={() => { loadSummary(); setFeesVersion((v) => v + 1); }} />}
    </div>
  );
}

// ═════════════════ COLLECT ═════════════════
function CollectTab({ setup, version, onReceipt, onOpenReceipt, onChanged }: {
  setup: Setup | null; version: number; onReceipt: (r: ReceiptFull) => void; onOpenReceipt: (no: string) => void; onChanged: () => void;
}) {
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState<StudentRow | null>(null);
  // Opened from a student's profile ("Pay now"): /fees?student=<id>&q=<admission no>
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const id = p.get("student");
    if (!id) return;
    setQ(p.get("q") || "");
    setSel({ id } as StudentRow);
  }, []);

  const search = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/fees/students", { params: { search: q, class_id: classId || undefined } });
      setRows(res.data.data);
    } catch (e) {
      toast.error(err(e, "Could not load students"));
    } finally {
      setLoading(false);
    }
  }, [q, classId]);
  // version changes when a receipt is cancelled: the list reloads with the new balances
  useEffect(() => { const t = setTimeout(search, 300); return () => clearTimeout(t); }, [search, version]);

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className={`${card} p-4 h-fit`}>
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input className={`${input} w-full pl-9`} placeholder="Student name or admission no" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search student" />
          </div>
          <select className={`${input} w-full`} value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class">
            <option value="">All classes</option>
            {setup?.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="mt-3 max-h-[520px] overflow-y-auto -mx-2">
          {loading ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-indigo-600" /></div> : null}
          {!loading && rows.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No students found.</p> : null}
          {rows.map((s) => (
            <button key={s.id} type="button" onClick={() => setSel(s)}
              className={`w-full text-left px-3 py-2.5 rounded-lg flex items-center gap-3 transition-colors ${sel?.id === s.id ? "bg-indigo-50" : "hover:bg-slate-50"}`}>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{s.name}</p>
                <p className="text-xs text-slate-500 truncate">{where(s)} · {s.admission_number || "No adm. no"}</p>
              </div>
              {s.due > 0 ? (
                <span className="text-right">
                  <span className={`block text-sm font-semibold ${s.overdue > 0 ? "text-red-700" : "text-slate-900"}`}>{rupees(s.due)}</span>
                  {s.old_due > 0 ? <span className="block text-[11px] text-amber-700">{rupees(s.old_due)} old session</span> : null}
                </span>
              ) : (
                <span className="text-xs text-emerald-700 font-medium">Clear</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {sel ? (
        <StudentFees key={`${sel.id}-${version}`} studentId={sel.id} modes={setup?.modes || Object.keys(MODE)} onReceipt={onReceipt}
          onOpenReceipt={onOpenReceipt} onChanged={() => { onChanged(); search(); }} />
      ) : (
        <div className={`${card} p-10 text-center`}>
          <Users className="w-10 h-10 text-slate-300 mx-auto" aria-hidden="true" />
          <p className="mt-3 font-medium text-slate-900">Pick a student</p>
          <p className="text-sm text-slate-500 mt-1">Search on the left to see their dues and take a payment.</p>
        </div>
      )}
    </div>
  );
}

function StudentFees({ studentId, modes, onReceipt, onOpenReceipt, onChanged }: {
  studentId: string; modes: string[]; onReceipt: (r: ReceiptFull) => void; onOpenReceipt: (no: string) => void; onChanged: () => void;
}) {
  const [data, setData] = useState<{ student: ReceiptFull["student"] & { id: string; status?: string }; records: FeeRecord[]; receipts: ReceiptRow[]; total_due: number; old_due: number } | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("cash");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = (await api.get(`/fees/student/${studentId}`)).data.data;
      setData(d);
      setPicked([]);
      setAmount(d.total_due > 0 ? String(d.total_due) : "");
    } catch (e) {
      toast.error(err(e, "Could not load fees"));
    }
  }, [studentId]);
  useEffect(() => { load(); }, [load]);

  const openRecords = useMemo(() => (data?.records || []).filter((r) => r.balance > 0 && !["waived", "cancelled"].includes(r.status)), [data]);
  const pickedTotal = openRecords.filter((r) => picked.includes(r.id)).reduce((s, r) => s + r.balance, 0);

  const toggle = (id: string) => {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    setPicked(next);
    const tot = openRecords.filter((r) => next.includes(r.id)).reduce((s, r) => s + r.balance, 0);
    setAmount(String(next.length ? tot : data?.total_due || ""));
  };

  const collect = async () => {
    const amt = Number(amount);
    if (!amt || amt <= 0) return toast.error("Enter the amount received");
    if (mode !== "cash" && !reference.trim()) return toast.error("Enter the transaction / cheque number");
    setBusy(true);
    try {
      const res = await api.post("/fees/collect", { student_id: studentId, amount: amt, mode, reference, paid_on: paidOn, notes, record_ids: picked });
      toast.success(res.data.message || "Payment saved");
      onReceipt(res.data.data);
      setReference("");
      setNotes("");
      await load();
      onChanged();
    } catch (e) {
      toast.error(err(e, "Could not save payment"));
    } finally {
      setBusy(false);
    }
  };

  const adjust = async (r: FeeRecord, kind: "discount" | "waive" | "remove") => {
    try {
      if (kind === "remove") {
        if (!confirm(`Remove "${r.fee_name}${r.label ? " · " + r.label : ""}" from this student? Only unpaid dues can be removed.`)) return;
        await api.delete(`/fees/records/${r.id}`);
      } else {
        const reason = prompt(kind === "waive" ? "Why is the rest of this fee waived?" : "Why is the discount given?");
        if (!reason?.trim()) return;
        if (kind === "waive") {
          await api.patch(`/fees/records/${r.id}`, { waive: true, reason });
        } else {
          const d = prompt(`Discount amount for ${r.fee_name} (fee ₹${r.amount + r.late_fee}, paid ₹${r.paid})`, String(r.discount || ""));
          if (d === null) return;
          await api.patch(`/fees/records/${r.id}`, { discount: Number(d), reason });
        }
      }
      toast.success("Updated");
      await load();
      onChanged();
    } catch (e) {
      toast.error(err(e, "Could not update"));
    }
  };

  if (!data) return <div className={`${card} p-10 flex justify-center`}><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>;
  const s = data.student;

  return (
    <div className="space-y-6 min-w-0">
      <div className={`${card} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{s.name}</h2>
            <p className="text-sm text-slate-500">
              {where(s)} · Adm. no {s.admission_number || "—"}
              {s.parent_name ? ` · ${s.parent_name}` : ""}{s.phone ? ` · ${s.phone}` : ""}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">To pay</p>
            <p className={`text-2xl font-semibold ${data.total_due > 0 ? "text-slate-900" : "text-emerald-700"}`}>{rupees(data.total_due)}</p>
            {data.old_due > 0 ? <p className="text-xs text-amber-700">incl. {rupees(data.old_due)} from old session</p> : null}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-3 py-2.5 w-8"><span className="sr-only">Pick</span></th>
                <th className="text-left font-medium px-3 py-2.5">Fee</th>
                <th className="text-left font-medium px-3 py-2.5">Due date</th>
                <th className="text-right font-medium px-3 py-2.5">Amount</th>
                <th className="text-right font-medium px-3 py-2.5">Paid</th>
                <th className="text-right font-medium px-3 py-2.5">Balance</th>
                <th className="text-left font-medium px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.records.length === 0 ? (
                <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-500">No dues yet. Create them in Fee setup → Create dues.</td></tr>
              ) : data.records.map((r) => {
                const open = openRecords.includes(r);
                const st = r.overdue ? "overdue" : r.status;
                return (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5">
                      {open ? <input type="checkbox" checked={picked.includes(r.id)} onChange={() => toggle(r.id)} aria-label={`Pay ${r.fee_name} ${r.label}`} className="w-4 h-4 accent-indigo-600" /> : null}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-slate-900">{r.fee_name}{r.old ? <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">{r.year || "Old"} session</span> : null}</p>
                      {r.label ? <p className="text-xs text-slate-500">{r.label}</p> : null}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{niceDate(r.due_date)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-700">
                      {rupees(r.net)}
                      {r.late_fee ? <p className="text-xs text-red-700">incl. {rupees(r.late_fee)} late fee</p> : null}
                      {r.discount ? <p className="text-xs text-emerald-700" title={r.discount_reason}>−{rupees(r.discount)} off</p> : null}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700">{rupees(r.paid)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{rupees(r.balance)}</td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 capitalize ${STATUS[st] || STATUS.pending}`}>{st}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {open ? (
                        <div className="inline-flex gap-1">
                          <button type="button" onClick={() => adjust(r, "discount")} className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Give discount" aria-label="Give discount"><Percent className="w-4 h-4" /></button>
                          <button type="button" onClick={() => adjust(r, "waive")} className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Waive the rest" aria-label="Waive"><Ban className="w-4 h-4" /></button>
                          {r.paid === 0 && !r.from_bill ? <button type="button" onClick={() => adjust(r, "remove")} className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600" title="Remove due" aria-label="Remove due"><Trash2 className="w-4 h-4" /></button> : null}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {openRecords.length ? (
        <div className={`${card} p-5`}>
          <h3 className="font-semibold text-slate-900">Take payment</h3>
          <p className="text-sm text-slate-500 mt-0.5">
            {picked.length ? `For ${picked.length} selected due${picked.length > 1 ? "s" : ""} (${rupees(pickedTotal)}).` : "Fills the oldest dues first. Tick dues above to pay only those."}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm text-slate-700 font-medium space-y-1.5">Amount received
              <input className={`${input} w-full`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
            </label>
            <label className="text-sm text-slate-700 font-medium space-y-1.5">Mode
              <select className={`${input} w-full`} value={mode} onChange={(e) => setMode(e.target.value)}>
                {modes.map((m) => <option key={m} value={m}>{MODE[m] || m}</option>)}
              </select>
            </label>
            <label className="text-sm text-slate-700 font-medium space-y-1.5">{mode === "cheque" ? "Cheque no" : "Transaction / ref no"}{mode === "cash" ? " (optional)" : ""}
              <input className={`${input} w-full`} value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
            </label>
            <label className="text-sm text-slate-700 font-medium space-y-1.5">Date
              <input type="date" className={`${input} w-full`} value={paidOn} max={todayISO()} onChange={(e) => setPaidOn(e.target.value)} />
            </label>
          </div>
          <input className={`${input} w-full mt-3`} placeholder="Note (optional)" value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} aria-label="Note" />
          <div className="mt-4 flex justify-end">
            <button type="button" className={btnPrimary} disabled={busy} onClick={collect}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
              Save and print receipt
            </button>
          </div>
        </div>
      ) : null}

      {data.receipts.length ? (
        <div className={`${card} overflow-hidden`}>
          <h3 className="font-semibold text-slate-900 px-5 pt-4 pb-2">Receipts</h3>
          <ul className="divide-y divide-slate-100">
            {data.receipts.map((r) => (
              <li key={r.receipt_no}>
                <button type="button" onClick={() => onOpenReceipt(r.receipt_no)} className="w-full flex items-center gap-3 px-5 py-3 hover:bg-slate-50 text-left">
                  <Receipt className={`w-4 h-4 ${r.cancelled ? "text-slate-300" : "text-indigo-600"}`} aria-hidden="true" />
                  <span className={`flex-1 text-sm font-medium ${r.cancelled ? "line-through text-slate-400" : "text-slate-900"}`}>{r.receipt_no}</span>
                  <span className="text-xs text-slate-500">{niceDate(r.paid_on)} · {MODE[r.mode] || r.mode}{r.cancelled ? " · cancelled" : ""}</span>
                  <span className={`text-sm font-semibold w-24 text-right ${r.cancelled ? "line-through text-slate-400" : "text-slate-900"}`}>{rupees(r.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

// ═════════════════ DUES ═════════════════
function DuesTab({ setup }: { setup: Setup | null; onPick: () => void }) {
  const [classId, setClassId] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(true);
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/fees/students", { params: { only_due: true, class_id: classId || undefined } });
      setRows(res.data.data);
      setPicked([]);
    } catch (e) {
      toast.error(err(e, "Could not load dues"));
    } finally {
      setLoading(false);
    }
  }, [classId]);
  useEffect(() => { load(); }, [load]);

  const shown = rows.filter((r) => !overdueOnly || r.overdue > 0);
  const total = shown.reduce((s, r) => s + (overdueOnly ? r.overdue : r.due), 0);
  const allPicked = shown.length > 0 && shown.every((r) => picked.includes(r.id));

  const remind = async () => {
    if (!picked.length) return;
    setBusy(true);
    try {
      const res = await api.post("/fees/remind", { student_ids: picked });
      toast.success(res.data.message || "Reminders sent");
      setPicked([]);
    } catch (e) {
      toast.error(err(e, "Could not send reminders"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${card} overflow-hidden`}>
      <div className="flex flex-wrap items-center gap-3 p-4 border-b border-slate-200">
        <select className={input} value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class">
          <option value="">All classes</option>
          {setup?.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
          Only overdue
        </label>
        <span className="text-sm text-slate-500">{shown.length} students · {rupees(total)}</span>
        <button type="button" className={`${btnSecondary} sm:ml-auto`} disabled={!picked.length || busy} onClick={remind}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <BellRing className="w-4 h-4" />}
          Remind parents{picked.length ? ` (${picked.length})` : ""}
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3 w-8">
                <input type="checkbox" className="w-4 h-4 accent-indigo-600" aria-label="Select all" checked={allPicked}
                  onChange={() => setPicked(allPicked ? [] : shown.map((r) => r.id))} />
              </th>
              <th className="text-left font-medium px-4 py-3">Student</th>
              <th className="text-left font-medium px-4 py-3">Class</th>
              <th className="text-left font-medium px-4 py-3">Phone</th>
              <th className="text-right font-medium px-4 py-3">Overdue</th>
              <th className="text-right font-medium px-4 py-3">Total due</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 inline" /></td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={6} className="py-10 text-center text-slate-500">No pending dues here.</td></tr>
            ) : shown.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <input type="checkbox" className="w-4 h-4 accent-indigo-600" aria-label={`Select ${r.name}`} checked={picked.includes(r.id)}
                    onChange={() => setPicked(picked.includes(r.id) ? picked.filter((x) => x !== r.id) : [...picked, r.id])} />
                </td>
                <td className="px-4 py-3"><p className="font-medium text-slate-900">{r.name}</p><p className="text-xs text-slate-500">{r.admission_number}</p></td>
                <td className="px-4 py-3 text-slate-600">{where(r)}</td>
                <td className="px-4 py-3 text-slate-600">{r.phone || "—"}</td>
                <td className={`px-4 py-3 text-right ${r.overdue > 0 ? "text-red-700 font-semibold" : "text-slate-400"}`}>{rupees(r.overdue)}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-900">{rupees(r.due)}{r.old_due > 0 ? <p className="text-[11px] font-normal text-amber-700">{rupees(r.old_due)} old session</p> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ═════════════════ DAY BOOK ═════════════════
function DayBookTab({ onOpenReceipt }: { onOpenReceipt: (no: string) => void }) {
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  const [data, setData] = useState<{ receipts: ReceiptRow[]; total: number; by_mode: Record<string, number> } | null>(null);

  const load = useCallback(async () => {
    try {
      setData((await api.get("/fees/payments", { params: { from, to } })).data.data);
    } catch (e) {
      toast.error(err(e, "Could not load payments"));
    }
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
        <label className="text-sm text-slate-700 font-medium space-y-1.5">From<input type="date" className={`${input} w-full`} value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-sm text-slate-700 font-medium space-y-1.5">To<input type="date" className={`${input} w-full`} value={to} min={from} max={todayISO()} onChange={(e) => setTo(e.target.value)} /></label>
        <div className="sm:ml-auto text-right">
          <p className="text-xs text-slate-500">Total collected</p>
          <p className="text-2xl font-semibold text-slate-900">{rupees(data?.total ?? 0)}</p>
          <p className="text-xs text-slate-500">{Object.entries(data?.by_mode || {}).map(([m, v]) => `${MODE[m] || m} ${rupees(v)}`).join(" · ") || "No payments"}</p>
        </div>
      </div>
      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left font-medium px-4 py-3">Receipt</th>
                <th className="text-left font-medium px-4 py-3">Date</th>
                <th className="text-left font-medium px-4 py-3">Student</th>
                <th className="text-left font-medium px-4 py-3">Mode</th>
                <th className="text-left font-medium px-4 py-3">Collected by</th>
                <th className="text-right font-medium px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!data ? (
                <tr><td colSpan={6} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 inline" /></td></tr>
              ) : data.receipts.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-500">No receipts in these dates.</td></tr>
              ) : data.receipts.map((r) => (
                <tr key={r.receipt_no} className="hover:bg-slate-50 cursor-pointer" onClick={() => onOpenReceipt(r.receipt_no)}>
                  <td className={`px-4 py-3 font-medium ${r.cancelled ? "line-through text-slate-400" : "text-indigo-700"}`}>{r.receipt_no}</td>
                  <td className="px-4 py-3 text-slate-600">{niceDate(r.paid_on)}</td>
                  <td className="px-4 py-3 text-slate-900">{r.student_name} <span className="text-slate-500">· {r.class_name}{r.section_name ? `-${r.section_name}` : ""}</span></td>
                  <td className="px-4 py-3 text-slate-600">{MODE[r.mode] || r.mode}{r.reference ? ` · ${r.reference}` : ""}</td>
                  <td className="px-4 py-3 text-slate-600">{r.collected_by || "—"}</td>
                  <td className={`px-4 py-3 text-right font-semibold ${r.cancelled ? "line-through text-slate-400" : "text-slate-900"}`}>{rupees(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ═════════════════ SETUP ═════════════════
function SetupTab({ setup, reload }: { setup: Setup | null; reload: () => void }) {
  const [headName, setHeadName] = useState("");
  const [headFreq, setHeadFreq] = useState("monthly");
  const [amtHead, setAmtHead] = useState("");
  const [amtClasses, setAmtClasses] = useState<string[]>([]);
  const [amount, setAmount] = useState("");
  const [dueDay, setDueDay] = useState("10");
  const [lateFee, setLateFee] = useState("");
  const [genDate, setGenDate] = useState(todayISO());
  const [genLabel, setGenLabel] = useState("");
  const [genClasses, setGenClasses] = useState<string[]>([]);
  const [genHeads, setGenHeads] = useState<string[]>([]);
  const [busy, setBusy] = useState("");

  if (!setup) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>;

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    try {
      const msg = await fn();
      toast.success(msg || "Saved");
      reload();
    } catch (e) {
      toast.error(err(e, "Could not save"));
    } finally {
      setBusy("");
    }
  };

  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const chip = (on: boolean) => `px-3 py-1.5 rounded-full text-sm border transition-colors ${on ? "bg-indigo-600 border-indigo-600 text-white" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"}`;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* 1. Fee types */}
      <section className={`${card} p-5`}>
        <h3 className="font-semibold text-slate-900">1. Fee types</h3>
        <p className="text-sm text-slate-500 mt-0.5">For example Tuition fee, Exam fee, Transport fee.</p>
        <form className="mt-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run("head", async () => { await api.post("/fees/heads", { name: headName, frequency: headFreq }); setHeadName(""); return "Fee type added"; }); }}>
          <input className={`${input} flex-1 min-w-[160px]`} placeholder="Fee name" value={headName} maxLength={200} onChange={(e) => setHeadName(e.target.value)} aria-label="Fee name" required />
          <select className={input} value={headFreq} onChange={(e) => setHeadFreq(e.target.value)} aria-label="How often">
            {Object.entries(FREQ).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button type="submit" className={btnPrimary} disabled={busy === "head"}><Plus className="w-4 h-4" />Add</button>
        </form>
        <ul className="mt-4 divide-y divide-slate-100">
          {setup.heads.length === 0 ? <li className="py-3 text-sm text-slate-500">No fee types yet.</li> : setup.heads.map((h) => (
            <li key={h.id} className="py-2.5 flex items-center gap-3">
              <span className="flex-1 text-sm font-medium text-slate-900">{h.name}</span>
              <span className="text-xs text-slate-500">{FREQ[h.frequency] || h.frequency}</span>
              <button type="button" className="p-1.5 rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${h.name}`}
                onClick={() => confirm(`Delete fee type "${h.name}"?`) && run("delh", async () => { await api.delete(`/fees/heads/${h.id}`); return "Deleted"; })}>
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* 2. Amount per class */}
      <section className={`${card} p-5`}>
        <h3 className="font-semibold text-slate-900">2. Amount per class ({setup.year.name})</h3>
        <p className="text-sm text-slate-500 mt-0.5">Pick a fee, the classes, and the amount for one due.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <select className={`${input} sm:col-span-2`} value={amtHead} onChange={(e) => setAmtHead(e.target.value)} aria-label="Fee type">
            <option value="">Choose fee type</option>
            {setup.heads.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <label className="text-sm text-slate-700 font-medium space-y-1.5">Amount ₹<input className={`${input} w-full`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} /></label>
          <label className="text-sm text-slate-700 font-medium space-y-1.5">Due day (1-28)<input className={`${input} w-full`} inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value.replace(/[^0-9]/g, ""))} /></label>
          <label className="text-sm text-slate-700 font-medium space-y-1.5">Late fee ₹ (optional)<input className={`${input} w-full`} inputMode="decimal" value={lateFee} onChange={(e) => setLateFee(e.target.value.replace(/[^0-9.]/g, ""))} /></label>
          <button type="button" className={`${btnPrimary} self-end`} disabled={!amtHead || !amtClasses.length || !amount || busy === "amt"}
            onClick={() => run("amt", async () => { await api.post("/fees/structures", { fee_head_id: amtHead, class_ids: amtClasses, amount: Number(amount), due_day: dueDay ? Number(dueDay) : null, late_fee: Number(lateFee) || 0 }); return "Amounts saved"; })}>
            Save
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">The late fee is added once to every due that is not fully paid by its due date, also to dues that are already late.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={chip(amtClasses.length === setup.classes.length && setup.classes.length > 0)}
            onClick={() => setAmtClasses(amtClasses.length === setup.classes.length ? [] : setup.classes.map((c) => c.id))}>All classes</button>
          {setup.classes.map((c) => <button key={c.id} type="button" className={chip(amtClasses.includes(c.id))} onClick={() => toggle(amtClasses, setAmtClasses, c.id)}>{c.name}</button>)}
        </div>
        <div className="mt-4 space-y-3">
          {setup.heads.map((h) => {
            const list = setup.structures.filter((s) => s.fee_head_id === h.id);
            if (!list.length) return null;
            return (
              <div key={h.id}>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{h.name}</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {list.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 pl-2.5 pr-1 py-1 text-sm text-slate-700">
                      {s.class_name}: <b className="text-slate-900">{rupees(s.amount)}</b>{s.late_fee ? <span className="text-xs text-slate-500">+ {rupees(s.late_fee)} late</span> : null}
                      <button type="button" className="p-0.5 rounded text-slate-400 hover:text-red-600" aria-label={`Remove ${h.name} for ${s.class_name}`}
                        onClick={() => run("dels", async () => { await api.delete(`/fees/structures/${s.id}`); return "Removed"; })}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Create dues */}
      <section className={`${card} p-5 lg:col-span-2`}>
        <h3 className="font-semibold text-slate-900">3. Create dues</h3>
        <p className="text-sm text-slate-500 mt-0.5">
          Adds the fee to every active student of the chosen classes, for example &quot;April 2026&quot;. Doing it twice for the same date does not add it again. A one-time fee is added only once per student, and a yearly fee once per session.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="text-sm text-slate-700 font-medium space-y-1.5">Due date<input type="date" className={`${input} w-full`} value={genDate} onChange={(e) => setGenDate(e.target.value)} /></label>
          <label className="text-sm text-slate-700 font-medium space-y-1.5">Name for parents<input className={`${input} w-full`} placeholder="e.g. April 2026" value={genLabel} maxLength={100} onChange={(e) => setGenLabel(e.target.value)} /></label>
          <div className="flex items-end">
            <button type="button" className={`${btnPrimary} w-full`} disabled={busy === "gen" || !genDate}
              onClick={() => {
                const who = genClasses.length ? `${genClasses.length} class(es)` : "ALL classes";
                const what = genHeads.length ? `${genHeads.length} fee type(s)` : "all fee types";
                if (!confirm(`Create dues for ${who}, ${what}, due ${genDate}?`)) return;
                run("gen", async () => (await api.post("/fees/generate", { due_date: genDate, label: genLabel, class_ids: genClasses, fee_head_ids: genHeads })).data.message);
              }}>
              {busy === "gen" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Create dues
            </button>
          </div>
        </div>
        <p className="mt-4 text-xs font-semibold text-slate-500 uppercase tracking-wide">Classes (none picked = all)</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {setup.classes.map((c) => <button key={c.id} type="button" className={chip(genClasses.includes(c.id))} onClick={() => toggle(genClasses, setGenClasses, c.id)}>{c.name}</button>)}
        </div>
        <p className="mt-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Fee types (none picked = all)</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {setup.heads.map((h) => <button key={h.id} type="button" className={chip(genHeads.includes(h.id))} onClick={() => toggle(genHeads, setGenHeads, h.id)}>{h.name}</button>)}
        </div>
      </section>
    </div>
  );
}

// ═════════════════ RECEIPT ═════════════════
function ReceiptModal({ receipt, onClose, onChanged }: { receipt: ReceiptFull; onClose: () => void; onChanged: () => void }) {
  const [r, setR] = useState(receipt);
  useEffect(() => setR(receipt), [receipt]);

  const print = () => {
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) return toast.error("Allow pop-ups to print the receipt");
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
    const rows = r.items.map((i) => `<tr><td>${esc(i.fee_name)}${i.label ? " · " + esc(i.label) : ""}</td><td class="r">${rupees(i.amount)}</td></tr>`).join("");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.receipt_no)}</title><style>
      body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:32px} h1{font-size:20px;margin:0} .muted{color:#64748b;font-size:12px}
      .row{display:flex;justify-content:space-between;margin-top:16px;font-size:13px} table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}
      td,th{border-bottom:1px solid #e2e8f0;padding:8px 4px;text-align:left} .r{text-align:right} .total td{font-weight:700;border-bottom:2px solid #0f172a}
      .stamp{color:#b91c1c;border:2px solid #b91c1c;display:inline-block;padding:4px 10px;font-weight:700;margin-top:12px} .sign{margin-top:48px;text-align:right;font-size:12px}
    </style></head><body>
      <h1>${esc(r.school.name)}</h1><div class="muted">${esc(r.school.address)}${r.school.phone ? " · " + esc(r.school.phone) : ""}</div>
      <div class="row"><b>Fee receipt ${esc(r.receipt_no)}</b><span>${niceDate(r.paid_on)}</span></div>
      <div class="row"><span>${esc(r.student.name)} · ${esc(r.student.class_name)}${r.student.section_name ? "-" + esc(r.student.section_name) : ""}</span><span>Adm. no ${esc(r.student.admission_number || "—")}</span></div>
      <table><thead><tr><th>Fee</th><th class="r">Amount</th></tr></thead><tbody>${rows}<tr class="total"><td>Total</td><td class="r">${rupees(r.total)}</td></tr></tbody></table>
      <div class="row"><span>Paid by ${esc(MODE[r.mode] || r.mode)}${r.reference ? " · " + esc(r.reference) : ""}</span><span>Received by ${esc(r.collected_by || "")}</span></div>
      ${r.cancelled ? '<div class="stamp">CANCELLED</div>' : ""}
      <div class="sign">Signature</div>
      <script>window.onload=()=>{window.print()}<\/script></body></html>`);
    w.document.close();
  };

  const cancel = async () => {
    const reason = prompt("Why cancel this receipt? The money goes back onto the student's dues.");
    if (!reason?.trim()) return;
    try {
      await api.post(`/fees/receipts/${encodeURIComponent(r.receipt_no)}/cancel`, { reason });
      toast.success("Receipt cancelled");
      setR({ ...r, cancelled: true });
      onChanged();
    } catch (e) {
      toast.error(err(e, "Could not cancel receipt"));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={`Receipt ${r.receipt_no}`} onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-lg font-semibold text-slate-900">{r.school.name}</p>
              <p className="text-xs text-slate-500">{r.school.address}{r.school.phone ? ` · ${r.school.phone}` : ""}</p>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="w-5 h-5" /></button>
          </div>
          <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
            <span className="font-semibold text-slate-900">Receipt {r.receipt_no}</span>
            <span className="text-slate-500">{niceDate(r.paid_on)}</span>
          </div>
          <p className="text-sm text-slate-700 mt-1">
            {r.student.name} · {r.student.class_name}{r.student.section_name ? `-${r.student.section_name}` : ""} · Adm. no {r.student.admission_number || "—"}
          </p>
          <table className="w-full text-sm mt-4">
            <tbody className="divide-y divide-slate-100">
              {r.items.map((i, k) => (
                <tr key={k}><td className="py-2 text-slate-700">{i.fee_name}{i.label ? ` · ${i.label}` : ""}</td><td className="py-2 text-right text-slate-900">{rupees(i.amount)}</td></tr>
              ))}
              <tr><td className="py-2 font-semibold text-slate-900">Total</td><td className="py-2 text-right font-semibold text-slate-900">{rupees(r.total)}</td></tr>
            </tbody>
          </table>
          <p className="text-xs text-slate-500 mt-3">
            Paid by {MODE[r.mode] || r.mode}{r.reference ? ` · ${r.reference}` : ""} · Received by {r.collected_by || "—"}
          </p>
          {r.cancelled ? <p className="mt-3 inline-block rounded-md bg-red-50 text-red-700 ring-1 ring-red-200 px-2.5 py-1 text-xs font-semibold">Cancelled</p> : null}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 p-4">
          {!r.cancelled ? <button type="button" className={btnSecondary} onClick={cancel}><Ban className="w-4 h-4" />Cancel receipt</button> : null}
          <button type="button" className={btnPrimary} onClick={print}><Printer className="w-4 h-4" />Print</button>
        </div>
      </div>
    </div>
  );
}
