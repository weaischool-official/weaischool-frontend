// Super Admin Finance: your income from schools, plans, payments, expenses, usage cost and profit.
// Backend: routers/platform_finance.py (/platform/...).

"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Crown, IndianRupee, Receipt, Repeat, School, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";
import { platformApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LoadError } from "@/components/shared/LoadError";
import { StatCard } from "@/components/shared/StatCard";
import { formatCurrency, formatIndianNumber } from "@/lib/utils";
import { Figures } from "@/components/shared/Figures";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const TABS = ["Overview", "Schools", "Payments", "Expenses", "Plans"] as const;
type Tab = (typeof TABS)[number];

/* ── small helpers ────────────────────────────────────────── */

const rs = (n: number | null | undefined) => formatCurrency(Math.round((n ?? 0) * 100) / 100);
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
  const d = parse(s), end = new Date(d.getFullYear(), d.getMonth() + (cycle === "monthly" ? 1 : 12), d.getDate());
  if (end.getDate() === d.getDate()) end.setDate(end.getDate() - 1);
  else end.setDate(0); // 31 Jan + 1 month: the last day of February, not 2 March
  return iso(end);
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
      open={!!what} onClose={onClose} onSave={() => onConfirm(reason.trim())}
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
  // useSearchParams needs a Suspense boundary (Next docs: use-search-params, Prerendering)
  return <Suspense><Finance /></Suspense>;
}

