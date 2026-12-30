"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  IndianRupee, Search, Loader2, Receipt, Printer, Ban, BellRing, Plus, Trash2, Wallet, CalendarClock,
  AlertTriangle, Percent, X, Undo2, PiggyBank, ArrowLeft, ChevronRight,
} from "lucide-react";
import { byClassOrder } from "@/lib/classOrder";
import { toast } from "sonner";
import api, { API_BASE_URL } from "@/lib/api";
import { printPaper } from "@/lib/printPaper";
import { useAuthStore } from "@/store/authStore";
import { LoadError } from "@/components/shared/LoadError";
import { StatCard } from "@/components/shared/StatCard";
import { OnlinePayments, PayLink } from "@/components/school/fees/OnlinePayments";
import { FileImport } from "@/components/school/FileImport";
import { Figures } from "@/components/shared/Figures";
import { useModal } from "@/components/shared/useModal";

// ─── Types (shapes from backend /fees, routers/fee_desk.py) ───
interface Head { id: string; name: string; frequency: string; is_mandatory: boolean }
interface Fine { late_fee: number; late_fee_daily: boolean; late_fee_max: number; late_fee_from: string | null }
interface Structure extends Fine { id: string; fee_head_id: string; class_id: string | null; class_name: string; amount: number; due_day: number | null }
interface ClassItem { id: string; name: string }
interface Setup { year: { id: string; name: string; start_date: string; end_date: string }; bus_students: number; heads: Head[]; structures: Structure[]; other_fines: (Fine & { key: string; name: string })[]; classes: ClassItem[]; modes: string[]; online: "" | "test" | "live" }
interface StudentRow { id: string; name: string; admission_number: string; class_name: string; section_name: string; phone: string; due: number; overdue: number; old_due: number; status: string; later: number; roll_number: string; father_name: string; mother_name: string; photo_url: string | null }
interface FeeRecord { id: string; fee_name: string; label: string; due_date: string | null; amount: number; late_fee: number; discount: number; net: number; paid: number; balance: number; status: string; overdue: boolean; discount_reason: string; waiver_reason: string; from_bill: boolean; year: string; old: boolean; later: boolean }
interface Concession { id: string; kind: string; is_percent: boolean; value: number; note: string; fee_name: string; since: string; student_id: string; student_name: string; admission_number: string; class_name: string; section_name: string }
interface ReceiptRow { receipt_no: string; paid_on: string | null; amount: number; mode: string; cancelled: boolean; reference: string; student_name: string; class_name: string; section_name: string; collected_by: string }
interface ReceiptFull { receipt_no: string; kind: "payment" | "adjust" | "refund"; paid_on: string | null; mode: string; reference: string; cancelled: boolean; collected_by: string; notes: string; total: number; items: { fee_name: string; label: string; amount: number }[]; student: { name: string; admission_number: string; class_name: string; section_name: string; parent_name: string; phone: string }; school: { name: string; address: string; phone: string; logo_url: string } }
// Students who left keep their dues; show why they have no class now
const LEFT: Record<string, string> = { GRADUATED: "Passed out", TRANSFERRED: "Left (TC)", DROPPED: "Dropped out", INACTIVE: "Inactive", SUSPENDED: "Suspended" };
const where = (s: { class_name: string; section_name: string; status?: string }) =>
  LEFT[s.status || ""] || `${s.class_name}${s.section_name ? `-${s.section_name}` : ""}`;
interface Summary { today: number; this_month: number; outstanding: number; overdue: number; overdue_students: number; later: number }

const FREQ: Record<string, string> = { one_time: "One time", monthly: "Monthly", quarterly: "Quarterly", half_yearly: "Half-yearly", annual: "Yearly" };
const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", cheque: "Cheque", bank_transfer: "Bank transfer", dd: "Demand draft", online: "Online", advance: "From advance" };
const ADMIN = ["SUPER_ADMIN", "SCHOOL_ADMIN"];
const SLIP: Record<ReceiptFull["kind"], string> = { payment: "Fee receipt", adjust: "Advance used", refund: "Refund voucher" };
const STATUS: Record<string, string> = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  partial: "bg-amber-50 text-amber-700 ring-amber-200",
  pending: "bg-slate-100 text-slate-700 ring-slate-200",
  overdue: "bg-red-50 text-red-700 ring-red-200",
  waived: "bg-slate-100 text-slate-500 ring-slate-200",
  cancelled: "bg-slate-100 text-slate-500 ring-slate-200",
};

const rupees = (n: number) => (n < 0 ? "−₹" : "₹") + Math.abs(n || 0).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const off = (c: Concession) => (c.is_percent ? `${c.value}%` : `${rupees(c.value)} per due`);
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

const chip = (on: boolean) => `px-3 py-1.5 rounded-full text-sm border transition-colors ${on ? "bg-indigo-600 border-indigo-600 text-white" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"}`;

type Tab = "collect" | "dues" | "daybook" | "setup" | "online";

export default function FeesPage() {
  const [tab, setTab] = useState<Tab>("collect");
  const isAdmin = ADMIN.includes(useAuthStore((s) => s.user?.role) || "");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [setupError, setSetupError] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [receipt, setReceipt] = useState<ReceiptFull | null>(null);
  const [feesVersion, setFeesVersion] = useState(0); // bumped when a receipt is cancelled: the open student reloads

  const loadSetup = useCallback(async () => {
    setSetupError("");
    try {
      const d: Setup = (await api.get("/fees/setup")).data.data;
      // Play Group … UKG, then "Class 2" before "Class 10"
      d.classes.sort(byClassOrder);
      setSetup(d);
    } catch (e) {
      setSetupError(err(e, "Could not load fee settings"));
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
    ...(isAdmin ? [{ key: "online" as const, label: "Online payment" }] : []),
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

      {tab !== "collect" && <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="Collected today" value={rupees(summary?.today ?? 0)} icon={Wallet} />
        <StatCard title="This month" value={rupees(summary?.this_month ?? 0)} icon={CalendarClock} />
        <StatCard title="Still to collect" value={rupees(summary?.outstanding ?? 0)} subtitle={`Till this month${summary?.later ? ` · ${rupees(summary.later)} later` : ""}`} icon={IndianRupee} />
        <StatCard title="Overdue" value={rupees(summary?.overdue ?? 0)} subtitle={`${summary?.overdue_students ?? 0} students`} icon={AlertTriangle} />
      </div>}

      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto overflow-y-hidden" role="tablist">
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
      {setupError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {setupError}<button type="button" className={btnSecondary} onClick={loadSetup}>Try again</button>
        </div>
      )}
      {tab === "setup" && !setupError && <SetupTab setup={setup} reload={() => { loadSetup(); loadSummary(); }} />}

      {tab === "online" && <OnlinePayments onOpenReceipt={openReceipt} onChanged={() => { loadSetup(); loadSummary(); }} />}

      {receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} onChanged={() => { loadSummary(); setFeesVersion((v) => v + 1); }} />}
    </div>
  );
}

// ═════════════════ COLLECT ═════════════════
function Photo({ name, url, size }: { name: string; url: string | null; size: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`${size} grid flex-shrink-0 place-items-center overflow-hidden rounded-full bg-indigo-50 font-semibold text-indigo-700`} aria-hidden="true">
      {url && !broken
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url.startsWith("http") ? url : API_BASE_URL.replace("/api/v1", "") + url} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
        : name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
    </span>
  );
}

