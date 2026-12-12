// Super Admin Finance: your income from schools, plans, payments, expenses, usage cost and profit.
// Backend: routers/platform_finance.py (/platform/...).

"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IndianRupee } from "lucide-react";
import { toast } from "sonner";
import { platformApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/shared/StatCard";
import { formatIndianNumber } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const TABS = ["Overview", "Schools", "Plans", "Payments", "Expenses", "Usage cost"] as const;
type Tab = (typeof TABS)[number];

const rs = (n: number | null | undefined) => `₹${formatIndianNumber(Math.round((n ?? 0) * 100) / 100)}`;
const today = () => new Date().toLocaleDateString("en-CA"); // local YYYY-MM-DD
const thisMonth = () => today().slice(0, 7);
const errMsg = (e: Any) => e?.response?.data?.error?.message || e?.response?.data?.detail || "Something went wrong.";
const field = "h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700";
const card = "bg-white border border-slate-200 rounded-xl";
const th = "text-left font-medium px-4 py-2 whitespace-nowrap";

function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  return (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
          <tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {children}
          {empty && <tr><td colSpan={head.length} className="px-4 py-6 text-center text-slate-500">Nothing here yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function Label({ text, children, wide }: { text: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`text-xs text-slate-500 space-y-1 ${wide ? "flex-1 min-w-[200px]" : ""}`}>
      <span className="block">{text}</span>
      {children}
    </label>
  );
}

export default function FinancePage() {
  const [tab, setTab] = useState<Tab>("Overview");
  const [month, setMonth] = useState(thisMonth());

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
            <IndianRupee className="w-6 h-6 text-indigo-600" /> Finance
          </h1>
          <p className="text-slate-500 text-sm mt-1">Your income from schools, costs and profit</p>
        </div>
        <Label text="Month">
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth())} className="h-9" />
        </Label>
      </div>

      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm whitespace-nowrap border-b-2 -mb-px ${tab === t ? "border-indigo-600 text-indigo-700 font-medium" : "border-transparent text-slate-600 hover:text-slate-900"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && <Overview month={month} />}
      {tab === "Schools" && <Schools month={month} />}
      {tab === "Plans" && <Plans />}
      {tab === "Payments" && <Payments />}
      {tab === "Expenses" && <Expenses />}
      {tab === "Usage cost" && <Usage month={month} />}
    </div>
  );
}

/* ── Overview ─────────────────────────────────────────────── */

