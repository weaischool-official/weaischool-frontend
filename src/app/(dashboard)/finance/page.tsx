// Super Admin Finance: your income from schools, plans, payments, expenses, usage cost and profit.
// Backend: routers/platform_finance.py (/platform/...).

"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Cpu, IndianRupee, Receipt, Repeat, School, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";
import { platformApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatCard } from "@/components/shared/StatCard";
import { formatIndianNumber } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const TABS = ["Overview", "Schools", "Payments", "Expenses", "Usage cost", "Plans"] as const;
type Tab = (typeof TABS)[number];

/* ── small helpers ────────────────────────────────────────── */

const rs = (n: number | null | undefined) => `₹${formatIndianNumber(Math.round((n ?? 0) * 100) / 100)}`;
const rate = (n: number | null | undefined) => `₹${(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
const iso = (d: Date) => d.toLocaleDateString("en-CA"); // local YYYY-MM-DD
const today = () => iso(new Date());
const thisMonth = () => today().slice(0, 7);
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const fmtDate = (s: string | null | undefined) =>
  s ? parse(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const monthLabel = (m: string) => parse(`${m}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const monthRange = (m: string) => {
  const s = parse(`${m}-01`);
  return { date_from: iso(s), date_to: iso(new Date(s.getFullYear(), s.getMonth() + 1, 0)) };
};
const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const addCycle = (s: string, cycle: string) => {
  const d = parse(s); d.setMonth(d.getMonth() + (cycle === "monthly" ? 1 : 12)); d.setDate(d.getDate() - 1); return iso(d);
};
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase().replaceAll("_", " ") : "");
const errMsg = (e: Any) => {
  const d = e?.response?.data;
  return d?.error?.message || (Array.isArray(d?.detail) ? d.detail[0]?.msg : d?.detail) || "Something went wrong.";
};
const daysText = (n: number) => (n < 0 ? `ended ${plural(-n, "day")} ago` : n === 0 ? "ends today" : `${plural(n, "day")} left`);

const field = "h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700";
const card = "bg-white border border-slate-200 rounded-xl";
const th = "text-left font-medium px-4 py-2 whitespace-nowrap";
const td = "px-4 py-3";
const primary = "bg-indigo-600 hover:bg-indigo-700 text-white";

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700", TRIAL: "bg-sky-50 text-sky-700",
  SUSPENDED: "bg-red-50 text-red-700", CANCELLED: "bg-slate-100 text-slate-600",
};
function Status({ s }: { s: string }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[s] ?? "bg-slate-100 text-slate-600"}`}>{cap(s)}</span>;
}

function Table({ head, children, empty, emptyText = "Nothing here yet.", foot }: {
  head: string[]; children: React.ReactNode; empty?: boolean; emptyText?: string; foot?: React.ReactNode;
}) {
  return (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
          <tr>{head.map((h, i) => <th key={i} className={th}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {children}
          {empty && <tr><td colSpan={head.length} className="px-4 py-8 text-center text-slate-500">{emptyText}</td></tr>}
        </tbody>
        {foot && <tfoot className="bg-slate-50 font-medium text-slate-800 border-t border-slate-200">{foot}</tfoot>}
      </table>
    </div>
  );
}

function Field({ text, hint, children, full }: { text: string; hint?: string; children: React.ReactNode; full?: boolean }) {
  return (
    <label className={`text-xs text-slate-600 space-y-1 ${full ? "sm:col-span-2" : ""}`}>
      <span className="block font-medium">{text}</span>
      {children}
      {hint && <span className="block text-slate-500">{hint}</span>}
    </label>
  );
}

/** Form in a popup. `ok` disables Save until the form is valid. */
function Modal({ title, desc, open, onClose, onSave, saving, ok = true, saveText = "Save", children }: {
  title: string; desc?: string; open: boolean; onClose: () => void; onSave: () => void;
  saving?: boolean; ok?: boolean; saveText?: string; children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {desc && <DialogDescription>{desc}</DialogDescription>}
        </DialogHeader>
        <form id="finance-form" className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          onSubmit={(e) => { e.preventDefault(); if (ok && !saving) onSave(); }}>
          {children}
        </form>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button type="submit" form="finance-form" disabled={!ok || saving} className={primary}>{saving ? "Saving…" : saveText}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Asks for a reason before cancelling a payment or expense (kept, shown struck through). */
function CancelModal({ what, onClose, onConfirm, saving }: {
  what: string | null; onClose: () => void; onConfirm: (reason: string) => void; saving: boolean;
}) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={`Cancel ${what ?? ""}`} desc="It stays in the list, struck through, with your reason. Totals leave it out."
      open={!!what} onClose={() => { setReason(""); onClose(); }} onSave={() => { onConfirm(reason.trim()); setReason(""); }}
      saving={saving} ok={reason.trim().length >= 3} saveText="Cancel it">
      <Field text="Reason" hint="At least 3 letters, e.g. typed twice" full>
        <Input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} className="h-9" />
      </Field>
    </Modal>
  );
}

function Loading() {
  return <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <div key={i} className={`${card} h-28 animate-pulse bg-slate-50`} />)}</div>;
}

const useBilling = (month: string) =>
  useQuery({ queryKey: ["platform-billing", month], queryFn: () => platformApi.billing(month).then((r) => r.data.schools as Any[]) });

/* ── Page ─────────────────────────────────────────────────── */

export default function FinancePage() {
  const [tab, setTab] = useState<Tab>("Overview");
  const [month, setMonth] = useState(thisMonth());
  const [payFor, setPayFor] = useState<string | null>(null); // open "Record payment" for this school

  const recordPayment = (tenantId: string) => { setPayFor(tenantId); setTab("Payments"); };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
            <IndianRupee className="w-6 h-6 text-indigo-600" /> Finance
          </h1>
          <p className="text-slate-500 text-sm mt-1">Money from schools, your costs and your profit</p>
        </div>
        {tab !== "Plans" && (
          <Field text="Month">
            <Input type="month" value={month} max={thisMonth()} onChange={(e) => setMonth(e.target.value || thisMonth())} className="h-9 w-44" />
          </Field>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setPayFor(null); }}
            className={`px-4 py-2 text-sm whitespace-nowrap border-b-2 -mb-px ${tab === t ? "border-indigo-600 text-indigo-700 font-medium" : "border-transparent text-slate-600 hover:text-slate-900"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && <Overview month={month} onRecord={recordPayment} goSchools={() => setTab("Schools")} />}
      {tab === "Schools" && <Schools month={month} onRecord={recordPayment} />}
      {tab === "Payments" && <Payments month={month} payFor={payFor} />}
      {tab === "Expenses" && <Expenses month={month} />}
      {tab === "Usage cost" && <Usage month={month} />}
      {tab === "Plans" && <Plans />}
    </div>
  );
}