function Finance() {
  const params = useSearchParams();
  const pay = params.get("pay"); // from the Dashboard: "Record payment" for this school
  // The open tab is in the address, so a refresh or a saved link opens it again
  const tab: Tab = TABS.find((t) => t === params.get("tab")) ?? (pay ? "Payments" : "Overview");
  const setTab = (t: Tab) => window.history.replaceState(null, "", `?tab=${t}`);
  const [month, setMonth] = useState(thisMonth());
  const [payFor, setPayFor] = useState<string | null>(pay); // open "Record payment" for this school
  const billing = useBilling(month);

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

      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto overflow-y-hidden [scrollbar-width:none]" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setPayFor(null); }}
            className={`px-4 py-2 text-sm whitespace-nowrap border-b-2 -mb-px ${tab === t ? "border-indigo-600 text-indigo-700 font-medium" : "border-transparent text-slate-600 hover:text-slate-900"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && <Overview month={month} onRecord={recordPayment} goSchools={() => setTab("Schools")} />}
      {tab === "Schools" && <Schools month={month} onRecord={recordPayment} />}
      {tab === "Payments" && payFor && billing.isPending && <Loading />}
      {tab === "Payments" && !(payFor && billing.isPending) && <Payments month={month} payFor={payFor} />}
      {tab === "Expenses" && <Expenses month={month} />}
      {tab === "Plans" && <Plans />}
    </div>
  );
}

/* ── Overview ─────────────────────────────────────────────── */

function Overview({ month, onRecord, goSchools }: { month: string; onRecord: (id: string) => void; goSchools: () => void }) {
  const { data: d, isError, refetch } = useQuery({
    queryKey: ["platform-overview", month],
    queryFn: () => platformApi.overview(month).then((r) => r.data),
  });
  if (isError && !d) return <LoadError onRetry={refetch} />;
  if (!d) return <Loading />;
  const unpaid = d.dues.filter((x: Any) => x.unpaid);
  const overdue = d.dues.filter((x: Any) => !x.unpaid && x.days_left < 0);
  const soon = d.dues.filter((x: Any) => !x.unpaid && x.days_left >= 0);
  const maxCat = Math.max(1, ...d.expenses_by_category.map((x: Any) => x.amount));
  const fy = fmtDate(d.fy_from);
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-medium text-slate-500">{monthLabel(month)}</h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <StatCard title="Received from schools" value={rs(d.received)} icon={Wallet} subtitle={`Since ${fy}: ${rs(d.received_fy)}`} />
          <StatCard title="Expenses" value={rs(d.expenses)} icon={Receipt} subtitle={`Since ${fy}: ${rs(d.expenses_fy)}`} />
          <StatCard title="Profit (cash)" value={rs(d.profit)} icon={TrendingUp}
            subtitle={d.profit < 0 ? "Loss: you spent more than you received" : "Received − expenses"} />
        </div>
        <p className="text-xs text-slate-500">
          Cash profit counts money on the day it came in, so a yearly payment makes one month look big.
          Use monthly income below for the steady picture.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <StatCard title="Monthly income from plans" value={rs(d.mrr)} icon={Repeat} subtitle={`${rs(d.arr)} a year, from active schools`} />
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

/* ── Schools: students × rate per student = monthly bill ── */

function Schools({ month, onRecord }: { month: string; onRecord: (id: string) => void }) {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useBilling(month);
  const { data: plans } = useQuery({ queryKey: ["platform-plans"], queryFn: () => platformApi.plans().then((r) => r.data.plans as Any[]) });
  const [edit, setEdit] = useState<Any | null>(null);
  const save = useMutation({
    mutationFn: () => platformApi.setBilling(edit.tenant_id, {
      plan_id: edit.plan_id || null, billing_cycle: edit.billing_cycle, rate_per_student: Number(edit.rate_per_student) || 0,
      notes: edit.notes || null, apply_modules: !!edit.apply_modules,
    }),
    onSuccess: () => {
      toast.success("Saved."); setEdit(null);
      ["platform-billing", "platform-overview", "platform-plans", "modules"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const [till, setTill] = useState<Any | null>(null); // correcting one school's paid-till date
  const saveTill = useMutation({
    mutationFn: () => platformApi.setPaidTill(till.tenant_id, { paid_till: till.none ? null : till.date, reason: till.reason.trim() }),
    onSuccess: () => {
      toast.success("Paid-till date changed."); setTill(null);
      ["platform-billing", "platform-overview", "god-mode-dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const newTill = till?.none ? null : till?.date;
  const rows: Any[] = data ?? [];
  const totalMonth = rows.reduce((a, s) => a + (s.plan_id ? s.monthly_value : 0), 0);
  const totalStudents = rows.reduce((a, s) => a + (s.students ?? 0), 0);
  const [find, setFind] = useState("");
  const shown = rows.filter((s) => s.school_name.toLowerCase().includes(find.trim().toLowerCase()));
  const editMonthly = edit ? (edit.students ?? 0) * (Number(edit.rate_per_student) || 0) : 0;
  if (isError && !data) return <LoadError onRetry={refetch} />;
  return (
    <div className="space-y-4">
      <div className={`${card} p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <p className="text-sm text-slate-500">Total per month from all schools</p>
          <p className="text-3xl font-semibold text-slate-900 mt-1"><Figures value={rs(totalMonth)} /></p>
        </div>
        <p className="text-sm text-slate-600">{plural(totalStudents, "active student")} in {plural(rows.length, "school")} · {rs(totalMonth * 12)} a year</p>
      </div>
      <p className="text-xs text-slate-500">Each school pays: active students in the ERP × its rate per student, every month. The count changes as the school adds or removes students.</p>

      {rows.length > 5 && <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a school…" aria-label="Find a school" className="h-9 max-w-sm" />}
      {isLoading && <Loading />}
      {rows.length > 0 && shown.length === 0 && <p className="text-sm text-slate-500">No school found for &quot;{find}&quot;.</p>}
      {!isLoading && rows.length === 0 && <p className="text-sm text-slate-500">No schools yet.</p>}
      <div className="space-y-3">
        {shown.map((s) => (
          <div key={s.tenant_id} className={`${card} p-4`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{s.school_name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                  <Status s={s.status} />
                  <span className={`rounded-full px-2 py-0.5 font-medium ${s.plan_name ? "bg-indigo-50 text-indigo-700" : "bg-amber-50 text-amber-700"}`}>{s.plan_name || "No plan"}</span>
                  {s.custom_modules && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-700" title="Modules differ from what the plan includes">Custom modules</span>}
                  <span className="text-slate-500">pays {s.billing_cycle === "monthly" ? "monthly" : "yearly"}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setEdit({ ...s, rate_per_student: s.rate_per_student || "", apply_modules: false })}>Edit</Button>
                <Button variant="secondary" onClick={() => onRecord(s.tenant_id)}>Record payment</Button>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
              <div><dt className="text-xs text-slate-500">Students</dt><dd className="text-lg font-semibold text-slate-900">{formatIndianNumber(s.students ?? 0)}</dd></div>
              <div><dt className="text-xs text-slate-500">Rate per student</dt>
                <dd className={`text-lg font-semibold ${s.rate_per_student ? "text-slate-900" : "text-amber-700"}`}>{s.rate_per_student ? `${rs(s.rate_per_student)}` : "Not set"}<span className="text-xs font-normal text-slate-500"> / month</span></dd></div>
              <div><dt className="text-xs text-slate-500">Per month</dt>
                <dd className="text-lg font-semibold text-indigo-700">{rs(s.monthly_value)}</dd>
                <dd className="text-xs text-slate-500">{formatIndianNumber(s.students ?? 0)} × {rs(s.rate_per_student)}</dd></div>
              <div><dt className="text-xs text-slate-500">Paid till</dt>
                <dd className={`font-medium ${s.unpaid || (s.days_left !== null && s.days_left < 0) ? "text-red-700" : s.days_left !== null && s.days_left <= 30 ? "text-amber-700" : "text-slate-900"}`}>
                  {s.unpaid ? "Not paid yet" : fmtDate(s.ends_at)}</dd>
                {s.days_left !== null && <dd className="text-xs text-slate-500">{daysText(s.days_left)}</dd>}
                <dd><button type="button" aria-label={`Correct paid-till date of ${s.school_name}`} className="text-xs text-indigo-700 underline"
                  onClick={() => setTill({ ...s, date: s.ends_at || "", none: false, reason: "" })}>Correct date</button></dd></div>
              <div><dt className="text-xs text-slate-500">Paid since April</dt><dd className="font-medium text-slate-900">{rs(s.paid_fy)}</dd>
                <dd className="text-xs text-slate-500">{s.last_paid_on ? `last ${fmtDate(s.last_paid_on)}` : "no payment yet"}</dd></div>
            </dl>
          </div>
        ))}
      </div>

      <Modal title={edit?.school_name ?? ""} desc="Plan, how often the school pays, and its rate per student." open={!!edit} onClose={() => setEdit(null)}
        onSave={() => save.mutate()} saving={save.isPending} ok={!!edit}>
        {edit && <>
          <Field text="Plan">
            <select className={field} value={edit.plan_id || ""} onChange={(e) => {
              const p = plans?.find((x) => x.id === e.target.value);
              setEdit({ ...edit, plan_id: e.target.value, rate_per_student: edit.rate_per_student || p?.rate_per_student || "" });
            }}>
              <option value="">No plan</option>
              {(plans ?? []).filter((p) => p.is_active || p.id === edit.plan_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field text="Pays">
            <select className={field} value={edit.billing_cycle} onChange={(e) => setEdit({ ...edit, billing_cycle: e.target.value })}>
              <option value="yearly">Yearly</option><option value="monthly">Monthly</option>
            </select>
          </Field>
          <Field text="Rate per student per month (₹)" full
            hint={`${formatIndianNumber(edit.students ?? 0)} students × ${rs(Number(edit.rate_per_student) || 0)} = ${rs(editMonthly)} per month${edit.billing_cycle === "yearly" ? `, ${rs(editMonthly * 12)} per year` : ""}`}>
            <Input type="number" min={0} step="0.01" value={edit.rate_per_student} onChange={(e) => setEdit({ ...edit, rate_per_student: e.target.value })} className="h-9" />
          </Field>
          <Field text="Notes" full><Input value={edit.notes || ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} className="h-9" /></Field>
          <label className="sm:col-span-2 text-sm text-slate-700 flex items-center gap-2">
            <input type="checkbox" checked={!!edit.apply_modules} disabled={!edit.plan_id} onChange={(e) => setEdit({ ...edit, apply_modules: e.target.checked })} />
            Also switch this school&apos;s modules to what the plan includes
          </label>
        </>}
      </Modal>

      <Modal title={`Correct paid-till date: ${till?.school_name ?? ""}`} desc="Use this when the date is wrong. For money received, use Record payment. Payments stay as they are."
        open={!!till} onClose={() => setTill(null)} onSave={() => saveTill.mutate()} saving={saveTill.isPending} saveText="Change date"
        ok={!!till && (till.none || !!till.date) && newTill !== till.ends_at && till.reason.trim().length >= 3}>
        {till && <>
          <Field text="Paid till" hint={`Now: ${till.ends_at ? fmtDate(till.ends_at) : "not paid yet"}`}>
            <Input type="date" min="2020-01-01" value={till.none ? "" : till.date} disabled={till.none} onChange={(e) => setTill({ ...till, date: e.target.value })} className="h-9" />
          </Field>
          {till.ends_at && <label className="text-sm text-slate-700 flex items-center gap-2">
            <input type="checkbox" checked={till.none} onChange={(e) => setTill({ ...till, none: e.target.checked })} /> Not paid yet (no date)
          </label>}
          <Field text="Reason" hint="At least 3 letters. It is kept in the activity log with your name." full>
            <Input value={till.reason} maxLength={500} onChange={(e) => setTill({ ...till, reason: e.target.value })} className="h-9" />
          </Field>
        </>}
      </Modal>
    </div>
  );
}

/* ── Payments received from schools ───────────────────────── */

function Payments({ month, payFor }: { month: string; payFor: string | null }) {
  const qc = useQueryClient();
  const range = monthRange(month);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["platform-payments", month], queryFn: () => platformApi.payments(range).then((r) => r.data.payments as Any[]) });
  const { data: schools } = useBilling(month);
  const [cancelling, setCancelling] = useState<Any | null>(null);
  const refresh = () => ["platform-payments", "platform-overview", "platform-billing", "god-mode-dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  // Fill amount and "paid for" period from the school's plan: from the day after its current end (or the payment day).
  const fill = (f: Any, tenantId: string, paidOn: string) => {
    const s = schools?.find((x) => x.tenant_id === tenantId);
    if (!s) return { ...f, tenant_id: tenantId, paid_on: paidOn };
    const from = s.ends_at && s.ends_at >= paidOn ? addDays(s.ends_at, 1) : paidOn;
    return { ...f, tenant_id: tenantId, paid_on: paidOn, amount: s.price || (f.tenant_id ? "" : f.amount), // another school: not the last one's amount and dates
      period_from: s.plan_id ? from : "", period_to: s.plan_id ? addCycle(from, s.billing_cycle) : "" };
  };
  const blank = { tenant_id: "", amount: "", paid_on: today(), mode: "upi", reference: "", period_from: "", period_to: "", note: "" };
  // Opened from "Record payment": the page waits for the school list first.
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
      else if (d.had_period) toast.warning("Payment cancelled. Its paid-till date was not moved back: check it in the Schools tab.");
      else toast.success("Payment cancelled.");
      setCancelling(null); refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows = data ?? [];
  const total = rows.filter((p) => !p.cancelled).reduce((a, p) => a + p.amount, 0);
  const sel = schools?.find((x) => x.tenant_id === form?.tenant_id);
  const badPeriod = form?.period_from && form?.period_to && form.period_to < form.period_from;
  if (isError && !data) return <LoadError onRetry={refetch} />;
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
            <td className={`${td} min-w-28 text-xs`}>{p.period_from || p.period_to ? `${fmtDate(p.period_from)} – ${fmtDate(p.period_to)}` : "—"}</td>
            <td className={`${td} min-w-36 wrap-anywhere text-xs`}>{p.cancelled ? <span className="text-red-700">Cancelled: {p.cancel_reason}</span> : p.note}</td>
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
          <Field text="Amount (₹)"><Input type="number" min={1} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="h-9" /></Field>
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
      <CancelModal key={cancelling?.id ?? ""} what={cancelling?.receipt_no ?? null} onClose={() => setCancelling(null)} onConfirm={(r) => cancel.mutate(r)} saving={cancel.isPending} />
    </div>
  );
}

/* ── Platform expenses ────────────────────────────────────── */

function Expenses({ month }: { month: string }) {
  const qc = useQueryClient();
  const range = monthRange(month);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["platform-expenses", month], queryFn: () => platformApi.expenses(range).then((r) => r.data) });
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
  if (isError && !data) return <LoadError onRetry={refetch} />;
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
            <td className={`${td} min-w-36 wrap-anywhere text-xs`}>{x.cancelled ? <span className="text-red-700">Cancelled: {x.cancel_reason}</span> : x.note}</td>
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
          <Field text="Amount (₹)"><Input type="number" min={1} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="h-9" /></Field>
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
      <CancelModal key={cancelling?.id ?? ""} what={cancelling ? `expense of ${rs(cancelling.amount)}` : null} onClose={() => setCancelling(null)} onConfirm={(r) => cancel.mutate(r)} saving={cancel.isPending} />
    </div>
  );
}

