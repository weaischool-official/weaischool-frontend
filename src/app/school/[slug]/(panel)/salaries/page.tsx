"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Ban, Banknote, HandCoins, Loader2, Printer, Save, Settings2, Users, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { StatCard } from "@/components/shared/StatCard";

// ─── Types (shapes from backend /salaries in routers/salary_desk.py, slips from /expenses/{id}) ───
interface StaffRow {
  id: string; name: string; employee_id: string; designation: string; group: "teacher" | "other"; monthly: number | null; status: string;
  absent: number; marked_days: number; unpaid_leave: number; advance_left: number;
  cut: { days: number; amount: number | null; reason: string } | null; // what the school's rule cuts; null = rule off
  paid: { id: string; voucher_no: string; amount: number; paid_on: string } | null;
}
interface Group { paid: number; paid_count: number; pending: number; pending_count: number }
interface MonthData { month: string; days_in_month: number; staff: StaffRow[]; totals: { teacher: Group; other: Group }; advance_left: number; cut_rule: Rule }
interface Rule { on: boolean; free_days: number; beyond: "extra" | "all"; half: boolean; unpaid: boolean; day: "30" | "month" | "26" }
interface Asked { staff_id: string; name: string; month: string; asked_on: string } // asked in the app, still not paid
interface Slip {
  id: string; voucher_no: string; kind: string; category: string; amount: number; paid_on: string; mode: string; reference: string; paid_to: string; note: string;
  entered_by: string; cancelled: boolean; cancel_reason: string; cancelled_by: string; cancelled_on: string | null;
  staff?: { id: string; name: string; employee_id: string; designation: string; group: string; advance_left: number };
  salary?: { month: string; base: number; extra: number; deduction: number; deduction_reason: string; advance_cut: number };
  school: { name: string; address: string; phone: string };
}
interface Advances {
  staff: { staff_id: string; name: string; given: number; cut: number; left: number }[]; left: number;
  history: { id: string; voucher_no: string; kind: string; date: string; amount: number; month: string | null; cancelled: boolean; name: string; by: string }[];
}