/* ── Overview ─────────────────────────────────────────────── */

function Overview({ month, onRecord, goSchools }: { month: string; onRecord: (id: string) => void; goSchools: () => void }) {
  const { data: d, isLoading } = useQuery({
    queryKey: ["platform-overview", month],
    queryFn: () => platformApi.overview(month).then((r) => r.data),
  });
  if (isLoading || !d) return <Loading />;
  const unpaid = d.dues.filter((x: Any) => x.unpaid);
  const overdue = d.dues.filter((x: Any) => !x.unpaid && x.days_left < 0);
  const soon = d.dues.filter((x: Any) => !x.unpaid && x.days_left >= 0);
  const maxCat = Math.max(1, ...d.expenses_by_category.map((x: Any) => x.amount));
  const fy = fmtDate(d.fy_from);
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-medium text-slate-500">{monthLabel(month)}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Received from schools" value={rs(d.received)} icon={Wallet} subtitle={`Since ${fy}: ${rs(d.received_fy)}`} />
          <StatCard title="Expenses" value={rs(d.expenses)} icon={Receipt} subtitle={`Since ${fy}: ${rs(d.expenses_fy)}`} />
          <StatCard title="Usage cost" value={rs(d.usage_cost)} icon={Cpu} subtitle="AI, SMS, WhatsApp, email at your rates" />
          <StatCard title="Profit (cash)" value={rs(d.profit)} icon={TrendingUp}
            subtitle={d.profit < 0 ? "Loss: you spent more than you received" : "Received − expenses − usage cost"} />
        </div>
        <p className="text-xs text-slate-500">
          Cash profit counts money on the day it came in, so a yearly payment makes one month look big.
          Use monthly income below for the steady picture.
        </p>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Monthly income from plans" value={rs(d.mrr)} icon={Repeat} subtitle={`${rs(d.arr)} a year, from schools not yet ended`} />
        <StatCard title="Schools on a plan" value={String(d.paying_schools)} icon={School}
          subtitle={d.schools_without_plan ? `${plural(d.schools_without_plan, "school")} without a plan` : "Every school has a plan"} />
        <StatCard title="Overdue or due in 30 days" value={String(d.dues.length)} icon={AlertTriangle}
          subtitle={`${rs(d.dues.reduce((a: number, x: Any) => a + x.amount, 0))} to collect`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${card} p-5`}>
          <h2 className="font-semibold text-slate-900">Money to collect</h2>
          {d.schools_without_plan > 0 && (
            <p className="text-sm text-amber-700 mt-2">
              {plural(d.schools_without_plan, "school")} {d.schools_without_plan === 1 ? "has" : "have"} no plan, so {d.schools_without_plan === 1 ? "it is" : "they are"} not counted here.{" "}
              <button type="button" onClick={goSchools} className="underline">Set plans</button>
            </p>
          )}
          {d.dues.length === 0 && <p className="text-sm text-slate-500 mt-3">Nothing overdue or due in the next 30 days.</p>}
          {[["Not paid yet", unpaid, "text-red-700"], ["Overdue", overdue, "text-red-700"], ["Due soon", soon, "text-amber-700"]].map(([label, list, color]) =>
            (list as Any[]).length > 0 && (
              <div key={label as string} className="mt-4">
                <p className={`text-xs font-medium uppercase ${color}`}>{label as string}</p>
                <ul className="mt-1 divide-y divide-slate-100">
                  {(list as Any[]).map((x) => (
                    <li key={x.tenant_id} className="py-2 text-sm flex items-center justify-between gap-3">
                      <div>
                        <div className="text-slate-800">{x.school_name}</div>
                        <div className={`text-xs ${color}`}>{x.unpaid ? "No payment recorded yet" : `${fmtDate(x.ends_at)} · ${daysText(x.days_left)}`}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-medium text-slate-800">{rs(x.amount)}</span>
                        <Button variant="secondary" onClick={() => onRecord(x.tenant_id)}>Record payment</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
        <div className={`${card} p-5`}>
          <h2 className="font-semibold text-slate-900">Where the money went</h2>
          {d.expenses_by_category.length === 0 && <p className="text-sm text-slate-500 mt-3">No expenses in {monthLabel(month)}.</p>}
          <ul className="mt-3 space-y-3">
            {d.expenses_by_category.map((x: Any) => (
              <li key={x.category} className="text-sm">
                <div className="flex justify-between"><span className="text-slate-700">{x.category}</span><span className="font-medium">{rs(x.amount)}</span></div>
                <div className="h-2 mt-1 rounded bg-slate-100"><div className="h-2 rounded bg-indigo-500" style={{ width: `${(x.amount / maxCat) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ── Schools: plan, price, paid till, margin ──────────────── */

function Schools({ month, onRecord }: { month: string; onRecord: (id: string) => void }) {
  const qc = useQueryClient();
  const { data, isLoading } = useBilling(month);
  const { data: plans } = useQuery({ queryKey: ["platform-plans"], queryFn: () => platformApi.plans().then((r) => r.data.plans as Any[]) });
  const [edit, setEdit] = useState<Any | null>(null);
  const save = useMutation({
    mutationFn: () => platformApi.setBilling(edit.tenant_id, {
      plan_id: edit.plan_id || null, billing_cycle: edit.billing_cycle, price: Number(edit.price) || 0,
      notes: edit.notes || null, apply_modules: !!edit.apply_modules,
    }),
    onSuccess: () => {
      toast.success("Plan saved."); setEdit(null);
      ["platform-billing", "platform-overview", "platform-plans", "modules"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const listPrice = (planId: string, cycle: string) => {
    const p = plans?.find((x) => x.id === planId);
    return p ? (cycle === "monthly" ? p.price_monthly : p.price_yearly) : 0;
  };
  const rows: Any[] = data ?? [];
  const noPlans = (plans ?? []).length === 0;
  return (
    <div className="space-y-4">
      {noPlans && <p className="text-sm text-amber-700">Make your plans first (Plans tab), then give each school a plan here.</p>}
      <Table head={["School", "Plan", "Price", "Per month", "Paid till", "Paid since Apr", "Last payment", `Cost in ${monthLabel(month)}`, "Margin", ""]}
        empty={!isLoading && rows.length === 0}>
        {rows.map((s) => (
          <tr key={s.tenant_id} className="hover:bg-slate-50 align-top">
            <td className={td}><div className="font-medium text-slate-800">{s.school_name}</div><Status s={s.status} /></td>
            <td className={td}>
              {s.plan_name || <span className="text-amber-700">No plan</span>}
              {s.custom_modules && <div><span className="rounded-full bg-violet-50 px-2 py-0.5 text-xs text-violet-700" title="Modules differ from what the plan includes">Custom modules</span></div>}
            </td>
            <td className={`${td} whitespace-nowrap`}>{s.plan_id ? `${rs(s.price)} / ${s.billing_cycle === "monthly" ? "month" : "year"}` : "—"}</td>
            <td className={td}>{s.plan_id ? rs(s.monthly_value) : "—"}</td>
            <td className={`${td} whitespace-nowrap ${s.unpaid || (s.days_left !== null && s.days_left < 0) ? "text-red-700 font-medium" : s.days_left !== null && s.days_left <= 30 ? "text-amber-700" : ""}`}>
              {s.unpaid ? "Not paid yet" : fmtDate(s.ends_at)}{s.days_left !== null && <div className="text-xs">{daysText(s.days_left)}</div>}
            </td>
            <td className={td}>{rs(s.paid_fy)}</td>
            <td className={`${td} whitespace-nowrap`}>{fmtDate(s.last_paid_on)}</td>
            <td className={td}>{rs(s.cost_this_month)}</td>
            <td className={`${td} ${!s.plan_id ? "" : s.margin_this_month < 0 ? "text-red-700 font-medium" : "text-emerald-700"}`}>{s.plan_id ? rs(s.margin_this_month) : "—"}</td>
            <td className={`${td} whitespace-nowrap space-x-2`}>
              <Button variant="secondary" onClick={() => setEdit({ ...s, apply_modules: false })}>{s.plan_id ? "Change plan" : "Set plan"}</Button>
              <Button variant="secondary" onClick={() => onRecord(s.tenant_id)}>Payment</Button>
            </td>
          </tr>
        ))}
      </Table>
      <p className="text-xs text-slate-500">Margin = per month − cost this month (usage + expenses you tagged to that school).</p>

      <Modal title={`Plan for ${edit?.school_name ?? ""}`} open={!!edit} onClose={() => setEdit(null)} onSave={() => save.mutate()}
        saving={save.isPending} ok={!!edit && (!edit.plan_id || Number(edit.price) >= 0)}>
        {edit && <>
          <Field text="Plan">
            <select className={field} value={edit.plan_id || ""}
              onChange={(e) => setEdit({ ...edit, plan_id: e.target.value, price: listPrice(e.target.value, edit.billing_cycle) || edit.price })}>
              <option value="">No plan</option>
              {(plans ?? []).filter((p) => p.is_active || p.id === edit.plan_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field text="Billing">
            <select className={field} value={edit.billing_cycle}
              onChange={(e) => setEdit({ ...edit, billing_cycle: e.target.value, price: listPrice(edit.plan_id, e.target.value) || edit.price })}>
              <option value="yearly">Yearly</option><option value="monthly">Monthly</option>
            </select>
          </Field>
          <Field text={`Price per ${edit.billing_cycle === "monthly" ? "month" : "year"} (₹)`}
            hint={edit.plan_id ? `List price ${rs(listPrice(edit.plan_id, edit.billing_cycle))}. Lower it for a discount.` : undefined}>
            <Input type="number" min={0} value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} className="h-9" disabled={!edit.plan_id} />
          </Field>
          <Field text="Notes"><Input value={edit.notes || ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} className="h-9" /></Field>
          <label className="sm:col-span-2 text-sm text-slate-700 flex items-center gap-2">
            <input type="checkbox" checked={!!edit.apply_modules} disabled={!edit.plan_id} onChange={(e) => setEdit({ ...edit, apply_modules: e.target.checked })} />
            Also switch this school&apos;s modules to what the plan includes
          </label>
        </>}
      </Modal>
    </div>
  );
}

/* ── Payments received from schools ───────────────────────── */

function Payments({ month, payFor }: { month: string; payFor: string | null }) {
  const qc = useQueryClient();
  const range = monthRange(month);
  const { data, isLoading } = useQuery({ queryKey: ["platform-payments", month], queryFn: () => platformApi.payments(range).then((r) => r.data.payments as Any[]) });
  const { data: schools } = useBilling(month);
  const [cancelling, setCancelling] = useState<Any | null>(null);
  const refresh = () => ["platform-payments", "platform-overview", "platform-billing", "god-mode-dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  // Fill amount and "paid for" period from the school's plan: from the day after its current end (or the payment day).
  const fill = (f: Any, tenantId: string, paidOn: string) => {
    const s = schools?.find((x) => x.tenant_id === tenantId);
    if (!s) return { ...f, tenant_id: tenantId, paid_on: paidOn };
    const from = s.ends_at && s.ends_at >= paidOn ? addDays(s.ends_at, 1) : paidOn;
    return { ...f, tenant_id: tenantId, paid_on: paidOn, amount: s.price || f.amount, period_from: s.plan_id ? from : f.period_from,
      period_to: s.plan_id ? addCycle(from, s.billing_cycle) : f.period_to };
  };
  const blank = { tenant_id: "", amount: "", paid_on: today(), mode: "upi", reference: "", period_from: "", period_to: "", note: "" };
  // Opened from "Record payment" on Overview / Schools: the school list is already cached there.
  const [form, setForm] = useState<Any | null>(() => (payFor ? fill(blank, payFor, today()) : null));

  const save = useMutation({
    mutationFn: () => platformApi.recordPayment({
      ...form, amount: Number(form.amount), reference: form.reference || null, note: form.note || null,
      period_from: form.period_from || null, period_to: form.period_to || null,
    }),
    onSuccess: (r) => { toast.success(`Saved as ${r.data.receipt_no}${r.data.end_date_moved ? ". School's paid-till date moved." : "."}`); setForm(null); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: (reason: string) => platformApi.cancelPayment(cancelling.id, reason),
    onSuccess: (r) => {
      const d = r.data;
      if (d.end_date_moved_back) toast.success("Payment cancelled. School's paid-till date moved back.");
      else if (d.had_period) toast.warning("Payment cancelled. Check the school's paid-till date on its page; it was not moved back.");
      else toast.success("Payment cancelled.");
      setCancelling(null); refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows = data ?? [];
  const total = rows.filter((p) => !p.cancelled).reduce((a, p) => a + p.amount, 0);
  const sel = schools?.find((x) => x.tenant_id === form?.tenant_id);
  const badPeriod = form?.period_from && form?.period_to && form.period_to < form.period_from;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm text-slate-600">Received in {monthLabel(month)}: <span className="font-semibold text-slate-900">{rs(total)}</span></p>
        <Button onClick={() => setForm({ ...blank })} className={primary}>Record payment</Button>
      </div>
      <Table head={["Receipt", "School", "Amount", "Paid on", "Mode", "Reference", "Paid for", "Note", ""]}
        empty={!isLoading && rows.length === 0} emptyText={`No payments in ${monthLabel(month)}.`}>
        {rows.map((p) => (
          <tr key={p.id} className={p.cancelled ? "text-slate-400" : "hover:bg-slate-50"}>
            <td className={`${td} whitespace-nowrap font-medium ${p.cancelled ? "line-through" : ""}`}>{p.receipt_no}</td>
            <td className={td}>{p.school_name}</td>
            <td className={`${td} ${p.cancelled ? "line-through" : "font-medium"}`}>{rs(p.amount)}</td>
            <td className={`${td} whitespace-nowrap`}>{fmtDate(p.paid_on)}</td>
            <td className={td}>{p.mode === "bank" ? "Bank" : p.mode.toUpperCase()}</td>
            <td className={td}>{p.reference}</td>
            <td className={`${td} whitespace-nowrap text-xs`}>{p.period_from || p.period_to ? `${fmtDate(p.period_from)} – ${fmtDate(p.period_to)}` : "—"}</td>
            <td className={`${td} text-xs`}>{p.cancelled ? <span className="text-red-700">Cancelled: {p.cancel_reason}</span> : p.note}</td>
            <td className={td}>{!p.cancelled && <Button variant="secondary" onClick={() => setCancelling(p)}>Cancel</Button>}</td>
          </tr>
        ))}
      </Table>

      <Modal title="Record payment" desc="Money a school paid you. You get a receipt number." open={!!form} onClose={() => setForm(null)}
        onSave={() => save.mutate()} saving={save.isPending} ok={!!form?.tenant_id && Number(form?.amount) > 0 && !badPeriod}>
        {form && <>
          <Field text="School" full>
            <select className={field} value={form.tenant_id} onChange={(e) => setForm(fill(form, e.target.value, form.paid_on))}>
              <option value="">Choose school</option>
              {(schools ?? []).map((s) => <option key={s.tenant_id} value={s.tenant_id}>{s.school_name}</option>)}
            </select>
          </Field>
          {sel && (
            <p className="sm:col-span-2 text-xs text-slate-600 -mt-2">
              {sel.plan_id ? `${sel.plan_name}, ${rs(sel.price)} / ${sel.billing_cycle === "monthly" ? "month" : "year"}` : "No plan set"}
              {" · "}paid till {fmtDate(sel.ends_at)} · <Status s={sel.status} />
            </p>
          )}
          <Field text="Amount (₹)"><Input type="number" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="h-9" /></Field>
          <Field text="Paid on"><Input type="date" max={today()} value={form.paid_on} onChange={(e) => setForm({ ...form, paid_on: e.target.value })} className="h-9" /></Field>
          <Field text="Mode">
            <select className={field} value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
              {[["upi", "UPI"], ["bank", "Bank transfer"], ["cash", "Cash"], ["cheque", "Cheque"], ["other", "Other"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field text="Reference / UTR"><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} className="h-9" /></Field>
          <Field text="Paid for: from"><Input type="date" value={form.period_from} onChange={(e) => setForm({ ...form, period_from: e.target.value })} className="h-9" /></Field>
          <Field text="Paid for: till"><Input type="date" value={form.period_to} onChange={(e) => setForm({ ...form, period_to: e.target.value })} className="h-9" /></Field>
          <p className={`sm:col-span-2 text-xs ${badPeriod ? "text-red-700" : "text-slate-500"}`}>
            {badPeriod ? "\"Till\" is before \"from\"."
              : form.period_to ? `The school's paid-till date moves to ${fmtDate(form.period_to)} (never back).`
                : "Leave the period empty for a one-off payment; the school's paid-till date then stays the same."}
          </p>
          <Field text="Note" full><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="h-9" /></Field>
        </>}
      </Modal>
      <CancelModal what={cancelling?.receipt_no ?? null} onClose={() => setCancelling(null)} onConfirm={(r) => cancel.mutate(r)} saving={cancel.isPending} />
    </div>
  );
}

/* ── Platform expenses ────────────────────────────────────── */

function Expenses({ month }: { month: string }) {
  const qc = useQueryClient();
  const range = monthRange(month);
  const { data, isLoading } = useQuery({ queryKey: ["platform-expenses", month], queryFn: () => platformApi.expenses(range).then((r) => r.data) });
  const { data: schools } = useBilling(month);
  const [form, setForm] = useState<Any | null>(null);
  const [cancelling, setCancelling] = useState<Any | null>(null);
  const refresh = () => ["platform-expenses", "platform-overview", "platform-billing"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const save = useMutation({
    mutationFn: () => platformApi.addExpense({ ...form, amount: Number(form.amount), tenant_id: form.tenant_id || null, paid_to: form.paid_to || null, note: form.note || null }),
    onSuccess: () => { toast.success("Expense saved."); setForm(null); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: (reason: string) => platformApi.cancelExpense(cancelling.id, reason),
    onSuccess: () => { toast.success("Expense cancelled."); setCancelling(null); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows: Any[] = data?.expenses ?? [];
  const total = rows.filter((x) => !x.cancelled).reduce((a, x) => a + x.amount, 0);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm text-slate-600">Spent in {monthLabel(month)}: <span className="font-semibold text-slate-900">{rs(total)}</span></p>
        <Button onClick={() => setForm({ category: data?.categories?.[0] ?? "Other", amount: "", spent_on: today(), paid_to: "", tenant_id: "", note: "" })}
          className={primary}>Add expense</Button>
      </div>
      <Table head={["Date", "Category", "Amount", "Paid to", "For", "Note", ""]} empty={!isLoading && rows.length === 0} emptyText={`No expenses in ${monthLabel(month)}.`}>
        {rows.map((x) => (
          <tr key={x.id} className={x.cancelled ? "text-slate-400" : "hover:bg-slate-50"}>
            <td className={`${td} whitespace-nowrap`}>{fmtDate(x.spent_on)}</td>
            <td className={td}>{x.category}</td>
            <td className={`${td} ${x.cancelled ? "line-through" : "font-medium"}`}>{rs(x.amount)}</td>
            <td className={td}>{x.paid_to || "—"}</td>
            <td className={td}>{x.school_name || "Whole platform"}</td>
            <td className={`${td} text-xs`}>{x.cancelled ? <span className="text-red-700">Cancelled: {x.cancel_reason}</span> : x.note}</td>
            <td className={td}>{!x.cancelled && <Button variant="secondary" onClick={() => setCancelling(x)}>Cancel</Button>}</td>
          </tr>
        ))}
      </Table>

      <Modal title="Add expense" desc="Money you spent to run the platform." open={!!form} onClose={() => setForm(null)}
        onSave={() => save.mutate()} saving={save.isPending} ok={Number(form?.amount) > 0}>
        {form && <>
          <Field text="Category">
            <select className={field} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {(data?.categories ?? []).map((c: string) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field text="Amount (₹)"><Input type="number" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="h-9" /></Field>
          <Field text="Date"><Input type="date" max={today()} value={form.spent_on} onChange={(e) => setForm({ ...form, spent_on: e.target.value })} className="h-9" /></Field>
          <Field text="Paid to" hint="e.g. Render, Supabase"><Input value={form.paid_to} onChange={(e) => setForm({ ...form, paid_to: e.target.value })} className="h-9" /></Field>
          <Field text="For" hint="Pick a school only if this cost is for that school; it then lowers its margin." full>
            <select className={field} value={form.tenant_id} onChange={(e) => setForm({ ...form, tenant_id: e.target.value })}>
              <option value="">Whole platform</option>
              {(schools ?? []).map((s) => <option key={s.tenant_id} value={s.tenant_id}>{s.school_name}</option>)}
            </select>
          </Field>
          <Field text="Note" full><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="h-9" /></Field>
        </>}
      </Modal>
      <CancelModal what={cancelling ? `expense of ${rs(cancelling.amount)}` : null} onClose={() => setCancelling(null)} onConfirm={(r) => cancel.mutate(r)} saving={cancel.isPending} />
    </div>
  );
}

/* ── Usage cost per school + your rates ───────────────────── */

const RATE_FIELDS = [
  ["ai_input_per_million", "AI input", "per 1 million tokens"],
  ["ai_output_per_million", "AI output", "per 1 million tokens"],
  ["sms_each", "SMS", "per message"],
  ["whatsapp_each", "WhatsApp", "per message"],
  ["email_each", "Email", "per email"],
] as const;

function Usage({ month }: { month: string }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["platform-usage", month], queryFn: () => platformApi.usage(month).then((r) => r.data) });
  const [rates, setRates] = useState<Record<string, string> | null>(null);
  const save = useMutation({
    mutationFn: () => platformApi.setRates(Object.fromEntries(Object.entries(rates!).map(([k, v]) => [k, Number(v) || 0]))),
    onSuccess: () => { toast.success("Rates saved."); setRates(null); ["platform-usage", "platform-overview", "platform-billing"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows: Any[] = data?.schools ?? [];
  const total = rows.reduce((a, u) => a + (u.total_cost ?? 0), 0);
  return (
    <div className="space-y-4">
      <div className={`${card} p-5`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Your rates</h2>
            <p className="text-xs text-slate-500 mt-1">What your providers charge you. Usage cost = usage × these rates.</p>
          </div>
          {data && <Button variant="secondary" onClick={() => setRates(Object.fromEntries(RATE_FIELDS.map(([k]) => [k, String(data.rates[k] ?? 0)])))}>Edit rates</Button>}
        </div>
        <dl className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-4">
          {RATE_FIELDS.map(([k, name, per]) => (
            <div key={k}><dt className="text-xs text-slate-500">{name} <span className="block">{per}</span></dt><dd className="text-lg font-semibold text-slate-900">{rate(data?.rates?.[k])}</dd></div>
          ))}
        </dl>
      </div>
      <p className="text-xs text-slate-500">
        AI is not connected yet, so AI usage stays 0 until it is. SMS, WhatsApp and email count only messages the system logs.
        Fixed costs (server, database, domain) go in Expenses.
      </p>
      <Table head={["School", "AI papers made", "AI tokens (in / out)", "AI cost", "SMS", "WhatsApp", "Email", "Total cost"]}
        empty={!isLoading && rows.length === 0} emptyText={`No usage in ${monthLabel(month)}.`}
        foot={rows.length > 1 ? <tr><td className={td} colSpan={7}>Total</td><td className={td}>{rs(total)}</td></tr> : undefined}>
        {rows.map((u) => (
          <tr key={u.tenant_id} className="hover:bg-slate-50">
            <td className={`${td} font-medium text-slate-800`}>{u.school_name}</td>
            <td className={td}>{u.ai_generations ?? 0}</td>
            <td className={`${td} whitespace-nowrap`}>{formatIndianNumber(u.ai_input_tokens ?? 0)} / {formatIndianNumber(u.ai_output_tokens ?? 0)}</td>
            <td className={td}>{rs(u.ai_cost)}</td>
            <td className={td}>{u.sms_count ?? 0} <span className="text-xs text-slate-500">({rs(u.sms_cost)})</span></td>
            <td className={td}>{u.whatsapp_count ?? 0} <span className="text-xs text-slate-500">({rs(u.whatsapp_cost)})</span></td>
            <td className={td}>{u.email_count ?? 0} <span className="text-xs text-slate-500">({rs(u.email_cost)})</span></td>
            <td className={`${td} font-medium`}>{rs(u.total_cost)}</td>
          </tr>
        ))}
      </Table>

      <Modal title="Your rates (₹)" open={!!rates} onClose={() => setRates(null)} onSave={() => save.mutate()} saving={save.isPending}>
        {rates && RATE_FIELDS.map(([k, name, per]) => (
          <Field key={k} text={`${name}, ${per}`}>
            <Input type="number" min={0} step="0.0001" value={rates[k]} onChange={(e) => setRates({ ...rates, [k]: e.target.value })} className="h-9" />
          </Field>
        ))}
      </Modal>
    </div>
  );
}

/* ── Plans ────────────────────────────────────────────────── */

const emptyPlan = { name: "", tier: "basic", price_monthly: "", price_yearly: "", description: "", is_active: true };

function Plans() {
  const qc = useQueryClient();
  const { data: plans, isLoading } = useQuery({ queryKey: ["platform-plans"], queryFn: () => platformApi.plans().then((r) => r.data.plans as Any[]) });
  const [form, setForm] = useState<Any | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const body = { ...form, name: form.name.trim(), price_monthly: Number(form.price_monthly) || 0, price_yearly: Number(form.price_yearly) || 0, description: form.description || null };
      return form.id ? platformApi.updatePlan(form.id, body) : platformApi.createPlan(body);
    },
    onSuccess: (r) => {
      const n = r.data?.schools_repriced ?? 0;
      toast.success(n ? `Plan saved. New price applied to ${plural(n, "school")} on the old price.` : "Plan saved.");
      setForm(null); ["platform-plans", "platform-billing", "platform-overview"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const pm = Number(form?.price_monthly) || 0, py = Number(form?.price_yearly) || 0;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm text-slate-600">Plans you sell. A school&apos;s own price can be lower (discount) in the Schools tab.</p>
        <Button onClick={() => setForm({ ...emptyPlan })} className={primary}>New plan</Button>
      </div>
      {!isLoading && (plans ?? []).length === 0 && <p className="text-sm text-slate-500">No plans yet. Make an Essential and a Premium plan with your prices.</p>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {(plans ?? []).map((p) => (
          <div key={p.id} className={`${card} p-5 ${p.is_active ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">{p.name} {!p.is_active && <span className="text-xs font-normal text-slate-500">(not sold now)</span>}</h3>
                {p.price_yearly || p.price_monthly ? <>
                  <p className="mt-2"><span className="text-2xl font-semibold text-slate-900">{rs(p.price_yearly)}</span><span className="text-sm text-slate-500"> / year</span></p>
                  <p className="text-sm text-slate-600">or {rs(p.price_monthly)} / month · {plural(p.schools, "school")}</p>
                </> : <p className="mt-2 text-sm text-amber-700">Price not set. Click Edit to set it{p.schools ? `; ${plural(p.schools, "school")} on this plan ${p.schools === 1 ? "shows" : "show"} ₹0 till then` : ""}.</p>}
                {p.description && <p className="text-sm text-slate-500 mt-1">{p.description}</p>}
              </div>
              <Button variant="secondary" onClick={() => setForm({ ...p })}>Edit</Button>
            </div>
            <p className="text-xs font-medium text-slate-500 mt-4 uppercase">Includes {p.tier === "advanced" ? "all modules" : "basic modules"}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.modules.map((m: string) => <span key={m} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{m}</span>)}
            </div>
          </div>
        ))}
      </div>

      <AllSchoolModules />

      <Modal title={form?.id ? `Edit ${form.name}` : "New plan"} open={!!form} onClose={() => setForm(null)} onSave={() => save.mutate()}
        saving={save.isPending} ok={!!form && form.name.trim().length >= 2}>
        {form && <>
          <Field text="Plan name"><Input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9" /></Field>
          <Field text="Modules">
            <select className={field} value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}>
              <option value="basic">Basic modules</option><option value="advanced">All modules</option>
            </select>
          </Field>
          <Field text="Price per month (₹)"><Input type="number" min={0} value={form.price_monthly} onChange={(e) => setForm({ ...form, price_monthly: e.target.value })} className="h-9" /></Field>
          <Field text="Price per year (₹)" hint={pm > 0 && py > 0 ? (py < pm * 12 ? `Yearly saves ${rs(pm * 12 - py)} vs 12 months.` : "Yearly is not cheaper than 12 months.") : undefined}>
            <Input type="number" min={0} value={form.price_yearly} onChange={(e) => setForm({ ...form, price_yearly: e.target.value })} className="h-9" />
          </Field>
          <Field text="Description" full><Input value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} className="h-9" /></Field>
          <label className="sm:col-span-2 text-sm text-slate-700 flex items-center gap-2">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Can be given to schools now
          </label>
        </>}
      </Modal>
    </div>
  );
}

/* ── One module on / off for every school at once ─────────── */

function AllSchoolModules() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["platform-modules"], queryFn: () => platformApi.modules().then((r) => r.data) });
  const [ask, setAsk] = useState<{ key: string; label: string; on: boolean } | null>(null);
  const save = useMutation({
    mutationFn: () => platformApi.setModuleForAll(ask!.key, ask!.on),
    onSuccess: (r) => {
      toast.success(`${ask!.label} turned ${ask!.on ? "on" : "off"} in ${plural(r.data.schools_changed, "school")}.`);
      setAsk(null); ["platform-modules", "platform-billing", "modules"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (!data) return null;
  const label = Object.fromEntries(data.modules.map((m: Any) => [m.key, m.label]));
  const others = (m: Any, on: boolean) => on
    ? (m.needs ? [label[m.needs]] : [])
    : data.modules.filter((x: Any) => x.needs === m.key).map((x: Any) => x.label);
  return (
    <div className="space-y-3 pt-4">
      <div>
        <h2 className="font-semibold text-slate-900">Modules for all schools</h2>
        <p className="text-sm text-slate-500 mt-1">
          Switch one module on or off in every school at once, whatever their plan. For one school, use the switches on that school&apos;s page.
        </p>
      </div>
      <Table head={["Module", "In plan", "Schools with it on", ""]}>
        {data.modules.map((m: Any) => (
          <tr key={m.key} className="hover:bg-slate-50">
            <td className={`${td} text-slate-800`}>{m.label}{m.needs && <div className="text-xs text-slate-500">needs {label[m.needs]}</div>}</td>
            <td className={td}>{m.plan === "basic" ? "Essential and Premium" : "Premium"}</td>
            <td className={td}>{m.on} of {data.total}</td>
            <td className={`${td} whitespace-nowrap space-x-2 text-right`}>
              <Button variant="secondary" disabled={m.on === data.total} onClick={() => setAsk({ key: m.key, label: m.label, on: true })}>Turn on for all</Button>
              <Button variant="secondary" disabled={m.on === 0} onClick={() => setAsk({ key: m.key, label: m.label, on: false })}>Turn off for all</Button>
            </td>
          </tr>
        ))}
      </Table>
      <Modal title={ask ? `Turn ${ask.label} ${ask.on ? "on" : "off"} for all schools?` : ""} open={!!ask} onClose={() => setAsk(null)}
        onSave={() => save.mutate()} saving={save.isPending} saveText={ask?.on ? "Turn on for all" : "Turn off for all"}
        desc={ask ? `This changes every school, also those on the other plan. Each school can still be changed alone on its page.` : undefined}>
        {ask && (() => {
          const m = data.modules.find((x: Any) => x.key === ask.key);
          const extra = others(m, ask.on);
          return <p className="sm:col-span-2 text-sm text-slate-700">
            {ask.on ? `${ask.label} will be on in all ${data.total} schools.` : `${ask.label} will be off in all ${data.total} schools; their users will not see it.`}
            {extra.length > 0 && ` ${extra.join(", ")} will also be turned ${ask.on ? "on (it is needed)" : "off (it needs this)"}.`}
          </p>;
        })()}
      </Modal>
    </div>
  );
}