/* ── Plans ────────────────────────────────────────────────── */

const emptyPlan = { name: "", tier: "basic", rate_per_student: "", description: "", is_active: true };

function Plans() {
  const qc = useQueryClient();
  const { data: plans, isLoading, isError, refetch } = useQuery({ queryKey: ["platform-plans"], queryFn: () => platformApi.plans().then((r) => r.data.plans as Any[]) });
  const [form, setForm] = useState<Any | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const body = { name: form.name.trim(), tier: form.tier, rate_per_student: Number(form.rate_per_student) || 0,
        description: form.description || null, is_active: form.is_active };
      return form.id ? platformApi.updatePlan(form.id, body) : platformApi.createPlan(body);
    },
    onSuccess: (r) => {
      const n = r.data?.schools_repriced ?? 0;
      toast.success(n ? `Plan saved. New rate applied to ${plural(n, "school")} that used the old rate.` : "Plan saved.");
      setForm(null); ["platform-plans", "platform-billing", "platform-overview"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => platformApi.deletePlan(id),
    onSuccess: () => { toast.success("Plan deleted."); qc.invalidateQueries({ queryKey: ["platform-plans"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (isError && !plans) return <LoadError onRetry={refetch} />;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm text-slate-600">A plan decides which modules a school gets. Each school&apos;s own rate is set in the Schools tab.</p>
        <Button onClick={() => setForm({ ...emptyPlan })} className={primary}>New plan</Button>
      </div>
      {!isLoading && (plans ?? []).length === 0 && <p className="text-sm text-slate-500">No plans yet.</p>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {(plans ?? []).map((p) => {
          const top = p.tier === "advanced";
          return (
            <div key={p.id} className={`rounded-2xl border-2 bg-white overflow-hidden flex flex-col ${top ? "border-indigo-500 shadow-md" : "border-slate-200"} ${p.is_active ? "" : "opacity-60"}`}>
              <div className={`p-6 ${top ? "bg-gradient-to-br from-indigo-600 to-violet-600 text-white" : "bg-slate-50"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className={`text-xs font-semibold uppercase tracking-wider ${top ? "text-indigo-100" : "text-slate-500"}`}>
                      {top ? "All modules" : "Basic modules"}{!p.is_active && " · not sold now"}
                    </p>
                    <h3 className="mt-1 text-2xl font-bold flex items-center gap-2">
                      {top && <Crown className="w-5 h-5 text-amber-300" aria-hidden="true" />}{p.name}
                    </h3>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {!p.schools && <Button variant="secondary" disabled={remove.isPending}
                      onClick={() => { if (confirm(`Delete the plan "${p.name}"? No school is on it. This cannot be undone.`)) remove.mutate(p.id); }}>Delete</Button>}
                    <Button variant="secondary" onClick={() => setForm({ ...p, rate_per_student: p.rate_per_student || "" })}>Edit</Button>
                  </div>
                </div>
                <p className="mt-4">
                  {p.rate_per_student
                    ? <><span className="text-3xl font-bold"><Figures value={rs(p.rate_per_student)} /></span><span className={top ? "text-indigo-100" : "text-slate-500"}> per student / month</span></>
                    : <span className={top ? "text-amber-200" : "text-amber-700"}>Default rate not set (Edit)</span>}
                </p>
                <p className={`mt-1 text-sm ${top ? "text-indigo-100" : "text-slate-600"}`}>{plural(p.schools, "school")} on this plan · {p.modules.length} modules</p>
              </div>
              <div className="p-6 flex-1">
                {p.description && <p className="text-sm text-slate-600 mb-4">{p.description}</p>}
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                  {p.modules.map((m: string) => (
                    <li key={m} className="flex items-center gap-2 text-sm text-slate-700">
                      <Check className={`w-4 h-4 shrink-0 ${top ? "text-indigo-600" : "text-emerald-600"}`} aria-hidden="true" />{m}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}
      </div>

      <Modal title={form?.id ? `Edit ${form.name}` : "New plan"} open={!!form} onClose={() => setForm(null)} onSave={() => save.mutate()}
        saving={save.isPending} ok={!!form && form.name.trim().length >= 2}>
        {form && <>
          <Field text="Plan name"><Input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9" /></Field>
          <Field text="Modules">
            <select className={field} value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}>
              <option value="basic">Basic modules</option><option value="advanced">All modules</option>
            </select>
          </Field>
          <Field text="Default rate per student per month (₹)" full
            hint="Filled in for new schools on this plan. Schools that still use the old default rate move to the new one; schools with their own rate keep it.">
            <Input type="number" min={0} step="0.01" value={form.rate_per_student} onChange={(e) => setForm({ ...form, rate_per_student: e.target.value })} className="h-9" />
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