const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", cheque: "Cheque", bank_transfer: "Bank transfer", dd: "Demand draft" };
const rupees = (n: number) => "₹" + (n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const niceDate = (d?: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const niceMonth = (m: string) => new Date(m + "-01T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const err = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const input = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const btnSmall = "inline-flex items-center justify-center h-8 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 text-xs font-medium text-white";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const label = "text-sm text-slate-700 font-medium space-y-1.5 min-w-0";

export default function SalaryPage() {
  const [tab, setTab] = useState<"month" | "advances" | "setup">("month");
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [showLeft, setShowLeft] = useState(false);
  const [data, setData] = useState<MonthData | null>(null);
  const [paying, setPaying] = useState<StaffRow | null>(null);
  const [giving, setGiving] = useState(false);
  const [slip, setSlip] = useState<Slip | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [asked, setAsked] = useState<Asked[]>([]);

  useEffect(() => {
    api.get("/salaries/requests").then((r) => setAsked(r.data.data)).catch((e) => toast.error(err(e, "Could not load salary requests")));
  }, [reloadKey]);

  useEffect(() => {
    let stale = false;
    setData(null);
    api.get("/salaries", { params: { month, show_left: showLeft } })
      .then((r) => { if (!stale) setData(r.data.data); })
      .catch((e) => { if (!stale) toast.error(err(e, "Could not load salaries")); });
    return () => { stale = true; };
  }, [month, showLeft, reloadKey]);

  const changed = () => setReloadKey((k) => k + 1);
  const openSlip = useCallback(async (id: string) => {
    try {
      setSlip((await api.get(`/expenses/${id}`)).data.data);
    } catch (e) {
      toast.error(err(e, "Could not open the slip"));
    }
  }, []);
  const t = data?.totals;
  const tabs = [
    { key: "month" as const, label: "Salaries", icon: Users },
    { key: "advances" as const, label: "Advances", icon: HandCoins },
    { key: "setup" as const, label: "Salary setup", icon: Settings2 },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><Banknote className="w-6 h-6" />Salary</h1>
          <p className="text-sm text-slate-500 mt-1">Pay teachers and other staff, give advances, print salary slips</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className={label}>Month<input type="month" className={`${input} w-full`} value={month} max={todayISO().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
          <button type="button" className={btnSecondary} onClick={() => setGiving(true)}><HandCoins className="w-4 h-4" />Give advance</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Salary paid" value={rupees((t?.teacher.paid ?? 0) + (t?.other.paid ?? 0))} subtitle={data ? niceMonth(data.month) : ""} icon={Banknote} />
        <StatCard title="Still to pay" value={rupees((t?.teacher.pending ?? 0) + (t?.other.pending ?? 0))} subtitle={`${(t?.teacher.pending_count ?? 0) + (t?.other.pending_count ?? 0)} staff not paid`} icon={Wallet} />
        <StatCard title="Teachers" value={rupees(t?.teacher.paid ?? 0)} subtitle={`${t?.teacher.paid_count ?? 0} paid · ${t?.teacher.pending_count ?? 0} left`} icon={Users} />
        <StatCard title="Advance not cut yet" value={rupees(data?.advance_left ?? 0)} icon={HandCoins} />
      </div>

      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto overflow-y-hidden" role="tablist">
        {tabs.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${tab === x.key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            <x.icon className="w-4 h-4" />{x.label}
          </button>
        ))}
      </div>

      {tab === "month" ? (
        <>
          {asked.length ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <h2 className="text-sm font-semibold text-amber-900">Salary requests ({asked.length})</h2>
              <p className="text-xs text-amber-800 mt-0.5">Asked from the teacher app. A request goes away when that month is paid.</p>
              <ul className="mt-3 space-y-2">
                {asked.map((a) => (
                  <li key={a.staff_id + a.month} className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-900">
                    <span><b className="font-medium">{a.name}</b> · {niceMonth(a.month)} <span className="text-xs text-slate-600">· asked on {niceDate(a.asked_on)}</span></span>
                    {a.month === month ? <span className="text-xs text-slate-600">Press Pay in the list below</span>
                      : <button type="button" className={btnSmall} onClick={() => setMonth(a.month)}>Open {niceMonth(a.month)}</button>}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={showLeft} onChange={(e) => setShowLeft(e.target.checked)} />Also show staff who left (to pay a last salary)</label>
          {!data ? <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mx-auto" /> : (["teacher", "other"] as const).map((g) => (
            <GroupTable key={g} title={g === "teacher" ? "Teachers" : "Other staff"} total={data.totals[g]} rows={data.staff.filter((s) => s.group === g)}
              days={data.days_in_month} asked={new Map(asked.filter((a) => a.month === data.month).map((a) => [a.staff_id, a.asked_on]))} onPay={setPaying} onOpen={openSlip} />
          ))}
        </>
      ) : tab === "advances" ? (
        <AdvancesTab reloadKey={reloadKey} onOpen={openSlip} />
      ) : (
        <div className="space-y-4">
          {data ? <CutRuleCard key={reloadKey} rule={data.cut_rule} onSaved={changed} /> : <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mx-auto" />}
          <SetupTab onSaved={changed} />
        </div>
      )}

      {paying && data ? <PayModal s={paying} month={data.month} days={data.days_in_month} onClose={() => setPaying(null)} onSaved={(v) => { setPaying(null); setSlip(v); changed(); }} /> : null}
      {giving ? <AdvanceModal staff={data?.staff || []} onClose={() => setGiving(false)} onSaved={(v) => { setGiving(false); setSlip(v); changed(); }} /> : null}
      {slip ? <SlipModal v={slip} onClose={() => setSlip(null)} onCancelled={(v) => { setSlip(v); changed(); }} /> : null}
    </div>
  );
}

function GroupTable({ title, total, rows, days, asked, onPay, onOpen }: { title: string; total: Group; rows: StaffRow[]; days: number; asked: Map<string, string>; onPay: (s: StaffRow) => void; onOpen: (id: string) => void }) {
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-100">
        <h2 className="text-sm font-semibold text-slate-900">{title} <span className="text-slate-500 font-normal">({rows.length})</span></h2>
        <p className="text-xs text-slate-600">Paid <b>{rupees(total.paid)}</b> · Still to pay <b>{rupees(total.pending)}</b></p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[720px] whitespace-nowrap">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left font-medium px-4 py-2.5">Name</th>
              <th className="text-right font-medium px-4 py-2.5">Monthly</th>
              <th className="text-left font-medium px-4 py-2.5">Absent</th>
              <th className="text-right font-medium px-4 py-2.5">Advance left</th>
              <th className="text-right font-medium px-4 py-2.5">Salary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-slate-500">No staff here.</td></tr> : rows.map((s) => {
              const off = s.absent + s.unpaid_leave;
              return (
                <tr key={s.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{s.name}{s.status !== "active" ? <span className="ml-2 text-xs text-slate-500">({s.status.replace("_", " ")})</span> : null}</p>
                    <p className="text-xs text-slate-500">{[s.designation, s.employee_id].filter(Boolean).join(" · ")}</p>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-900">{s.monthly != null ? rupees(s.monthly) : <span className="text-amber-700 text-xs">Not set</span>}</td>
                  <td className="px-4 py-3 text-slate-600 text-xs">
                    {off ? <span className="text-amber-800">{off} day{off === 1 ? "" : "s"}{s.unpaid_leave ? ` (${s.unpaid_leave} unpaid leave)` : ""}</span> : "0"}
                    <span className="text-slate-400"> · {s.marked_days}/{days} marked</span>
                    {s.cut && off && !s.paid ? <p className={s.cut.days ? "text-rose-700" : "text-emerald-700"}>{!s.cut.days ? "Nothing cut" : s.cut.amount != null ? `Cut ${rupees(s.cut.amount)}` : `Cut ${s.cut.days} day${s.cut.days === 1 ? "" : "s"}`}</p> : null}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">{s.advance_left ? rupees(s.advance_left) : "—"}</td>
                  <td className="px-4 py-3 text-right">
                    {s.paid ? (
                      <button type="button" className="text-emerald-700 font-medium hover:underline" onClick={() => onOpen(s.paid!.id)}>
                        Paid {rupees(s.paid.amount)} <span className="text-xs text-slate-500">· {niceDate(s.paid.paid_on)}</span>
                      </button>
                    ) : (
                      <>
                        {asked.has(s.id) ? <span className="mr-2 rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-900">Asked on {niceDate(asked.get(s.id))}</span> : null}
                        <button type="button" className={btnSmall} onClick={() => onPay(s)}>Pay</button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 px-6 pt-5">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function PayFields({ f, set }: { f: { paid_on: string; mode: string; reference: string; note: string }; set: (k: "paid_on" | "mode" | "reference" | "note", v: string) => void }) {
  return (
    <>
      <label className={label}>Date<input required type="date" max={todayISO()} className={`${input} w-full`} value={f.paid_on} onChange={(e) => set("paid_on", e.target.value)} /></label>
      <label className={label}>Paid by
        <select className={`${input} w-full`} value={f.mode} onChange={(e) => set("mode", e.target.value)}>{Object.entries(MODE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </label>
      {f.mode !== "cash" ? <label className={label}>Transaction / cheque no<input required maxLength={100} className={`${input} w-full`} value={f.reference} onChange={(e) => set("reference", e.target.value)} /></label> : null}
      <label className={`${label} sm:col-span-2`}>Note (optional)<input maxLength={500} className={`${input} w-full`} value={f.note} onChange={(e) => set("note", e.target.value)} /></label>
    </>
  );
}

function PayModal({ s, month, days, onClose, onSaved }: { s: StaffRow; month: string; days: number; onClose: () => void; onSaved: (v: Slip) => void }) {
  const [f, setF] = useState({ base: s.monthly != null ? String(s.monthly) : "", extra: "", deduction: s.cut?.amount ? String(s.cut.amount) : "", deduction_reason: s.cut?.amount ? s.cut.reason : "", advance_cut: "", paid_on: todayISO(), mode: "cash", reference: "", note: "" });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const n = (v: string) => Number(v) || 0;
  const net = n(f.base) + n(f.extra) - n(f.deduction) - n(f.advance_cut);
  const off = s.absent + s.unpaid_leave;
  const suggest = s.monthly ? Math.round((s.monthly / 30) * off) : 0; // plan: monthly ÷ 30 per day

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post("/salaries/pay", { staff_id: s.id, month, ...f, reference: f.mode === "cash" ? "" : f.reference });
      toast.success(`Salary paid · ${res.data.data.voucher_no}`);
      onSaved(res.data.data);
    } catch (x) {
      toast.error(err(x, "Could not pay the salary"));
      setSaving(false);
    }
  };

  return (
    <Modal title={`Pay salary · ${s.name}`} onClose={onClose}>
      <form onSubmit={save}>
        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-500">{niceMonth(month)}{s.designation ? ` · ${s.designation}` : ""}</p>
          {off ? (
            <p className="rounded-md bg-amber-50 text-amber-900 ring-1 ring-amber-200 px-3 py-2 text-xs">
              {off} day{off === 1 ? "" : "s"} absent / unpaid leave ({s.marked_days} of {days} days marked).{" "}
              {!s.cut ? <>At ₹{s.monthly ? Math.round(s.monthly / 30) : 0} a day that is about {rupees(suggest)}.{" "}
              <button type="button" className="font-semibold underline" onClick={() => setF((x) => ({ ...x, deduction: String(suggest), deduction_reason: `${off} day${off === 1 ? "" : "s"} absent` }))}>Use this</button></>
                : !s.cut.days ? "By your rule nothing is cut."
                : s.cut.amount == null ? `By your rule ${s.cut.days} day${s.cut.days === 1 ? "" : "s"} are cut. The monthly salary is not set, so type the deduction yourself.`
                : `By your rule ${rupees(s.cut.amount)} is cut. You can change it below.`}
            </p>
          ) : null}
          <div className="grid sm:grid-cols-2 gap-4">
            <label className={label}>Monthly salary ₹<input required type="number" min="1" step="0.01" className={`${input} w-full`} value={f.base} onChange={(e) => set("base", e.target.value)} /></label>
            <label className={label}>Extra / bonus ₹<input type="number" min="0" step="0.01" className={`${input} w-full`} value={f.extra} onChange={(e) => set("extra", e.target.value)} /></label>
            <label className={label}>Deduction ₹<input type="number" min="0" step="0.01" className={`${input} w-full`} value={f.deduction} onChange={(e) => set("deduction", e.target.value)} /></label>
            <label className={label}>Why deducted{n(f.deduction) ? "" : " (if any)"}<input required={n(f.deduction) > 0} maxLength={300} className={`${input} w-full`} value={f.deduction_reason} onChange={(e) => set("deduction_reason", e.target.value)} /></label>
            {s.advance_left ? (
              <label className={`${label} sm:col-span-2`}>Cut from advance ₹ <span className="font-normal text-slate-500">({rupees(s.advance_left)} left)</span>
                <input type="number" min="0" max={s.advance_left} step="0.01" className={`${input} w-full`} value={f.advance_cut} onChange={(e) => set("advance_cut", e.target.value)} />
              </label>
            ) : null}
            <PayFields f={f} set={set} />
          </div>
          <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
            {rupees(n(f.base))} + {rupees(n(f.extra))} − {rupees(n(f.deduction))}{s.advance_left ? ` − ${rupees(n(f.advance_cut))} advance` : ""} =
            <span className="block text-xl font-semibold text-slate-900 mt-1">Pay now {rupees(net)}</span>
            {n(f.base) > 0 && net <= 0 ? <span className="block text-xs text-rose-700 mt-1">Nothing is left to pay, so there is no salary to save for this month. Lower the deduction if you want to pay something.</span> : null}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
          <button type="submit" className={btnPrimary} disabled={saving || net <= 0}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Pay salary</button>
        </div>
      </form>
    </Modal>
  );
}

function AdvanceModal({ staff, onClose, onSaved }: { staff: StaffRow[]; onClose: () => void; onSaved: (v: Slip) => void }) {
  const [f, setF] = useState({ staff_id: "", amount: "", paid_on: todayISO(), mode: "cash", reference: "", note: "" });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post("/salaries/advances", { ...f, reference: f.mode === "cash" ? "" : f.reference });
      toast.success(`Advance given · ${res.data.data.voucher_no}`);
      onSaved(res.data.data);
    } catch (x) {
      toast.error(err(x, "Could not save the advance"));
      setSaving(false);
    }
  };
  return (
    <Modal title="Give advance" onClose={onClose}>
      <form onSubmit={save}>
        <div className="p-6 grid sm:grid-cols-2 gap-4">
          <p className="sm:col-span-2 text-xs text-slate-500">It is written in Expenses now. When you pay a salary, you choose how much of it to cut.</p>
          <label className={`${label} sm:col-span-2`}>Staff
            <select required className={`${input} w-full`} value={f.staff_id} onChange={(e) => set("staff_id", e.target.value)}>
              <option value="">Choose</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.designation ? ` · ${s.designation}` : ""}{s.advance_left ? ` · ${rupees(s.advance_left)} already` : ""}</option>)}
            </select>
          </label>
          <label className={label}>Amount ₹<input required type="number" min="1" step="0.01" className={`${input} w-full`} value={f.amount} onChange={(e) => set("amount", e.target.value)} /></label>
          <PayFields f={f} set={set} />
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
          <button type="submit" className={btnPrimary} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Give advance</button>
        </div>
      </form>
    </Modal>
  );
}

function SlipModal({ v, onClose, onCancelled }: { v: Slip; onClose: () => void; onCancelled: (v: Slip) => void }) {
  const sal = v.salary;
  const rows: [string, string][] = sal ? [
    ["Monthly salary", rupees(sal.base)], ...(sal.extra ? [["Extra / bonus", "+ " + rupees(sal.extra)] as [string, string]] : []),
    ...(sal.deduction ? [[`Deduction${sal.deduction_reason ? ` (${sal.deduction_reason})` : ""}`, "− " + rupees(sal.deduction)] as [string, string]] : []),
    ...(sal.advance_cut ? [["Advance cut", "− " + rupees(sal.advance_cut)] as [string, string]] : []),
  ] : [];
  const title = sal ? `Salary slip · ${niceMonth(sal.month)}` : "Advance voucher";
  const payLine = (MODE[v.mode] || v.mode) + (v.reference ? ` · ${v.reference}` : "");

  const print = () => {
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) return toast.error("Allow pop-ups to print");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(v.voucher_no)}</title><style>
      body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:32px} h1{font-size:20px;margin:0} .muted{color:#64748b;font-size:12px}
      .row{display:flex;justify-content:space-between;margin-top:14px;font-size:13px} table{width:100%;border-collapse:collapse;margin-top:14px;font-size:13px}
      td{border-bottom:1px solid #e2e8f0;padding:8px 4px} td.r{text-align:right} .total td{font-weight:700;border-bottom:2px solid #0f172a}
      .stamp{color:#b91c1c;border:2px solid #b91c1c;display:inline-block;padding:4px 10px;font-weight:700;margin-top:12px} .sign{margin-top:56px}
    </style></head><body>
      <h1>${esc(v.school.name)}</h1><div class="muted">${esc(v.school.address)}${v.school.phone ? " · " + esc(v.school.phone) : ""}</div>
      <div class="row"><b>${esc(title)}</b><span>${esc(v.voucher_no)} · ${niceDate(v.paid_on)}</span></div>
      <div class="row"><span>${esc(v.staff?.name || v.paid_to)}${v.staff?.designation ? " · " + esc(v.staff.designation) : ""}${v.staff?.employee_id ? " · " + esc(v.staff.employee_id) : ""}</span></div>
      <table><tbody>${rows.map(([k, x]) => `<tr><td>${esc(k)}</td><td class="r">${x}</td></tr>`).join("")}
        <tr class="total"><td>${sal ? "Paid" : "Advance given"}</td><td class="r">${rupees(v.amount)}</td></tr></tbody></table>
      <div class="row"><span>Paid by: ${esc(payLine)}</span>${v.staff ? `<span>Advance still to cut: ${rupees(v.staff.advance_left)}</span>` : ""}</div>
      ${v.cancelled ? `<div class="stamp">CANCELLED</div><div class="muted">${esc(v.cancel_reason)}</div>` : ""}
      <div class="row sign"><span>Staff signature</span><span>Authorised signature</span></div>
      <script>window.onload=()=>{window.print()}<\/script></body></html>`);
    w.document.close();
  };

  const cancel = async () => {
    const reason = prompt(sal ? "Why cancel this salary? Any advance it cut becomes 'left' again." : "Why cancel this advance?");
    if (!reason?.trim()) return;
    try {
      const res = await api.post(`/expenses/${v.id}/cancel`, { reason });
      toast.success("Cancelled");
      onCancelled(res.data.data);
    } catch (e) {
      toast.error(err(e, "Could not cancel"));
    }
  };

  return (
    <Modal title={`${title} · ${v.voucher_no}`} onClose={onClose}>
      <div className="px-6 pb-6 pt-1">
        <p className="text-sm text-slate-500">{v.staff?.name || v.paid_to} · {niceDate(v.paid_on)} · {payLine}</p>
        <dl className="mt-3 divide-y divide-slate-100 text-sm">
          {rows.map(([k, x]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-slate-500 min-w-0 break-words">{k}</dt><dd className="text-slate-900 flex-shrink-0">{x}</dd></div>)}
          <div className="flex justify-between gap-4 py-2 font-semibold text-slate-900"><dt>{sal ? "Paid" : "Advance given"}</dt><dd>{rupees(v.amount)}</dd></div>
        </dl>
        {v.staff ? <p className="mt-2 text-xs text-slate-500">Advance still to cut: {rupees(v.staff.advance_left)} · Entered by {v.entered_by || "—"}</p> : null}
        {v.cancelled ? <p className="mt-3 rounded-md bg-red-50 text-red-700 ring-1 ring-red-200 px-2.5 py-1.5 text-xs break-words"><b>Cancelled</b> on {niceDate(v.cancelled_on)} by {v.cancelled_by || "—"}: {v.cancel_reason}</p> : null}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 p-4">
        {!v.cancelled ? <button type="button" className={btnSecondary} onClick={cancel}><Ban className="w-4 h-4" />Cancel</button> : null}
        <button type="button" className={btnPrimary} onClick={print}><Printer className="w-4 h-4" />Print</button>
      </div>
    </Modal>
  );
}

function AdvancesTab({ reloadKey, onOpen }: { reloadKey: number; onOpen: (id: string) => void }) {
  const [d, setD] = useState<Advances | null>(null);
  useEffect(() => {
    api.get("/salaries/advances").then((r) => setD(r.data.data)).catch((e) => toast.error(err(e, "Could not load advances")));
  }, [reloadKey]);
  if (!d) return <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mx-auto" />;
  return (
    <div className="grid xl:grid-cols-2 gap-6">
      <div className={`${card} overflow-x-auto`}>
        <h2 className="text-sm font-semibold text-slate-900 px-4 pt-4">Advance per staff <span className="font-normal text-slate-500">· {rupees(d.left)} not cut yet</span></h2>
        <table className="w-full text-sm whitespace-nowrap mt-2">
          <thead className="text-slate-500 text-xs uppercase tracking-wide"><tr><th className="text-left font-medium py-2 px-4">Name</th><th className="text-right font-medium py-2 px-4">Given</th><th className="text-right font-medium py-2 px-4">Cut</th><th className="text-right font-medium py-2 px-4">Left</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {d.staff.length === 0 ? <tr><td colSpan={4} className="py-8 text-center text-slate-500">No advances yet.</td></tr> : d.staff.map((s) => (
              <tr key={s.staff_id}><td className="py-2 px-4 text-slate-900">{s.name}</td><td className="py-2 px-4 text-right">{rupees(s.given)}</td><td className="py-2 px-4 text-right text-slate-500">{rupees(s.cut)}</td><td className="py-2 px-4 text-right font-semibold">{rupees(s.left)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={`${card} overflow-x-auto`}>
        <h2 className="text-sm font-semibold text-slate-900 px-4 pt-4">History</h2>
        <table className="w-full text-sm whitespace-nowrap mt-2">
          <tbody className="divide-y divide-slate-100">
            {d.history.map((h) => (
              <tr key={h.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => onOpen(h.id)}>
                <td className="py-2 px-4 text-slate-600">{niceDate(h.date)}</td>
                <td className="py-2 px-4 text-slate-900">{h.name}</td>
                <td className="py-2 px-4 text-slate-600">{h.kind === "advance" ? "Advance given" : `Cut from ${h.month ? niceMonth(h.month) : ""} salary`}</td>
                <td className={`py-2 px-4 text-right font-medium ${h.cancelled ? "line-through text-slate-400" : h.kind === "advance" ? "text-slate-900" : "text-emerald-700"}`}>{h.kind === "advance" ? "" : "− "}{rupees(h.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const DAY_LABEL: Record<Rule["day"], string> = { "30": "Monthly salary ÷ 30", month: "Monthly salary ÷ days of that month", "26": "Monthly salary ÷ 26 (working days)" };

function CutRuleCard({ rule, onSaved }: { rule: Rule; onSaved: () => void }) {
  const [r, setR] = useState(rule);
  const [free, setFree] = useState(String(rule.free_days));
  const [saving, setSaving] = useState(false);
  const n = Number(free) || 0;
  const days = (x: number) => `${x} day${x === 1 ? "" : "s"}`;
  const dirty = JSON.stringify({ ...r, free_days: n }) !== JSON.stringify(rule);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put("/salaries/cut-rule", { ...r, free_days: n });
      toast.success("Rule saved");
      onSaved();
    } catch (x) {
      toast.error(err(x, "Could not save the rule"));
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} className={`${card} p-4 space-y-4`}>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-slate-900 mb-2">Cut salary for absent days?</legend>
        <label className="flex items-start gap-2 text-sm text-slate-700"><input type="radio" name="cut-on" className="mt-0.5" checked={!r.on} onChange={() => setR({ ...r, on: false })} />No. Nothing is cut by itself; you can still type a deduction when you pay.</label>
        <label className="flex items-start gap-2 text-sm text-slate-700"><input type="radio" name="cut-on" className="mt-0.5" checked={r.on} onChange={() => setR({ ...r, on: true })} />Yes, by this rule</label>
      </fieldset>
      {r.on ? (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className={label}>Absent days allowed a month<input required type="number" min="0" max="31" step="0.5" className={`${input} w-full`} value={free} onChange={(e) => setFree(e.target.value)} /></label>
            <label className={label}>If absent more than that
              <select className={`${input} w-full`} value={r.beyond} onChange={(e) => setR({ ...r, beyond: e.target.value as Rule["beyond"] })}>
                <option value="extra">Cut only the extra days</option>
                <option value="all">Cut all the absent days</option>
              </select>
            </label>
            <label className={label}>One day&apos;s salary
              <select className={`${input} w-full`} value={r.day} onChange={(e) => setR({ ...r, day: e.target.value as Rule["day"] })}>{Object.entries(DAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
          </div>
          <div className="space-y-2">
            <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-0.5" checked={r.half} onChange={(e) => setR({ ...r, half: e.target.checked })} />Count a half day as half an absent day</label>
            <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-0.5" checked={r.unpaid} onChange={(e) => setR({ ...r, unpaid: e.target.checked })} />Also cut approved unpaid leave. Every day of it is cut, Sundays too, and the allowed days do not cover it.</label>
          </div>
          <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">Example: {days(n + 2)} absent in a month = {days(r.beyond === "all" ? n + 2 : 2)} cut.{n ? ` ${days(n)} absent = nothing cut.` : ""} Casual, sick and earned leave is never cut.</p>
        </>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={btnPrimary} disabled={saving || !dirty}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}Save rule</button>
        <p className="text-xs text-slate-500">The amount is filled in when you press Pay, and you can change it for any person. Salaries already paid stay as they are.</p>
      </div>
    </form>
  );
}

function SetupTab({ onSaved }: { onSaved: () => void }) {
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [val, setVal] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => {
    api.get("/salaries", { params: { show_left: false } }).then((r) => {
      const list: StaffRow[] = r.data.data.staff.filter((s: StaffRow) => s.status === "active" || s.status === "on_leave");
      setRows(list);
      setVal(Object.fromEntries(list.map((s) => [s.id, s.monthly != null ? String(s.monthly) : ""])));
    }).catch((e) => toast.error(err(e, "Could not load staff")));
  }, []);
  useEffect(load, [load]);

  const dirty = (rows || []).filter((s) => (val[s.id] ?? "") !== (s.monthly != null ? String(s.monthly) : ""));
  const save = async () => {
    setSaving(true);
    try {
      const res = await api.put("/salaries/setup", { rows: dirty.map((s) => ({ staff_id: s.id, monthly: val[s.id] })) });
      toast.success(`${res.data.data.changed} salar${res.data.data.changed === 1 ? "y" : "ies"} saved`);
      load();
      onSaved();
    } catch (e) {
      toast.error(err(e, "Could not save"));
    } finally {
      setSaving(false);
    }
  };
  if (!rows) return <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mx-auto" />;
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-100">
        <p className="text-sm text-slate-600">Monthly salary of each staff member. Every change is saved in the history with who changed it.</p>
        <button type="button" className={btnPrimary} onClick={save} disabled={saving || dirty.length === 0}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}Save{dirty.length ? ` (${dirty.length})` : ""}</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide"><tr><th className="text-left font-medium px-4 py-2.5">Name</th><th className="text-left font-medium px-4 py-2.5">Type</th><th className="text-right font-medium px-4 py-2.5">Monthly salary ₹</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2"><p className="font-medium text-slate-900">{s.name}</p><p className="text-xs text-slate-500">{[s.designation, s.employee_id].filter(Boolean).join(" · ")}</p></td>
                <td className="px-4 py-2 text-slate-600">{s.group === "teacher" ? "Teacher" : "Other staff"}</td>
                <td className="px-4 py-2 text-right">
                  <input type="number" min="0" step="1" className={`${input} w-32 text-right`} value={val[s.id] ?? ""} placeholder="Not set" aria-label={`Monthly salary of ${s.name}`}
                    onChange={(e) => setVal({ ...val, [s.id]: e.target.value })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