const Fact = ({ label, value, wide }: { label: string; value?: string; wide?: boolean }) => (
  <span className={`min-w-0 rounded-lg bg-slate-50 px-3 py-2 ${wide ? "col-span-2" : ""}`}>
    <span className="block text-xs text-slate-500">{label}</span>
    <span className="block break-words text-sm font-medium text-slate-900">{value || "—"}</span>
  </span>
);

// Search, then boxes to make sure it is the right child, then that child's fees on the full page (?student=<id>, so Back works)
function CollectTab({ setup, version, onReceipt, onOpenReceipt, onChanged }: {
  setup: Setup | null; version: number; onReceipt: (r: ReceiptFull) => void; onOpenReceipt: (no: string) => void; onChanged: () => void;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const studentId = params.get("student");
  const [q, setQ] = useState(params.get("q") || "");
  const [found, setFound] = useState<{ q: string; rows: StudentRow[] } | null>(null);
  const term = q.trim();
  const ready = term.length > 1 || /\d/.test(term); // "7" is a class

  useEffect(() => {
    if (!ready || studentId) return; // coming back from a child searches again, with the new balances
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const rows: StudentRow[] = (await api.get("/fees/students", { params: { search: term } })).data.data;
        rows.sort((a, b) => byClassOrder({ name: a.class_name }, { name: b.class_name }) || a.section_name.localeCompare(b.section_name)
          || (Number(a.roll_number) || 999) - (Number(b.roll_number) || 999) || a.name.localeCompare(b.name));
        if (!stale) setFound({ q: term, rows });
      } catch (e) {
        if (!stale) { setFound({ q: term, rows: [] }); toast.error(err(e, "Could not load students")); }
      }
    }, 300);
    return () => { stale = true; clearTimeout(t); };
  }, [term, ready, studentId]);

  const open = (id: string) => router.push(`?student=${id}`);

  if (studentId) return (
    <div className="space-y-4">
      <button type="button" className={btnSecondary} onClick={() => router.push("?")}><ArrowLeft className="w-4 h-4" />Search another student</button>
      <StudentFees key={`${studentId}-${version}`} studentId={studentId} setup={setup} onReceipt={onReceipt} onOpenReceipt={onOpenReceipt} onChanged={onChanged} />
    </div>
  );

  const rows = ready && found?.q === term ? found.rows : null;
  return (
    <div>
      <form className={`mx-auto max-w-2xl transition-[padding] duration-300 motion-reduce:transition-none ${ready ? "pt-0" : "pt-10 sm:pt-20"}`}
        onSubmit={(e) => { e.preventDefault(); if (rows?.length === 1) open(rows[0].id); }}>
        {!ready ? <h2 className="mb-4 text-center text-xl font-semibold text-slate-900">Whose fee is it?</h2> : null}
        <div className="relative">
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input autoFocus className={`${input} h-14 w-full rounded-xl pl-12 pr-12 text-base shadow-sm`} placeholder="Name, class or admission no" value={q}
            onChange={(e) => setQ(e.target.value)} aria-label="Search student" autoComplete="off" />
          {ready && !rows ? <Loader2 className="w-5 h-5 animate-spin text-indigo-600 absolute right-4 top-1/2 -mt-2.5" />
            : q ? <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Clear search" onClick={() => setQ("")}><X className="w-4 h-4" /></button> : null}
        </div>
        {!ready ? <p className="mt-3 text-center text-sm text-slate-500">For example: Yashika, 7-A, Verma 7 or 0090. A parent&apos;s name or mobile number works too.</p> : null}
      </form>

      <p className="sr-only" role="status">{rows ? `${rows.length} students found` : ""}</p>
      {rows && !rows.length ? <p className="py-12 text-center text-sm text-slate-500">No student found for &quot;{term}&quot;. Check the spelling, or type the class like 7-A.</p> : null}
      {rows?.length ? (
        <>
          <p className="mb-3 mt-6 text-sm text-slate-500">{rows.length >= 100 ? "The first 100 students. Type more to find the right one." : `${rows.length} student${rows.length > 1 ? "s" : ""}. Check the details, then open.`}</p>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => open(s.id)}
                  className={`${card} group flex h-full w-full flex-col p-4 text-left transition-shadow hover:border-indigo-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}>
                  <span className="flex w-full items-center gap-3">
                    <Photo name={s.name} url={s.photo_url} size="h-12 w-12 text-base" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold text-slate-900">{s.name}</span>
                      <span className="block break-words text-xs text-slate-500">Adm. no {s.admission_number || "—"}</span>
                    </span>
                    <ChevronRight className="w-5 h-5 flex-shrink-0 text-slate-400 group-hover:text-indigo-600" aria-hidden="true" />
                  </span>
                  <span className="mt-3 grid w-full flex-1 grid-cols-2 gap-2">
                    <Fact label="Class" value={where(s)} />
                    <Fact label="Roll no" value={s.roll_number} />
                    <Fact label="Father" value={s.father_name} />
                    <Fact label="Mother" value={s.mother_name} />
                  </span>
                  <span className="mt-3 flex w-full items-baseline justify-between border-t border-slate-100 pt-3 text-sm">
                    <span className="text-slate-500">Due till this month</span>
                    {s.due > 0 ? <b className={`font-semibold ${s.overdue > 0 ? "text-red-700" : "text-slate-900"}`}>{rupees(s.due)}</b> : <span className="font-medium text-emerald-700">Nothing due</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function StudentFees({ studentId, setup, onReceipt, onOpenReceipt, onChanged }: {
  studentId: string; setup: Setup | null; onReceipt: (r: ReceiptFull) => void; onOpenReceipt: (no: string) => void; onChanged: () => void;
}) {
  const [data, setData] = useState<{ student: ReceiptFull["student"] & Pick<StudentRow, "id" | "status" | "roll_number" | "father_name" | "mother_name" | "photo_url">; records: FeeRecord[]; receipts: ReceiptRow[]; total_due: number; later_due: number; old_due: number; advance: number; concessions: Concession[] } | null>(null);
  const isAdmin = ADMIN.includes(useAuthStore((s) => s.user?.role) || "");
  const modes = setup?.modes || ["cash"];
  const [showLater, setShowLater] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("cash");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [paying, setPaying] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const [formSeen, setFormSeen] = useState(false); // the bar with the picked dues shows only while the form is off the screen
  useEffect(() => {
    if (!paying || !form.current) return;
    const io = new IntersectionObserver(([e]) => setFormSeen(e.isIntersecting));
    io.observe(form.current);
    return () => { io.disconnect(); setFormSeen(false); };
  }, [paying]);

  const load = useCallback(async () => {
    try {
      const d = (await api.get(`/fees/student/${studentId}`)).data.data;
      setData(d);
      setPicked([]);
      setAmount(d.total_due > 0 ? String(d.total_due) : "");
    } catch (e) {
      setFailed(true);
      toast.error(err(e, "Could not load fees"));
    }
  }, [studentId]);
  useEffect(() => { load(); }, [load]);

  const openRecords = useMemo(() => (data?.records || []).filter((r) => r.balance > 0 && !["waived", "cancelled"].includes(r.status)), [data]);
  const allDue = Math.round(openRecords.reduce((s, r) => s + r.balance, 0) * 100) / 100;
  const laterCount = (data?.records || []).filter((r) => r.later).length;
  const pickedTotal = openRecords.filter((r) => picked.includes(r.id)).reduce((s, r) => s + r.balance, 0);

  // What is owed till this month, one box per fee (tuition, bus, exam …), the biggest first
  const boxes = useMemo(() => {
    const by = new Map<string, { name: string; ids: string[]; due: number; overdue: number; labels: string[] }>();
    for (const r of openRecords.filter((x) => !x.later)) {
      const b = by.get(r.fee_name) || { name: r.fee_name, ids: [], due: 0, overdue: 0, labels: [] };
      b.ids.push(r.id);
      b.due += r.balance;
      if (r.overdue) b.overdue += 1;
      if (r.label) b.labels.push(r.label);
      by.set(r.fee_name, b);
    }
    return [...by.values()].sort((a, b) => b.due - a.due);
  }, [openRecords]);

  const pay = () => {
    setPaying(true);
    setTimeout(() => form.current?.scrollIntoView({ behavior: "smooth", block: "center" })); // after the form is drawn
  };

  // Ticks one due, or all dues of a box; ticked dues are the ones that get paid
  const toggle = (...ids: string[]) => {
    const next = ids.every((id) => picked.includes(id)) ? picked.filter((x) => !ids.includes(x)) : [...new Set([...picked, ...ids])];
    setPicked(next);
    const tot = Math.round(openRecords.filter((r) => next.includes(r.id)).reduce((s, r) => s + r.balance, 0) * 100) / 100; // 0.1 + 0.2 must not show as 0.30000000000000004
    setAmount(String(next.length ? tot : data?.total_due || ""));
  };

  const collect = async () => {
    const amt = Number(amount);
    if (!amt || amt <= 0) return toast.error("Enter the amount received");
    if (mode !== "cash" && !reference.trim()) return toast.error("Enter the transaction / cheque number");
    const extra = picked.length ? 0 : Math.round((amt - allDue) * 100) / 100;
    if (extra > 0 && !confirm(`${rupees(extra)} is more than all dues of this student. Keep it as advance for later dues?`)) return;
    setBusy(true);
    try {
      const res = await api.post("/fees/collect", { student_id: studentId, amount: amt, mode, reference, paid_on: paidOn, notes, record_ids: picked, keep_advance: extra > 0 });
      toast.success(res.data.message || "Payment saved");
      onReceipt(res.data.data);
      setReference("");
      setNotes("");
      setPaying(false);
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

  // One small action on this student (use advance, concession, refund), then everything reloads
  const act = async (fn: () => Promise<{ data: { message?: string; data?: unknown } }>) => {
    setBusy(true);
    try {
      const res = await fn();
      toast.success(res.data.message || "Saved");
      await load();
      onChanged();
      return res.data.data;
    } catch (e) {
      toast.error(err(e, "Could not save"));
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (!data && failed) return <LoadError onRetry={() => { setFailed(false); load(); }} />;
  if (!data) return <div className={`${card} p-10 flex justify-center`}><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>;
  const s = data.student;
  const canPay = openRecords.length > 0 || (s.status || "ACTIVE") === "ACTIVE";

  return (
    <div className="space-y-6 min-w-0">
      <div className={`${card} p-5`}>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <Photo name={s.name} url={s.photo_url} size="h-16 w-16 text-xl" />
            <div className="min-w-0">
              <h2 className="break-words text-xl font-semibold text-slate-900">{s.name}</h2>
              <p className="text-sm text-slate-600">{where(s)}{s.roll_number ? ` · Roll no ${s.roll_number}` : ""} · Adm. no {s.admission_number || "—"}</p>
              <p className="text-sm text-slate-500">
                {[s.father_name && `Father: ${s.father_name}`, s.mother_name && `Mother: ${s.mother_name}`, !s.father_name && !s.mother_name && s.parent_name, s.phone].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 p-4 lg:justify-end">
            <div>
              <p className="text-sm text-slate-500">Total due till this month</p>
              <p className={`text-4xl font-bold ${data.total_due > 0 ? "text-slate-900" : "text-emerald-700"}`}><Figures value={rupees(data.total_due)} /></p>
              {data.old_due > 0 ? <p className="text-xs text-amber-700">incl. {rupees(data.old_due)} from old session</p> : null}
              {data.later_due > 0 ? <p className="text-xs text-slate-500">{rupees(data.later_due)} more in later months</p> : null}
            </div>
            {canPay && !paying ? <button type="button" className={`${btnPrimary} h-12 px-6 text-base`} onClick={pay}><IndianRupee className="w-5 h-5" />Collect fee</button> : null}
          </div>
        </div>
        {data.advance > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200">
            <PiggyBank className="w-4 h-4" aria-hidden="true" />
            <span className="flex-1">Advance with the school: <b>{rupees(data.advance)}</b>. New dues use it automatically.</span>
            {openRecords.length ? <button type="button" className={btnSecondary} disabled={busy} onClick={() => act(() => api.post("/fees/advance/use", { student_id: studentId }))}>Use it now</button> : null}
          </div>
        ) : null}
        {canPay && paying ? (
          <div ref={form} className="mt-5 border-t border-slate-200 pt-5">
          <h3 className="font-semibold text-slate-900">Collect fee</h3>
          <p className="text-sm text-slate-500 mt-0.5">
            {picked.length ? `For ${picked.length} selected due${picked.length > 1 ? "s" : ""} (${rupees(pickedTotal)}).` : "Fills the oldest dues first. Tick dues below to pay only those. Money beyond all dues can stay as an advance."}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm text-slate-700 font-medium space-y-1.5">Amount received
              <input className={`${input} w-full`} inputMode="decimal" value={amount} onChange={(e) => setAmount(money(e.target.value))} />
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
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => setPaying(false)}>Close</button>
            <button type="button" className={btnPrimary} disabled={busy} onClick={collect}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
              Save and print receipt
            </button>
          </div>
          {setup?.online && openRecords.length ? <PayLink key={amount} studentId={studentId} name={s.name} phone={s.phone} amount={amount} test={setup.online === "test"} /> : null}
          </div>
        ) : null}
      </div>

      {boxes.length ? (
        <section aria-label="What is due">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-2">
            <h3 className="font-semibold text-slate-900">What is due</h3>
            <p className="text-sm text-slate-500">Pick a box to pay only that.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {boxes.map((b) => {
              const on = b.ids.every((id) => picked.includes(id));
              return (
                <button key={b.name} type="button" aria-pressed={on} onClick={() => toggle(...b.ids)}
                  className={`flex flex-col rounded-xl border p-4 text-left shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${on ? "border-indigo-600 bg-indigo-50" : "border-slate-200 bg-white hover:border-indigo-300"}`}>
                  <span className="flex min-h-6 items-start justify-between gap-2">
                    <span className="break-words text-sm text-slate-600">{b.name}</span>
                    {b.overdue ? <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${STATUS.overdue}`}>Overdue</span> : null}
                  </span>
                  <span className="mt-1 block font-heading text-2xl font-bold text-slate-900">{rupees(b.due)}</span>
                  <span className="mt-1 block text-xs text-slate-500">{b.labels.length > 2 ? `${b.labels[0]} to ${b.labels[b.labels.length - 1]} · ${b.ids.length} dues` : b.labels.join(", ") || `${b.ids.length} due${b.ids.length > 1 ? "s" : ""}`}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className={`${card} p-5`}>
        <h3 className="font-semibold text-slate-900">All fees</h3>
        <div className="relative mt-4 overflow-x-auto">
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
              ) : data.records.filter((r) => showLater || !r.later).map((r) => {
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
                      {r.discount ? <p className="text-xs text-emerald-700" title={r.discount_reason}>−{rupees(r.discount)} {r.discount_reason.includes("Refund REF") ? "off / refunded" : "off"}</p> : null}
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
        {laterCount ? (
          <button type="button" className="mt-3 text-sm font-medium text-indigo-700 hover:underline" aria-expanded={showLater} onClick={() => setShowLater(!showLater)}>
            {showLater ? "Hide dues of later months" : `Show dues of later months (${laterCount})`}
          </button>
        ) : null}
      </div>

      <ConcessionBox key={`c${data.concessions.length}`} list={data.concessions} setup={setup} isAdmin={isAdmin && (s.status || "ACTIVE") === "ACTIVE"} busy={busy}
        onAdd={(body) => act(() => api.post("/fees/concessions", { ...body, student_id: studentId }))}
        onEnd={(c) => confirm(`Stop the ${c.kind} concession? Unpaid dues from next month go back to the full fee.`) && act(() => api.delete(`/fees/concessions/${c.id}`))} />

      {isAdmin ? <RefundBox advance={data.advance} paid={data.records.filter((r) => r.paid > 0 && !r.from_bill)} modes={[...modes, "online"]} busy={busy}
        onSave={async (body) => {
          const slip = (await act(() => api.post("/fees/refund", { ...body, student_id: studentId }))) as ReceiptFull | null;
          if (slip) onReceipt(slip);
          return !!slip;
        }} /> : null}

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

      {picked.length && !formSeen ? (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 px-5 py-3 text-white shadow-lg">
          <span className="text-sm">{picked.length} due{picked.length > 1 ? "s" : ""} picked · <b>{rupees(pickedTotal)}</b></span>
          <span className="flex gap-2">
            <button type="button" className="h-10 rounded-lg px-3 text-sm font-medium text-slate-200 hover:bg-white/10" onClick={() => { setPicked([]); setAmount(String(data.total_due || "")); }}>Clear</button>
            <button type="button" className={btnPrimary} onClick={pay}>Collect fee</button>
          </span>
        </div>
      ) : null}
    </div>
  );
}

const KINDS = ["Sibling", "RTE", "Staff child", "Merit", "Other"];
const field = "text-sm text-slate-700 font-medium space-y-1.5";
const money = (v: string) => v.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1"); // one dot only

function ConcessionBox({ list, setup, isAdmin, busy, onAdd, onEnd }: {
  list: Concession[]; setup: Setup | null; isAdmin: boolean; busy: boolean; onAdd: (body: object) => void; onEnd: (c: Concession) => void;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ kind: "Sibling", unit: "percent", value: "", fee: "", note: "" });
  if (!isAdmin && !list.length) return null;
  return (
    <div className={`${card} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-900">Concession</h3>
        {isAdmin && !open ? <button type="button" className={btnSecondary} onClick={() => setOpen(true)}><Percent className="w-4 h-4" />Add concession</button> : null}
      </div>
      {list.length ? (
        <ul className="mt-2 divide-y divide-slate-100">
          {list.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="flex-1"><b className="font-medium text-slate-900">{c.kind} · {off(c)}</b> <span className="text-slate-500">on {c.fee_name} since {niceDate(c.since)}{c.note ? ` · ${c.note}` : ""}</span></span>
              {isAdmin ? <button type="button" disabled={busy} onClick={() => onEnd(c)} className="p-1.5 rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Stop ${c.kind} concession`} title="Stop"><Trash2 className="w-4 h-4" /></button> : null}
            </li>
          ))}
        </ul>
      ) : !open ? <p className="mt-1 text-sm text-slate-500">None. A concession comes off every due by itself.</p> : null}
      {open ? (
        <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); onAdd({ kind: f.kind, is_percent: f.unit === "percent", value: Number(f.value), fee_head_id: f.fee || null, note: f.note }); }}>
          <label className={field}>Type
            <select className={`${input} w-full`} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
          </label>
          <label className={field}>On
            <select className={`${input} w-full`} value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })}>
              <option value="">All class fees</option>
              {setup?.heads.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              <option value="bus">Bus fare</option>
            </select>
          </label>
          <label className={field}>Counted in
            <select className={`${input} w-full`} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}><option value="percent">Percent %</option><option value="rupees">₹ per due</option></select>
          </label>
          <label className={field}>{f.unit === "percent" ? "Percent off" : "₹ off each due"}
            <input required className={`${input} w-full`} inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: money(e.target.value) })} />
          </label>
          <input className={`${input} sm:col-span-2 lg:col-span-4`} placeholder="Note (optional), e.g. name of the brother or sister" maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} aria-label="Note" />
          <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">Comes off every new due, and off this and later months&apos; dues that nobody has paid yet. Older dues stay as they are.</p>
          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4">
            <button type="button" className={btnSecondary} onClick={() => setOpen(false)}>Close</button>
            <button type="submit" className={btnPrimary} disabled={busy}>Save concession</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function RefundBox({ advance, paid, modes, busy, onSave }: {
  advance: number; paid: FeeRecord[]; modes: string[]; busy: boolean; onSave: (body: object) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ from: "", amount: "", mode: "cash", reference: "", paid_on: todayISO(), reason: "" });
  if (!advance && !paid.length) return null;
  const from = f.from || (advance ? "advance" : paid[0].id);
  const max = from === "advance" ? advance : paid.find((r) => r.id === from)?.paid || 0;
  return (
    <div className={`${card} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-900">Refund</h3>
        {!open ? <button type="button" className={btnSecondary} onClick={() => setOpen(true)}><Undo2 className="w-4 h-4" />Give money back</button> : null}
      </div>
      {open ? (
        <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={async (e) => {
          e.preventDefault();
          if (!confirm(`Give back ${rupees(Number(f.amount))}? It is taken off the day's collection.`)) return;
          const ok = await onSave({ record_id: from === "advance" ? null : from, amount: Number(f.amount), mode: f.mode, reference: f.reference, paid_on: f.paid_on, reason: f.reason });
          if (ok) { setOpen(false); setF({ ...f, from: "", amount: "", reference: "", reason: "" }); }
        }}>
          <label className={`${field} sm:col-span-2`}>From
            <select className={`${input} w-full`} value={from} onChange={(e) => setF({ ...f, from: e.target.value })}>
              {advance ? <option value="advance">Advance ({rupees(advance)})</option> : null}
              {paid.map((r) => <option key={r.id} value={r.id}>{r.fee_name}{r.label ? ` · ${r.label}` : ""} (paid {rupees(r.paid)})</option>)}
            </select>
          </label>
          <label className={field}>Amount (up to {rupees(max)})
            <input required className={`${input} w-full`} inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: money(e.target.value) })} />
          </label>
          <label className={field}>Paid back by
            <select className={`${input} w-full`} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>{modes.map((m) => <option key={m} value={m}>{MODE[m] || m}</option>)}</select>
          </label>
          <label className={field}>Transaction / cheque no{f.mode === "cash" ? " (optional)" : ""}
            <input required={f.mode !== "cash"} className={`${input} w-full`} maxLength={100} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
          </label>
          <label className={field}>Date
            <input type="date" required className={`${input} w-full`} max={todayISO()} value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} />
          </label>
          <label className={`${field} sm:col-span-2`}>Reason
            <input required className={`${input} w-full`} maxLength={300} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          </label>
          <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">Money given back on a fee is not asked for again. For a wrong receipt use &quot;Cancel receipt&quot; instead.</p>
          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4">
            <button type="button" className={btnSecondary} onClick={() => setOpen(false)}>Close</button>
            <button type="submit" className={btnPrimary} disabled={busy}>Save refund</button>
          </div>
        </form>
      ) : <p className="mt-1 text-sm text-slate-500">Money back to the parent, from the advance or from a paid fee.</p>}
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
    let sent = 0, recent = 0, unreached = 0;
    try {
      for (let i = 0; i < picked.length; i += 300) { // the server takes no more at once
        const d = (await api.post("/fees/remind", { student_ids: picked.slice(i, i + 300) })).data.data;
        sent += d.reminded;
        recent += d.recent.length;
        unreached += d.unreached.length;
      }
      (sent ? toast.success : toast.info)([sent && `Reminder sent for ${sent} student${sent === 1 ? "" : "s"}`, recent && `${recent} already had one today`,
        unreached && `${unreached} could not be reached (no app), please call`].filter(Boolean).join(". ") || "Nothing to pay any more");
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
          <p className="text-xs text-slate-500">Total collected, less refunds</p>
          <p className="text-2xl font-semibold text-slate-900"><Figures value={rupees(data?.total ?? 0)} /></p>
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
                  <td className={`px-4 py-3 font-medium ${r.cancelled ? "line-through text-slate-400" : "text-indigo-700"}`}><button type="button">{r.receipt_no}</button></td>
                  <td className="px-4 py-3 text-slate-600">{niceDate(r.paid_on)}</td>
                  <td className="px-4 py-3 text-slate-900">{r.student_name} <span className="text-slate-500">· {r.class_name}{r.section_name ? `-${r.section_name}` : ""}</span></td>
                  <td className="px-4 py-3 text-slate-600">{MODE[r.mode] || r.mode}{r.reference ? ` · ${r.reference}` : ""}{r.cancelled ? " · cancelled" : ""}</td>
                  <td className="px-4 py-3 text-slate-600">{r.collected_by || "—"}</td>
                  <td className={`px-4 py-3 text-right font-semibold ${r.cancelled ? "line-through text-slate-400" : r.amount < 0 ? "text-red-700" : "text-slate-900"}`}>{rupees(r.amount)}</td>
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
  const [fixDues, setFixDues] = useState(false);
  const [whole, setWhole] = useState(true);
  const [fromMonth, setFromMonth] = useState("");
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

  // Months of the session, "2026-04" … "2027-03"
  const months: string[] = [];
  for (let m = setup.year.start_date?.slice(0, 7); m && m <= setup.year.end_date?.slice(0, 7) && months.length < 14;) {
    months.push(m);
    const [y, n] = m.split("-").map(Number);
    m = n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, "0")}`;
  }
  const first = fromMonth || (months.includes(todayISO().slice(0, 7)) ? todayISO().slice(0, 7) : months[0] || "");
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* 1. Fee types */}
      <section className={`${card} p-5`}>
        <h3 className="font-semibold text-slate-900">1. Fee types</h3>
        <p className="text-sm text-slate-500 mt-0.5">For example Tuition fee, Exam fee. Bus fare is not needed here: it comes from each stop on the Transport page.</p>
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
          <label className="text-sm text-slate-700 font-medium space-y-1.5">Amount ₹<input className={`${input} w-full`} inputMode="decimal" value={amount} onChange={(e) => setAmount(money(e.target.value))} /></label>
          <label className="text-sm text-slate-700 font-medium space-y-1.5">Due day (1-28)<input className={`${input} w-full`} inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value.replace(/[^0-9]/g, ""))} /></label>
          <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2"><input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={fixDues} onChange={(e) => setFixDues(e.target.checked)} />Also change unpaid dues after today to this amount</label>
          <button type="button" className={`${btnPrimary} self-end`} disabled={!amtHead || !amtClasses.length || !amount || busy === "amt"}
            onClick={() => run("amt", async () => (await api.post("/fees/structures", { fee_head_id: amtHead, class_ids: amtClasses, amount: Number(amount), due_day: dueDay ? Number(dueDay) : null, update_dues: fixDues })).data.message)}>
            Save
          </button>
        </div>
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
                      {s.class_name}: <b className="text-slate-900">{rupees(s.amount)}</b>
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

      <LateFine setup={setup} busy={!!busy} run={run} />

      {/* 4. Create dues */}
      <section className={`${card} p-5 lg:col-span-2`}>
        <h3 className="font-semibold text-slate-900">4. Create dues</h3>
        <p className="text-sm text-slate-500 mt-0.5">
          Adds the fees to every active student of the chosen classes, less their concessions. Doing it again adds only what is missing. A student added later with Add student gets the dues already made here by itself, from the month of admission; students from an Excel file and new bus riders need Create dues again.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={chip(whole)} aria-pressed={whole} onClick={() => setWhole(true)}>Whole session</button>
          <button type="button" className={chip(!whole)} aria-pressed={!whole} onClick={() => setWhole(false)}>One due date</button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {whole ? (
            <label className="text-sm text-slate-700 font-medium space-y-1.5 sm:col-span-2">From month
              <select className={`${input} w-full`} value={first} onChange={(e) => setFromMonth(e.target.value)}>
                {months.map((m) => <option key={m} value={m}>{new Date(m + "-01T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</option>)}
              </select>
            </label>
          ) : <>
          <label className="text-sm text-slate-700 font-medium space-y-1.5">Due date<input type="date" className={`${input} w-full`} value={genDate} onChange={(e) => setGenDate(e.target.value)} /></label>
          <label className="text-sm text-slate-700 font-medium space-y-1.5">Name for parents<input className={`${input} w-full`} placeholder="e.g. April 2026" value={genLabel} maxLength={100} onChange={(e) => setGenLabel(e.target.value)} /></label>
          </>}
          <div className="flex items-end">
            <button type="button" className={`${btnPrimary} w-full`} disabled={busy === "gen" || (whole ? !first : !genDate)}
              onClick={() => {
                const who = genClasses.length ? `${genClasses.length} class(es)` : "ALL classes";
                const what = genHeads.length ? `${genHeads.length} fee type(s)` : "all fee types";
                if (!confirm(`Create dues for ${who}, ${what}, ${whole ? `every month from ${new Date(first + "-01T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" })} to the end of the session` : `due ${niceDate(genDate)}`}?`)) return;
                run("gen", async () => (await api.post("/fees/generate", { ...(whole ? { whole_year: true, from_month: first } : { due_date: genDate, label: genLabel }), class_ids: genClasses, fee_head_ids: genHeads })).data.message);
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
          {setup.bus_students ? <button type="button" className={chip(genHeads.includes("bus"))} onClick={() => toggle(genHeads, setGenHeads, "bus")}>Bus fare ({setup.bus_students} students)</button> : null}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {whole ? "Each due falls on the fee's due day. Parents see and are reminded only of dues till the current month. " : ""}
          Made by mistake?{" "}
          <button type="button" className="font-medium text-red-700 hover:underline" disabled={!!busy}
            onClick={() => confirm(`Remove all unpaid dues after today for ${genClasses.length ? `${genClasses.length} class(es)` : "ALL classes"}, ${genHeads.length ? `${genHeads.length} fee type(s)` : "all fee types"}? Dues with a payment or a hand-given discount stay.`)
              && run("rml", async () => (await api.post("/fees/dues/remove-later", { class_ids: genClasses, fee_head_ids: genHeads })).data.message)}>
            Remove unpaid dues after today
          </button>
        </p>
      </section>
      <OldBalances />
      <ConcessionList />
    </div>
  );
}

// "Class 1 to Class 5, Class 8" for the picked classes, in the school's order
const classText = (all: ClassItem[], ids: string[]) => {
  if (all.length && all.every((c) => ids.includes(c.id))) return "All classes";
  const runs: ClassItem[][] = [];
  all.forEach((c, i) => {
    if (!ids.includes(c.id)) return;
    if (i && ids.includes(all[i - 1].id)) runs[runs.length - 1].push(c);
    else runs.push([c]);
  });
  return runs.map((r) => (r.length > 2 ? `${r[0].name} to ${r[r.length - 1].name}` : r.map((c) => c.name).join(", "))).join(", ");
};
const NO_FINE = { fees: [] as string[], span: "all" as "all" | "range" | "pick", classes: [] as string[], amount: "", daily: false, max: "", from: todayISO() as string | null, reset: false };
type FineRule = { fee: string; name: string; fine: Fine; classes: string[] };

function Choice({ on, title, text, onClick }: { on: boolean; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${on ? "border-indigo-600 bg-indigo-50" : "border-slate-300 bg-white hover:bg-slate-50"}`}>
      <span aria-hidden className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${on ? "border-indigo-600" : "border-slate-400"}`}>{on ? <span className="h-2 w-2 rounded-full bg-indigo-600" /> : null}</span>
      <span><span className="block text-sm font-semibold text-slate-900">{title}</span><span className="block text-sm text-slate-600">{text}</span></span>
    </button>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={title} className="flex gap-3">
      <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-600 text-sm font-semibold text-white">{n}</span>
      <div className="min-w-0 flex-1 space-y-3"><p className="pt-0.5 font-semibold text-slate-900">{title}</p>{children}</div>
    </div>
  );
}

// Which fee, which classes, how much: one setting per fee and class, so two fines never meet on one due
function LateFine({ setup, busy, run }: { setup: Setup; busy: boolean; run: (key: string, fn: () => Promise<string | void>) => Promise<void> }) {
  const [f, setF] = useState(NO_FINE);
  const [open, setOpen] = useState<"" | "new" | FineRule>("");
  const [stopping, setStopping] = useState("");
  const old = typeof open === "object" ? open : null;
  const own = setup.other_fines || [];
  const fees = [...setup.heads.map((h) => ({ id: h.id, name: h.name })), ...own.map((o) => ({ id: o.key, name: o.name }))];
  const isOwn = (id: string) => own.some((o) => o.key === id);
  const byClass = f.fees.some((x) => !isOwn(x));
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const range = (from: number, to: number) => setF({ ...f, classes: setup.classes.slice(Math.min(from, to), Math.max(from, to) + 1).map((c) => c.id) });
  const at = f.classes.map((id) => setup.classes.findIndex((c) => c.id === id)).sort((a, b) => a - b);
  const classes = f.span === "all" ? setup.classes.map((c) => c.id) : f.classes;
  const amount = Number(f.amount) || 0, max = Number(f.max) || 0;
  const wrong = !f.fees.length ? "Step 1: choose a fee." : byClass && !classes.length ? "Step 2: choose the classes." : amount <= 0 ? "Step 3: enter the fine."
    : f.daily && max < amount ? "Step 3: enter where the fine stops. It can't be less than one day's fine." : "";
  const stopDay = Math.ceil(max / amount);
  const late = (n: number) => `${n} ${n === 1 ? "day" : "days"} late`;
  const preview = [["Paid on time", "No fine"], ...(f.daily
    ? [...[1, 5].filter((n) => n < stopDay).map((n) => [late(n), rupees(amount * n)]), [stopDay === 1 ? "Paid late" : `${stopDay} days late or more`, rupees(max)]]
    : [["Paid late", `${rupees(amount)} extra`]])];

  // One card per fee and equal fine
  const same = (x: Fine) => [x.late_fee, x.late_fee_daily, x.late_fee_max, x.late_fee_from].join("|");
  const rules: FineRule[] = [
    ...setup.heads.flatMap((h) => {
      const by = new Map<string, Structure[]>();
      setup.structures.filter((s) => s.fee_head_id === h.id && s.class_id && s.late_fee > 0).forEach((s) => by.set(same(s), [...(by.get(same(s)) || []), s]));
      return [...by.values()].map((l) => ({ fee: h.id, name: h.name, fine: l[0] as Fine, classes: l.map((s) => s.class_id as string) }));
    }),
    ...own.filter((o) => o.late_fee > 0).map((o) => ({ fee: o.key, name: o.name, fine: o as Fine, classes: [] as string[] })),
  ];
  const free = fees.filter((x) => !rules.some((r) => r.fee === x.id)).map((x) => x.name);
  const keyOf = (r: FineRule) => r.fee + same(r.fine);
  const where = (r: FineRule) => (r.classes.length ? classText(setup.classes, r.classes) : "All classes");
  const replaces = !old && rules.filter((r) => f.fees.includes(r.fee) && (!r.classes.length || r.classes.some((c) => classes.includes(c))));

  const add = () => { setStopping(""); setF({ ...NO_FINE, from: todayISO() }); setOpen("new"); };
  const edit = (r: FineRule) => {
    const all = setup.classes.every((c) => r.classes.includes(c.id));
    const ix = r.classes.map((id) => setup.classes.findIndex((c) => c.id === id)).sort((a, b) => a - b);
    setStopping("");
    setF({ fees: [r.fee], span: all ? "all" : ix[ix.length - 1] - ix[0] === ix.length - 1 ? "range" : "pick", classes: r.classes, amount: String(r.fine.late_fee), daily: r.fine.late_fee_daily,
      max: r.fine.late_fee_daily ? String(r.fine.late_fee_max) : "", from: r.fine.late_fee_from, reset: true });
    setOpen(r);
  };
  const save = () => run("fine", async () => {
    const res = await api.post("/fees/late-fine", { fees: f.fees, class_ids: byClass ? classes : [], late_fee: amount, daily: f.daily, max: f.daily ? max : null, from: f.from, reset: f.reset,
      off_class_ids: old ? old.classes.filter((c) => !classes.includes(c)) : [] });
    setOpen("");
    return res.data.message;
  });
  const stop = (r: FineRule, reset: boolean) => run("fine", async () => {
    const res = await api.post("/fees/late-fine", { fees: [r.fee], class_ids: r.classes, late_fee: 0, reset });
    setStopping("");
    return res.data.message;
  });

  return (
    <section className={`${card} p-5 lg:col-span-2`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">3. Late fine</h3>
          <p className="text-sm text-slate-500 mt-0.5">Extra money a student pays when a fee is not paid by its due date. The system adds it by itself.</p>
        </div>
        {!open ? <button type="button" className={btnPrimary} onClick={add}><Plus className="w-4 h-4" />Add late fine</button> : null}
      </div>

      {!open ? (
        <>
          <ul className="mt-4 space-y-3">
            {rules.map((r) => (
              <li key={keyOf(r)} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{r.name} <span className="font-normal text-slate-500">· {where(r)}</span></p>
                    <p className="mt-0.5 text-sm text-slate-700">
                      {r.fine.late_fee_daily ? <><b>{rupees(r.fine.late_fee)}</b> for every late day, up to {rupees(r.fine.late_fee_max)}</> : <><b>{rupees(r.fine.late_fee)}</b> one time, if paid late</>}
                      {r.fine.late_fee_from ? <span className="text-slate-500"> · late days count from {niceDate(r.fine.late_fee_from)}</span> : null}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className={btnSecondary} aria-label={`Change the fine on ${r.name}`} disabled={busy} onClick={() => edit(r)}>Change</button>
                    <button type="button" className={`${btnSecondary} !text-red-700`} aria-label={`Turn off the fine on ${r.name}`} aria-expanded={stopping === keyOf(r)} disabled={busy} onClick={() => setStopping(stopping === keyOf(r) ? "" : keyOf(r))}>Turn off</button>
                  </div>
                </div>
                {stopping === keyOf(r) ? (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3">
                    <p className="text-sm font-medium text-slate-900">No new fine will be added. What about fines students already have?</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" className={btnSecondary} disabled={busy} onClick={() => stop(r, false)}>Turn off, keep those fines</button>
                      <button type="button" className={btnSecondary} disabled={busy} onClick={() => stop(r, true)}>Turn off and remove unpaid fines</button>
                      <button type="button" className="px-3 text-sm font-medium text-slate-600 hover:text-slate-900" onClick={() => setStopping("")}>Cancel</button>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {!rules.length ? <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">No late fine yet. Students pay nothing extra for paying late.</p>
            : free.length ? <p className="mt-3 text-sm text-slate-500">No late fine on: {free.join(", ")}.</p> : null}
        </>
      ) : (
        <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-7">
            <Step n={1} title={old ? "Fee" : "Which fee should have a late fine?"}>
              {old ? <p className="text-sm text-slate-700">{old.name}</p> : (
                <div className="flex flex-wrap gap-2">
                  {fees.map((x) => <button key={x.id} type="button" aria-pressed={f.fees.includes(x.id)} className={chip(f.fees.includes(x.id))} onClick={() => setF({ ...f, fees: flip(f.fees, x.id) })}>{x.name}</button>)}
                </div>
              )}
            </Step>

            <Step n={2} title="For which classes?">
              {f.fees.length && !byClass ? <p className="text-sm text-slate-600">All classes. {own.map((o) => o.name).join(", ")} always have the same fine for the whole school.</p> : (
                <>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Choice on={f.span === "all"} title="All classes" text="The whole school" onClick={() => setF({ ...f, span: "all" })} />
                    <Choice on={f.span === "range"} title="From one class to another" text="Like Class 1 to Class 5" onClick={() => setF({ ...f, span: "range", classes: [] })} />
                    <Choice on={f.span === "pick"} title="Only some classes" text="Choose one by one" onClick={() => setF({ ...f, span: "pick", classes: [] })} />
                  </div>
                  {f.span === "range" ? (
                    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                      From
                      <select className={input} aria-label="From class" value={at.length ? at[0] : ""} onChange={(e) => range(Number(e.target.value), at.length ? at[at.length - 1] : Number(e.target.value))}>
                        <option value="" disabled>Class</option>{setup.classes.map((c, i) => <option key={c.id} value={i}>{c.name}</option>)}
                      </select>
                      to
                      <select className={input} aria-label="To class" value={at.length ? at[at.length - 1] : ""} onChange={(e) => range(at.length ? at[0] : Number(e.target.value), Number(e.target.value))}>
                        <option value="" disabled>Class</option>{setup.classes.map((c, i) => <option key={c.id} value={i}>{c.name}</option>)}
                      </select>
                    </div>
                  ) : f.span === "pick" ? (
                    <div className="flex flex-wrap gap-2">
                      {setup.classes.map((c) => <button key={c.id} type="button" aria-pressed={f.classes.includes(c.id)} className={chip(f.classes.includes(c.id))} onClick={() => setF({ ...f, classes: flip(f.classes, c.id) })}>{c.name}</button>)}
                    </div>
                  ) : null}
                  {f.fees.some(isOwn) ? <p className="text-sm text-slate-600">{own.filter((o) => f.fees.includes(o.key)).map((o) => o.name).join(", ")}: always the whole school.</p> : null}
                </>
              )}
            </Step>

            <Step n={3} title="How much is the fine?">
              <div className="grid gap-2 sm:grid-cols-2">
                <Choice on={!f.daily} title="One time" text="Same fine, 1 day late or 1 month late" onClick={() => setF({ ...f, daily: false })} />
                <Choice on={f.daily} title="Every day" text="Goes up each day until the fee is paid" onClick={() => setF({ ...f, daily: true })} />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className={field}>{f.daily ? "Fine for each day ₹" : "Fine ₹"}<input className={`${input} block w-36`} inputMode="decimal" placeholder={f.daily ? "10" : "50"} value={f.amount} onChange={(e) => setF({ ...f, amount: money(e.target.value) })} /></label>
                {f.daily ? <label className={field}>Stop when it reaches ₹<input className={`${input} block w-36`} inputMode="decimal" placeholder="200" value={f.max} onChange={(e) => setF({ ...f, max: money(e.target.value) })} /></label> : null}
              </div>
            </Step>

            {old ? (
              <Step n={4} title="What about fines students already have?">
                <div className="grid gap-2 sm:grid-cols-2">
                  <Choice on={f.reset} title="Change them too" text="Unpaid fines become what you set here" onClick={() => setF({ ...f, reset: true })} />
                  <Choice on={!f.reset} title="Never make them less" text="They stay, or go up if the new fine is more" onClick={() => setF({ ...f, reset: false })} />
                </div>
              </Step>
            ) : (
              <Step n={4} title="What about students who are late already?">
                <div className="grid gap-2 sm:grid-cols-2">
                  <Choice on={f.from !== null} title="Start fresh from today" text="Old late days are not counted. The fine comes from tomorrow if still unpaid" onClick={() => setF({ ...f, from: todayISO() })} />
                  <Choice on={f.from === null} title="Count old late days" text="They get the fine as soon as you save" onClick={() => setF({ ...f, from: null })} />
                </div>
              </Step>
            )}
          </div>

          <aside className="xl:self-start rounded-xl bg-slate-50 p-4 xl:sticky xl:top-20">
            <p className="font-semibold text-slate-900">What will happen</p>
            {wrong ? <p className="mt-2 text-sm text-slate-600">{wrong}</p> : (
              <div aria-live="polite">
                <ul className="mt-2 space-y-1 text-sm text-slate-700">
                  {f.fees.map((id) => <li key={id}><b className="font-semibold text-slate-900">{fees.find((x) => x.id === id)?.name}</b>: {isOwn(id) ? "All classes" : classText(setup.classes, classes)}</li>)}
                </ul>
                <dl className="mt-3 divide-y divide-slate-200 text-sm">
                  {preview.map(([d, v]) => (
                    <div key={d} className="flex justify-between gap-3 py-2"><dt className="text-slate-600">{d}</dt><dd className="font-semibold tabular-nums text-slate-900">{v}</dd></div>
                  ))}
                </dl>
                <p className="mt-2 text-sm text-slate-600">{f.daily ? `${rupees(amount)} is added each day after the due date. It stops at ${rupees(max)}.` : "Added once to the fee, the day after its due date."}</p>
                {replaces && replaces.length ? <p className="mt-2 text-sm text-amber-800">Takes the place of the fine now on {replaces.map((r) => `${r.name} (${where(r)})`).join(", ")}.</p> : null}
              </div>
            )}
            <div className="mt-4 flex gap-2">
              <button type="button" className={`${btnPrimary} flex-1`} disabled={!!wrong || busy} onClick={save}>{old ? "Save changes" : "Save late fine"}</button>
              <button type="button" className={btnSecondary} onClick={() => setOpen("")}>Cancel</button>
            </div>
          </aside>
        </div>
      )}

      <details className="mt-4 text-sm text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-700">Good to know</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>A student with three late dues gets three fines, one on each.</li>
          <li>A due made after its due date counts from the day it was made.</li>
          <li>To let one student off, give a discount on that due in Collect fee. An every day fine still goes up until the due is paid or waived.</li>
          <li>When you set the amount of a new class later, add that class here too.</li>
        </ul>
      </details>
    </section>
  );
}

function OldBalances() {
  const [due, setDue] = useState(todayISO());
  return (
    <details className={`${card} p-5 lg:col-span-2`}>
      <summary className="font-semibold text-slate-900 cursor-pointer">Old balances from your earlier software or register</summary>
      <p className="text-sm text-slate-500 mt-2 mb-4">
        One amount per student, found by admission number. It becomes a due called &quot;Old balance&quot;: you can collect it here and parents see it like any other fee. Each student can have it once. Wrong amount? Delete that due on the student in Collect fee, then add it again.
      </p>
      <FileImport
        path={{ template: "/fees/old-dues/template", check: "/fees/old-dues/check", save: "/fees/old-dues" }}
        file="old_balance_template.csv"
        columns={[["admission_number", "Admission no."], ["student_name", "Student"], ["class_name", "Class"], ["old_balance", "Old balance (₹)"], ["note", "Note"]]}
        note={(c) => `Total old balance: ${rupees(c.total || 0)}`}
        extra={<label className="text-sm text-slate-700 font-medium">Due date<input type="date" className={`${input} w-full mt-1.5`} value={due} onChange={(e) => setDue(e.target.value)} /></label>}
        body={{ due_date: due }}
        save={(c) => `Add ${rupees(c.total || 0)} for ${c.rows.length} student${c.rows.length === 1 ? "" : "s"}`}
        onSaved={(n) => toast.success(`Old balance added for ${n} student${n === 1 ? "" : "s"}`)}
      />
    </details>
  );
}

function ConcessionList() {
  const [rows, setRows] = useState<Concession[]>([]);
  useEffect(() => { api.get("/fees/concessions").then((r) => setRows(r.data.data.items)).catch((e) => toast.error(err(e, "Could not load concessions"))); }, []);
  return (
    <section className={`${card} p-5 lg:col-span-2`}>
      <h3 className="font-semibold text-slate-900">Concessions ({rows.length})</h3>
      <p className="text-sm text-slate-500 mt-0.5">Add or stop one in Collect fee, on the student.</p>
      {rows.length ? (
        <div className="mt-3 max-h-80 overflow-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide"><tr>{["Student", "Class", "Type", "Off", "On", "Note"].map((h) => <th key={h} className="text-left font-medium px-3 py-2.5">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((c) => (
                <tr key={c.id} className="text-slate-600">
                  <td className="px-3 py-2.5 font-medium text-slate-900">{c.student_name}<span className="block text-xs font-normal text-slate-500">{c.admission_number}</span></td>
                  <td className="px-3 py-2.5">{where(c)}</td><td className="px-3 py-2.5">{c.kind}</td><td className="px-3 py-2.5">{off(c)}</td><td className="px-3 py-2.5">{c.fee_name}</td><td className="px-3 py-2.5">{c.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

// ═════════════════ RECEIPT ═════════════════
function ReceiptModal({ receipt, onClose, onChanged }: { receipt: ReceiptFull; onClose: () => void; onChanged: () => void }) {
  const [r, setR] = useState(receipt);
  useEffect(() => setR(receipt), [receipt]);

  const print = () => {
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
    const rows = r.items.map((i) => `<tr><td>${esc(i.fee_name)}${i.label ? " · " + esc(i.label) : ""}</td><td class="r">${rupees(i.amount)}</td></tr>`).join("");
    void printPaper(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.receipt_no)}</title><style>
      body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:32px} h1{font-size:20px;margin:0} .muted{color:#64748b;font-size:12px}
      .head{display:flex;align-items:center;gap:14px} .head img{height:56px;max-width:90px;object-fit:contain}
      .row{display:flex;justify-content:space-between;margin-top:16px;font-size:13px} table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}
      td,th{border-bottom:1px solid #e2e8f0;padding:8px 4px;text-align:left} .r{text-align:right} .total td{font-weight:700;border-bottom:2px solid #0f172a}
      .stamp{color:#b91c1c;border:2px solid #b91c1c;display:inline-block;padding:4px 10px;font-weight:700;margin-top:12px} .sign{margin-top:48px;text-align:right;font-size:12px}
    </style></head><body>
      <div class="head">${r.school.logo_url ? `<img src="${esc(new URL(r.school.logo_url, api.defaults.baseURL).href)}" alt="">` : ""}<div><h1>${esc(r.school.name)}</h1><div class="muted">${esc(r.school.address)}${r.school.phone ? " · " + esc(r.school.phone) : ""}</div></div></div>
      <div class="row"><b>${SLIP[r.kind]} ${esc(r.receipt_no)}</b><span>${niceDate(r.paid_on)}</span></div>
      <div class="row"><span>${esc(r.student.name)} · ${esc(r.student.class_name)}${r.student.section_name ? "-" + esc(r.student.section_name) : ""}</span><span>Adm. no ${esc(r.student.admission_number || "—")}</span></div>
      <table><thead><tr><th>Fee</th><th class="r">Amount</th></tr></thead><tbody>${rows}<tr class="total"><td>Total</td><td class="r">${rupees(r.total)}</td></tr></tbody></table>
      <div class="row"><span>${r.kind === "refund" ? "Paid back by" : "Paid by"} ${esc(MODE[r.mode] || r.mode)}${r.reference ? " · " + esc(r.reference) : ""}</span><span>${r.kind === "payment" ? "Received by" : "Entered by"} ${esc(r.collected_by || "")}</span></div>
      ${r.kind === "refund" && r.notes ? `<div class="row"><span>Reason: ${esc(r.notes)}</span></div>` : ""}
      ${r.cancelled ? '<div class="stamp">CANCELLED</div>' : ""}
      <div class="sign">Signature</div></body></html>`, { party: r.kind === "payment" && !r.cancelled });
  };

  const cancel = async () => {
    const reason = prompt(r.kind === "refund" ? "Why cancel this refund? The money counts as paid again." : "Why cancel this receipt? The money goes back onto the student's dues.");
    if (!reason?.trim()) return;
    try {
      await api.post(`/fees/receipts/${encodeURIComponent(r.receipt_no)}/cancel`, { reason });
      toast.success("Cancelled");
      setR({ ...r, cancelled: true });
      onChanged();
    } catch (e) {
      toast.error(err(e, "Could not cancel receipt"));
    }
  };

  const box = useModal(onClose);
  return (
    <div ref={box} className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={`Receipt ${r.receipt_no}`} onClick={onClose}>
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
            <span className="font-semibold text-slate-900">{SLIP[r.kind]} {r.receipt_no}</span>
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
            {r.kind === "refund" ? "Paid back by" : "Paid by"} {MODE[r.mode] || r.mode}{r.reference ? ` · ${r.reference}` : ""} · {r.kind === "payment" ? "Received by" : "Entered by"} {r.collected_by || "—"}
            {r.kind === "refund" && r.notes ? <span className="block">Reason: {r.notes}</span> : null}
          </p>
          {r.cancelled ? <p className="mt-3 inline-block rounded-md bg-red-50 text-red-700 ring-1 ring-red-200 px-2.5 py-1 text-xs font-semibold">Cancelled</p> : null}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 p-4">
          {!r.cancelled ? <button type="button" className={btnSecondary} onClick={cancel}><Ban className="w-4 h-4" />{r.kind === "payment" ? "Cancel receipt" : "Cancel this entry"}</button> : null}
          <button type="button" className={btnPrimary} onClick={print}><Printer className="w-4 h-4" />Print</button>
        </div>
      </div>
    </div>
  );
}