function Overview({ month }: { month: string }) {
  const { data: d, isLoading } = useQuery({
    queryKey: ["platform-overview", month],
    queryFn: () => platformApi.overview(month).then((r) => r.data),
  });
  if (isLoading || !d) return <p className="text-sm text-slate-500">Loading…</p>;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Received this month" value={rs(d.received)} icon={IndianRupee} subtitle={`This year (from ${d.fy_from}): ${rs(d.received_fy)}`} />
        <StatCard title="Expenses this month" value={rs(d.expenses)} icon={IndianRupee} subtitle={`This year: ${rs(d.expenses_fy)}`} />
        <StatCard title="Usage cost this month" value={rs(d.usage_cost)} icon={IndianRupee} subtitle="AI, SMS, WhatsApp, email at your rates" />
        <StatCard title="Profit this month" value={rs(d.profit)} icon={IndianRupee} subtitle="Received − expenses − usage cost" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Monthly recurring revenue" value={rs(d.mrr)} icon={IndianRupee} subtitle={`Yearly: ${rs(d.arr)}`} />
        <StatCard title="Schools on a plan" value={String(d.paying_schools)} icon={IndianRupee} subtitle={`${d.schools_without_plan} without a plan`} />
        <StatCard title="Renewals due (30 days)" value={String(d.dues.length)} icon={IndianRupee}
          subtitle={rs(d.dues.reduce((a: number, x: Any) => a + x.amount, 0)) + " expected"} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${card} p-5`}>
          <h2 className="font-semibold text-slate-900">Renewals due and overdue</h2>
          {d.dues.length === 0 && <p className="text-sm text-slate-500 mt-3">No renewals due in the next 30 days.</p>}
          <ul className="mt-3 divide-y divide-slate-100">
            {d.dues.map((x: Any) => (
              <li key={x.tenant_id} className="py-2 text-sm flex justify-between gap-3">
                <span>{x.school_name}</span>
                <span className={x.days_left < 0 ? "text-red-700 font-medium" : "text-amber-700"}>
                  {x.days_left < 0 ? `Overdue ${-x.days_left} days` : `In ${x.days_left} days`} · {rs(x.amount)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className={`${card} p-5`}>
          <h2 className="font-semibold text-slate-900">Expenses by category (this month)</h2>
          {d.expenses_by_category.length === 0 && <p className="text-sm text-slate-500 mt-3">No expenses this month.</p>}
          <ul className="mt-3 divide-y divide-slate-100">
            {d.expenses_by_category.map((x: Any) => (
              <li key={x.category} className="py-2 text-sm flex justify-between"><span>{x.category}</span><span>{rs(x.amount)}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ── Schools: plan, price, paid till, margin ──────────────── */

function Schools({ month }: { month: string }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["platform-billing", month], queryFn: () => platformApi.billing(month).then((r) => r.data) });
  const { data: plans } = useQuery({ queryKey: ["platform-plans"], queryFn: () => platformApi.plans().then((r) => r.data.plans as Any[]) });
  const [edit, setEdit] = useState<Any | null>(null);
  const save = useMutation({
    mutationFn: () => platformApi.setBilling(edit.tenant_id, {
      plan_id: edit.plan_id || null, billing_cycle: edit.billing_cycle, price: Number(edit.price) || 0,
      notes: edit.notes || null, apply_modules: !!edit.apply_modules,
    }),
    onSuccess: () => { toast.success("Saved."); setEdit(null); qc.invalidateQueries({ queryKey: ["platform-billing"] }); qc.invalidateQueries({ queryKey: ["platform-overview"] }); qc.invalidateQueries({ queryKey: ["modules"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const pickPlan = (id: string) => {
    const p = plans?.find((x) => x.id === id);
    setEdit({ ...edit, plan_id: id, price: p ? (edit.billing_cycle === "monthly" ? p.price_monthly : p.price_yearly) : edit.price });
  };
  const rows: Any[] = data?.schools ?? [];
  return (
    <div className="space-y-4">
      {edit && (
        <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
          <div className="w-full font-medium text-slate-900">{edit.school_name}</div>
          <Label text="Plan">
            <select className={field} value={edit.plan_id || ""} onChange={(e) => pickPlan(e.target.value)}>
              <option value="">No plan</option>
              {(plans ?? []).filter((p) => p.is_active || p.id === edit.plan_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Label>
          <Label text="Billing">
            <select className={field} value={edit.billing_cycle} onChange={(e) => setEdit({ ...edit, billing_cycle: e.target.value })}>
              <option value="yearly">Yearly</option><option value="monthly">Monthly</option>
            </select>
          </Label>
          <Label text="Price per cycle (₹, after discount)">
            <Input type="number" min={0} value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} className="h-9 w-40" />
          </Label>
          <Label text="Notes" wide>
            <Input value={edit.notes || ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} className="h-9" />
          </Label>
          <label className="text-sm text-slate-700 flex items-center gap-2">
            <input type="checkbox" checked={!!edit.apply_modules} onChange={(e) => setEdit({ ...edit, apply_modules: e.target.checked })} />
            Also switch this school&apos;s modules to the plan
          </label>
          <Button onClick={() => save.mutate()} disabled={save.isPending} className="bg-indigo-600 hover:bg-indigo-700 text-white">Save</Button>
          <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
        </div>
      )}
      <Table head={["School", "Plan", "Price", "Per month", "Paid till", "Paid this year", "Last payment", "Cost this month", "Margin this month", ""]}
        empty={!isLoading && rows.length === 0}>
        {rows.map((s) => (
          <tr key={s.tenant_id} className="hover:bg-slate-50">
            <td className="px-4 py-3 font-medium text-slate-800">{s.school_name}<div className="text-xs text-slate-500">{s.status}</div></td>
            <td className="px-4 py-3">{s.plan_name || <span className="text-amber-700">No plan</span>}</td>
            <td className="px-4 py-3 whitespace-nowrap">{s.plan_id ? `${rs(s.price)} / ${s.billing_cycle === "monthly" ? "month" : "year"}` : "—"}</td>
            <td className="px-4 py-3">{s.plan_id ? rs(s.monthly_value) : "—"}</td>
            <td className={`px-4 py-3 whitespace-nowrap ${s.days_left !== null && s.days_left < 0 ? "text-red-700 font-medium" : s.days_left !== null && s.days_left <= 30 ? "text-amber-700" : ""}`}>
              {s.ends_at ?? "—"}{s.days_left !== null && <div className="text-xs">{s.days_left < 0 ? `ended ${-s.days_left} days ago` : `${s.days_left} days left`}</div>}
            </td>
            <td className="px-4 py-3">{rs(s.paid_fy)}</td>
            <td className="px-4 py-3 whitespace-nowrap">{s.last_paid_on ?? "—"}</td>
            <td className="px-4 py-3">{rs(s.cost_this_month)}</td>
            <td className={`px-4 py-3 ${s.margin_this_month < 0 ? "text-red-700" : "text-emerald-700"}`}>{s.plan_id ? rs(s.margin_this_month) : "—"}</td>
            <td className="px-4 py-3"><Button variant="secondary" onClick={() => setEdit({ ...s })}>Set plan</Button></td>
          </tr>
        ))}
      </Table>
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
      const body = { ...form, price_monthly: Number(form.price_monthly) || 0, price_yearly: Number(form.price_yearly) || 0, description: form.description || null };
      return form.id ? platformApi.updatePlan(form.id, body) : platformApi.createPlan(body);
    },
    onSuccess: () => { toast.success("Plan saved."); setForm(null); qc.invalidateQueries({ queryKey: ["platform-plans"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="space-y-4">
      {!form && <Button onClick={() => setForm({ ...emptyPlan })} className="bg-indigo-600 hover:bg-indigo-700 text-white">New plan</Button>}
      {form && (
        <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
          <Label text="Plan name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9" /></Label>
          <Label text="Modules">
            <select className={field} value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}>
              <option value="basic">Basic modules</option><option value="advanced">Advanced (all modules)</option>
            </select>
          </Label>
          <Label text="Price per month (₹)"><Input type="number" min={0} value={form.price_monthly} onChange={(e) => setForm({ ...form, price_monthly: e.target.value })} className="h-9 w-36" /></Label>
          <Label text="Price per year (₹)"><Input type="number" min={0} value={form.price_yearly} onChange={(e) => setForm({ ...form, price_yearly: e.target.value })} className="h-9 w-36" /></Label>
          <Label text="Description" wide><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="h-9" /></Label>
          <label className="text-sm text-slate-700 flex items-center gap-2">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Can be sold
          </label>
          <Button onClick={() => save.mutate()} disabled={save.isPending || form.name.trim().length < 2} className="bg-indigo-600 hover:bg-indigo-700 text-white">Save plan</Button>
          <Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
        </div>
      )}
      {!isLoading && (plans ?? []).length === 0 && <p className="text-sm text-slate-500">No plans yet. Make your Basic and Advanced plans with your prices.</p>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {(plans ?? []).map((p) => (
          <div key={p.id} className={`${card} p-5 ${p.is_active ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">{p.name} {!p.is_active && <span className="text-xs text-slate-500">(not sold)</span>}</h3>
                <p className="text-sm text-slate-600 mt-1">{rs(p.price_monthly)} / month · {rs(p.price_yearly)} / year · {p.schools} schools</p>
                {p.description && <p className="text-sm text-slate-500 mt-1">{p.description}</p>}
              </div>
              <Button variant="secondary" onClick={() => setForm({ ...p })}>Edit</Button>
            </div>
            <p className="text-xs font-medium text-slate-500 mt-4 uppercase">Includes ({p.tier === "advanced" ? "all modules" : "basic modules"})</p>
            <p className="text-sm text-slate-700 mt-1">{p.modules.join(" · ")}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Payments received from schools ───────────────────────── */

function Payments() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["platform-payments"], queryFn: () => platformApi.payments().then((r) => r.data.payments as Any[]) });
  const { data: schools } = useQuery({ queryKey: ["platform-billing", "list"], queryFn: () => platformApi.billing().then((r) => r.data.schools as Any[]) });
  const [form, setForm] = useState<Any | null>(null);
  const refresh = () => ["platform-payments", "platform-overview", "platform-billing", "god-mode-dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const save = useMutation({
    mutationFn: () => platformApi.recordPayment({
      ...form, amount: Number(form.amount), reference: form.reference || null, note: form.note || null,
      period_from: form.period_from || null, period_to: form.period_to || null,
    }),
    onSuccess: (r) => { toast.success(`Saved as ${r.data.receipt_no}${r.data.end_date_moved ? ". School's end date moved." : "."}`); setForm(null); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => platformApi.cancelPayment(id, reason),
    onSuccess: () => { toast.success("Payment cancelled."); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const pickSchool = (id: string) => {
    const s = schools?.find((x) => x.tenant_id === id);
    setForm({ ...form, tenant_id: id, amount: s?.price || form.amount });
  };
  const rows = data ?? [];
  return (
    <div className="space-y-4">
      {!form && <Button onClick={() => setForm({ tenant_id: "", amount: "", paid_on: today(), mode: "upi", reference: "", period_from: "", period_to: "", note: "" })}
        className="bg-indigo-600 hover:bg-indigo-700 text-white">Record payment</Button>}
      {form && (
        <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
          <Label text="School">
            <select className={field} value={form.tenant_id} onChange={(e) => pickSchool(e.target.value)}>
              <option value="">Choose school</option>
              {(schools ?? []).map((s) => <option key={s.tenant_id} value={s.tenant_id}>{s.school_name}</option>)}
            </select>
          </Label>
          <Label text="Amount (₹)"><Input type="number" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="h-9 w-32" /></Label>
          <Label text="Paid on"><Input type="date" value={form.paid_on} onChange={(e) => setForm({ ...form, paid_on: e.target.value })} className="h-9" /></Label>
          <Label text="Mode">
            <select className={field} value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
              {["upi", "bank", "cash", "cheque", "other"].map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
            </select>
          </Label>
          <Label text="Reference / UTR"><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} className="h-9" /></Label>
          <Label text="For period from"><Input type="date" value={form.period_from} onChange={(e) => setForm({ ...form, period_from: e.target.value })} className="h-9" /></Label>
          <Label text="Paid till"><Input type="date" value={form.period_to} onChange={(e) => setForm({ ...form, period_to: e.target.value })} className="h-9" /></Label>
          <Label text="Note" wide><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="h-9" /></Label>
          <p className="w-full text-xs text-slate-500">&quot;Paid till&quot; moves the school&apos;s end date forward, and a trial school becomes active.</p>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !form.tenant_id || !(Number(form.amount) > 0)} className="bg-indigo-600 hover:bg-indigo-700 text-white">Save payment</Button>
          <Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
        </div>
      )}
      <Table head={["Receipt", "School", "Amount", "Paid on", "Mode", "Reference", "Period", "Note", ""]} empty={!isLoading && rows.length === 0}>
        {rows.map((p) => (
          <tr key={p.id} className={p.cancelled ? "text-slate-400 line-through" : "hover:bg-slate-50"}>
            <td className="px-4 py-3 whitespace-nowrap font-medium">{p.receipt_no}</td>
            <td className="px-4 py-3">{p.school_name}</td>
            <td className="px-4 py-3">{rs(p.amount)}</td>
            <td className="px-4 py-3 whitespace-nowrap">{p.paid_on}</td>
            <td className="px-4 py-3 uppercase">{p.mode}</td>
            <td className="px-4 py-3">{p.reference}</td>
            <td className="px-4 py-3 whitespace-nowrap text-xs">{p.period_from || p.period_to ? `${p.period_from ?? "…"} to ${p.period_to ?? "…"}` : ""}</td>
            <td className="px-4 py-3 text-xs">{p.cancelled ? `Cancelled: ${p.cancel_reason}` : p.note}</td>
            <td className="px-4 py-3">
              {!p.cancelled && <Button variant="secondary" onClick={() => {
                const reason = window.prompt(`Cancel ${p.receipt_no}? Write the reason:`);
                if (reason && reason.trim().length >= 3) cancel.mutate({ id: p.id, reason: reason.trim() });
              }}>Cancel</Button>}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

/* ── Platform expenses ────────────────────────────────────── */

function Expenses() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["platform-expenses"], queryFn: () => platformApi.expenses().then((r) => r.data) });
  const { data: schools } = useQuery({ queryKey: ["platform-billing", "list"], queryFn: () => platformApi.billing().then((r) => r.data.schools as Any[]) });
  const [form, setForm] = useState<Any | null>(null);
  const refresh = () => ["platform-expenses", "platform-overview", "platform-billing"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const save = useMutation({
    mutationFn: () => platformApi.addExpense({ ...form, amount: Number(form.amount), tenant_id: form.tenant_id || null, paid_to: form.paid_to || null, note: form.note || null }),
    onSuccess: () => { toast.success("Expense saved."); setForm(null); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => platformApi.cancelExpense(id, reason),
    onSuccess: () => { toast.success("Expense cancelled."); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows: Any[] = data?.expenses ?? [];
  return (
    <div className="space-y-4">
      {!form && <Button onClick={() => setForm({ category: data?.categories?.[0] ?? "Other", amount: "", spent_on: today(), paid_to: "", tenant_id: "", note: "" })}
        className="bg-indigo-600 hover:bg-indigo-700 text-white">Add expense</Button>}
      {form && (
        <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
          <Label text="Category">
            <select className={field} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {(data?.categories ?? []).map((c: string) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Label>
          <Label text="Amount (₹)"><Input type="number" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="h-9 w-32" /></Label>
          <Label text="Date"><Input type="date" value={form.spent_on} onChange={(e) => setForm({ ...form, spent_on: e.target.value })} className="h-9" /></Label>
          <Label text="Paid to (e.g. Render, Supabase)"><Input value={form.paid_to} onChange={(e) => setForm({ ...form, paid_to: e.target.value })} className="h-9" /></Label>
          <Label text="For one school (optional)">
            <select className={field} value={form.tenant_id} onChange={(e) => setForm({ ...form, tenant_id: e.target.value })}>
              <option value="">Whole platform</option>
              {(schools ?? []).map((s) => <option key={s.tenant_id} value={s.tenant_id}>{s.school_name}</option>)}
            </select>
          </Label>
          <Label text="Note" wide><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="h-9" /></Label>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !(Number(form.amount) > 0)} className="bg-indigo-600 hover:bg-indigo-700 text-white">Save expense</Button>
          <Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
        </div>
      )}
      <Table head={["Date", "Category", "Amount", "Paid to", "School", "Note", ""]} empty={!isLoading && rows.length === 0}>
        {rows.map((x) => (
          <tr key={x.id} className={x.cancelled ? "text-slate-400 line-through" : "hover:bg-slate-50"}>
            <td className="px-4 py-3 whitespace-nowrap">{x.spent_on}</td>
            <td className="px-4 py-3">{x.category}</td>
            <td className="px-4 py-3">{rs(x.amount)}</td>
            <td className="px-4 py-3">{x.paid_to}</td>
            <td className="px-4 py-3">{x.school_name || "Platform"}</td>
            <td className="px-4 py-3 text-xs">{x.cancelled ? `Cancelled: ${x.cancel_reason}` : x.note}</td>
            <td className="px-4 py-3">
              {!x.cancelled && <Button variant="secondary" onClick={() => {
                const reason = window.prompt("Cancel this expense? Write the reason:");
                if (reason && reason.trim().length >= 3) cancel.mutate({ id: x.id, reason: reason.trim() });
              }}>Cancel</Button>}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

/* ── Usage cost per school + your rates ───────────────────── */

const RATE_FIELDS = [
  ["ai_input_per_million", "AI: ₹ per 1 million input tokens"],
  ["ai_output_per_million", "AI: ₹ per 1 million output tokens"],
  ["sms_each", "₹ per SMS"],
  ["whatsapp_each", "₹ per WhatsApp message"],
  ["email_each", "₹ per email"],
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
  return (
    <div className="space-y-4">
      <div className={`${card} p-4`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold text-slate-900">Your rates</h2>
          {!rates && data && <Button variant="secondary" onClick={() => setRates(Object.fromEntries(RATE_FIELDS.map(([k]) => [k, String(data.rates[k] ?? 0)])))}>Edit rates</Button>}
        </div>
        <p className="text-xs text-slate-500 mt-1">Enter what your providers charge you. Usage cost = usage × these rates.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          {RATE_FIELDS.map(([k, label]) => (
            <Label key={k} text={label}>
              {rates
                ? <Input type="number" min={0} step="0.01" value={rates[k]} onChange={(e) => setRates({ ...rates, [k]: e.target.value })} className="h-9 w-36" />
                : <div className="h-9 flex items-center text-sm text-slate-800">{rs(data?.rates?.[k])}</div>}
            </Label>
          ))}
          {rates && <>
            <Button onClick={() => save.mutate()} disabled={save.isPending} className="bg-indigo-600 hover:bg-indigo-700 text-white">Save rates</Button>
            <Button variant="secondary" onClick={() => setRates(null)}>Cancel</Button>
          </>}
        </div>
      </div>
      <p className="text-xs text-slate-500">
        AI is not connected yet, so AI usage is 0 until it is. SMS, WhatsApp and email count only messages the system logs.
        Fixed costs (server, database, domain) go in Expenses.
      </p>
      <Table head={["School", "AI papers made", "AI tokens (in / out)", "AI cost", "SMS", "WhatsApp", "Email", "Total cost"]} empty={!isLoading && rows.length === 0}>
        {rows.map((u) => (
          <tr key={u.tenant_id} className="hover:bg-slate-50">
            <td className="px-4 py-3 font-medium text-slate-800">{u.school_name}</td>
            <td className="px-4 py-3">{u.ai_generations ?? 0}</td>
            <td className="px-4 py-3 whitespace-nowrap">{formatIndianNumber(u.ai_input_tokens ?? 0)} / {formatIndianNumber(u.ai_output_tokens ?? 0)}</td>
            <td className="px-4 py-3">{rs(u.ai_cost)}</td>
            <td className="px-4 py-3">{u.sms_count ?? 0} · {rs(u.sms_cost)}</td>
            <td className="px-4 py-3">{u.whatsapp_count ?? 0} · {rs(u.whatsapp_cost)}</td>
            <td className="px-4 py-3">{u.email_count ?? 0} · {rs(u.email_cost)}</td>
            <td className="px-4 py-3 font-medium">{rs(u.total_cost)}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
