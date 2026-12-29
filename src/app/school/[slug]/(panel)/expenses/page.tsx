"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Ban, CalendarClock, CalendarDays, Loader2, Plus, Printer, Search, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { StatCard } from "@/components/shared/StatCard";
import { Figures } from "@/components/shared/Figures";

// ─── Types (shapes from backend /expenses, routers/expense_desk.py) ───
interface Expense { id: string; voucher_no: string; category: string; amount: number; paid_on: string; mode: string; reference: string; paid_to: string; bill_no: string; note: string; entered_by: string; cancelled: boolean; cancel_reason: string; cancelled_by: string; cancelled_on: string | null }
interface Voucher extends Expense { school: { name: string; address: string; phone: string } }
interface ListData { expenses: Expense[]; limited: boolean; total: number; by_category: Record<string, number>; by_mode: Record<string, number>; categories: string[] }
interface Summary { today: number; this_month: number; last_month: number; this_year: number }

const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", cheque: "Cheque", bank_transfer: "Bank transfer", dd: "Demand draft" };
const NEW_TYPE = "__new__";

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
const label = "text-sm text-slate-700 font-medium space-y-1.5 min-w-0";

export default function ExpensesPage() {
  const [from, setFrom] = useState(todayISO().slice(0, 8) + "01");
  const [to, setTo] = useState(todayISO());
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState<ListData | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [adding, setAdding] = useState(false);
  const [voucher, setVoucher] = useState<Voucher | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let stale = false; // an older, slower answer must not replace a newer one
    const timer = setTimeout(async () => {
      try {
        const res = await api.get("/expenses", { params: { from, to, category, q } });
        if (!stale) setData(res.data.data);
      } catch (e) {
        if (!stale) toast.error(err(e, "Could not load expenses"));
      }
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [from, to, category, q, reloadKey]);

  const loadSummary = useCallback(async () => {
    try {
      setSummary((await api.get("/expenses/summary")).data.data);
    } catch {
      /* summary is optional */
    }
  }, []);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  const changed = () => { setReloadKey((k) => k + 1); loadSummary(); };
  const open = async (id: string) => {
    try {
      setVoucher((await api.get(`/expenses/${id}`)).data.data);
    } catch (e) {
      toast.error(err(e, "Could not open voucher"));
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
            <Wallet className="w-6 h-6" />
            Expenses
          </h1>
          <p className="text-sm text-slate-500 mt-1">Write every school expense here and see where the money goes</p>
        </div>
        <button type="button" className={btnPrimary} onClick={() => setAdding(true)}><Plus className="w-4 h-4" />Add expense</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Today" value={rupees(summary?.today ?? 0)} icon={Wallet} />
        <StatCard title="This month" value={rupees(summary?.this_month ?? 0)} icon={CalendarClock} />
        <StatCard title="Last month" value={rupees(summary?.last_month ?? 0)} icon={CalendarDays} />
        <StatCard title="This year" value={rupees(summary?.this_year ?? 0)} subtitle="From 1 April" icon={CalendarDays} />
      </div>

      <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
        <label className={label}>From<input type="date" className={`${input} w-full`} value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
        <label className={label}>To<input type="date" className={`${input} w-full`} value={to} min={from} max={todayISO()} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        <label className={label}>Type
          <select className={`${input} w-full`} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All types</option>
            {(data?.categories || []).map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className={`${label} flex-1 basis-48`}>Search
          <span className="relative block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
            <input className={`${input} w-full pl-9`} value={q} maxLength={60} placeholder="Name, bill or voucher no" onChange={(e) => setQ(e.target.value)} />
          </span>
        </label>
        <div className="sm:text-right">
          <p className="text-xs text-slate-500">Total</p>
          <p className="text-2xl font-semibold text-slate-900"><Figures value={rupees(data?.total ?? 0)} /></p>
          <p className="text-xs text-slate-500">{Object.entries(data?.by_mode || {}).map(([m, v]) => `${MODE[m] || m} ${rupees(v)}`).join(" · ") || "No expenses"}</p>
        </div>
      </div>

      {data && Object.keys(data.by_category).length > 0 ? (
        <div className={`${card} p-4`}>
          <h2 className="text-sm font-semibold text-slate-900">By type</h2>
          <dl className="mt-2 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
            {Object.entries(data.by_category).map(([c, v]) => (
              <div key={c} className="flex justify-between gap-3 py-1.5 text-sm border-b border-slate-100">
                <dt className="text-slate-600 min-w-0 truncate">{c}</dt>
                <dd className="font-medium text-slate-900">{rupees(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left font-medium px-4 py-3">Voucher</th>
                <th className="text-left font-medium px-4 py-3">Date</th>
                <th className="text-left font-medium px-4 py-3">Type</th>
                <th className="text-left font-medium px-4 py-3">Paid to</th>
                <th className="text-left font-medium px-4 py-3">Mode</th>
                <th className="text-right font-medium px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!data ? (
                <tr><td colSpan={6} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 inline" /></td></tr>
              ) : data.expenses.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-500">No expenses found. Change the dates or add one.</td></tr>
              ) : data.expenses.map((x) => (
                <tr key={x.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => open(x.id)}>
                  <td className="px-4 py-3 font-medium">
                    <button type="button" className={x.cancelled ? "line-through text-slate-400" : "text-indigo-700"}>{x.voucher_no}</button>
                    {x.cancelled ? <span className="ml-2 rounded-md bg-red-50 text-red-700 ring-1 ring-red-200 px-1.5 py-0.5 text-xs">Cancelled</span> : null}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{niceDate(x.paid_on)}</td>
                  <td className="px-4 py-3 text-slate-900">{x.category}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-[220px] truncate">{x.paid_to || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{MODE[x.mode] || x.mode}</td>
                  <td className={`px-4 py-3 text-right font-semibold ${x.cancelled ? "line-through text-slate-400" : "text-slate-900"}`}>{rupees(x.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data?.limited ? <p className="px-4 py-3 text-xs text-slate-500 border-t border-slate-100">Only the latest 500 are listed. Totals above cover all of them.</p> : null}
      </div>

      {adding ? <AddModal categories={data?.categories || []} onClose={() => setAdding(false)} onSaved={(v) => { setAdding(false); setVoucher(v); changed(); }} /> : null}
      {voucher ? <VoucherModal v={voucher} onClose={() => setVoucher(null)} onCancelled={(v) => { setVoucher(v); changed(); }} /> : null}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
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

function AddModal({ categories, onClose, onSaved }: { categories: string[]; onClose: () => void; onSaved: (v: Voucher) => void }) {
  const [f, setF] = useState({ category: "", newType: "", amount: "", paid_on: todayISO(), mode: "cash", reference: "", paid_to: "", bill_no: "", note: "" });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { newType, ...rest } = f;
      const res = await api.post("/expenses", { ...rest, category: f.category === NEW_TYPE ? newType : f.category, reference: f.mode === "cash" ? "" : f.reference });
      toast.success(`Voucher ${res.data.data.voucher_no} saved`);
      onSaved(res.data.data);
    } catch (x) {
      toast.error(err(x, "Could not save the expense"));
      setSaving(false);
    }
  };

  return (
    <Modal title="Add expense" onClose={onClose}>
      <form onSubmit={save}>
        <div className="p-6 grid sm:grid-cols-2 gap-4">
          <label className={label}>Type
            <select required className={`${input} w-full`} value={f.category} onChange={set("category")}>
              <option value="">Choose</option>
              {categories.map((c) => <option key={c}>{c}</option>)}
              <option value={NEW_TYPE}>+ New type</option>
            </select>
          </label>
          {f.category === NEW_TYPE ? <label className={label}>New type name<input required minLength={2} maxLength={60} className={`${input} w-full`} value={f.newType} onChange={set("newType")} /></label> : null}
          <label className={label}>Amount (₹)<input required type="number" min="0.01" step="0.01" max="10000000" inputMode="decimal" className={`${input} w-full`} value={f.amount} onChange={set("amount")} /></label>
          <label className={label}>Date<input required type="date" max={todayISO()} className={`${input} w-full`} value={f.paid_on} onChange={set("paid_on")} /></label>
          <label className={label}>Paid by
            <select className={`${input} w-full`} value={f.mode} onChange={set("mode")}>
              {Object.entries(MODE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {f.mode !== "cash" ? <label className={label}>Transaction / cheque no<input required maxLength={100} className={`${input} w-full`} value={f.reference} onChange={set("reference")} /></label> : null}
          <label className={label}>Paid to (optional)<input maxLength={150} className={`${input} w-full`} value={f.paid_to} onChange={set("paid_to")} /></label>
          <label className={label}>Bill number (optional)<input maxLength={60} className={`${input} w-full`} value={f.bill_no} onChange={set("bill_no")} /></label>
          <label className={`${label} sm:col-span-2`}>Note (optional)<input maxLength={500} className={`${input} w-full`} value={f.note} onChange={set("note")} /></label>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
          <button type="submit" className={btnPrimary} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Save expense</button>
        </div>
      </form>
    </Modal>
  );
}

function VoucherModal({ v, onClose, onCancelled }: { v: Voucher; onClose: () => void; onCancelled: (v: Voucher) => void }) {
  const rows: [string, string][] = ([
    ["Type", v.category], ["Paid to", v.paid_to], ["Bill number", v.bill_no],
    ["Paid by", (MODE[v.mode] || v.mode) + (v.reference ? ` · ${v.reference}` : "")], ["Note", v.note], ["Entered by", v.entered_by],
  ] as [string, string][]).filter((r) => r[1]);

  const print = () => {
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) return toast.error("Allow pop-ups to print the voucher");
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(v.voucher_no)}</title><style>
      body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:32px} h1{font-size:20px;margin:0} .muted{color:#64748b;font-size:12px}
      .row{display:flex;justify-content:space-between;margin-top:16px;font-size:13px} table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}
      td{border-bottom:1px solid #e2e8f0;padding:8px 4px} .total td{font-weight:700;border-bottom:2px solid #0f172a}
      .stamp{color:#b91c1c;border:2px solid #b91c1c;display:inline-block;padding:4px 10px;font-weight:700;margin-top:12px} .sign{margin-top:56px}
    </style></head><body>
      <h1>${esc(v.school.name)}</h1><div class="muted">${esc(v.school.address)}${v.school.phone ? " · " + esc(v.school.phone) : ""}</div>
      <div class="row"><b>Expense voucher ${esc(v.voucher_no)}</b><span>${niceDate(v.paid_on)}</span></div>
      <table><tbody>${rows.map(([k, x]) => `<tr><td>${k}</td><td>${esc(x)}</td></tr>`).join("")}<tr class="total"><td>Amount</td><td>${rupees(v.amount)}</td></tr></tbody></table>
      ${v.cancelled ? `<div class="stamp">CANCELLED</div><div class="muted">${esc(v.cancel_reason)}</div>` : ""}
      <div class="row sign"><span>Receiver's signature</span><span>Authorised signature</span></div>
      <script>window.onload=()=>{window.print()}<\/script></body></html>`);
    w.document.close();
  };

  const cancel = async () => {
    const reason = prompt("Why cancel this expense? It stays in the list but no longer counts in totals.");
    if (!reason?.trim()) return;
    try {
      const res = await api.post(`/expenses/${v.id}/cancel`, { reason });
      toast.success("Expense cancelled");
      onCancelled(res.data.data);
    } catch (e) {
      toast.error(err(e, "Could not cancel the expense"));
    }
  };

  return (
    <Modal title={`Voucher ${v.voucher_no}`} onClose={onClose}>
      <div className="px-6 pb-6 pt-1">
        <p className="text-sm text-slate-500">{niceDate(v.paid_on)}</p>
        <dl className="mt-3 divide-y divide-slate-100 text-sm">
          {rows.map(([k, x]) => (
            <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-slate-500 flex-shrink-0">{k}</dt><dd className="text-slate-900 text-right break-words min-w-0">{x}</dd></div>
          ))}
          <div className="flex justify-between gap-4 py-2 font-semibold text-slate-900"><dt>Amount</dt><dd>{rupees(v.amount)}</dd></div>
        </dl>
        {v.cancelled ? (
          <p className="mt-3 rounded-md bg-red-50 text-red-700 ring-1 ring-red-200 px-2.5 py-1.5 text-xs break-words">
            <b>Cancelled</b> on {niceDate(v.cancelled_on)} by {v.cancelled_by || "—"}: {v.cancel_reason}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 p-4">
        {!v.cancelled ? <button type="button" className={btnSecondary} onClick={cancel}><Ban className="w-4 h-4" />Cancel expense</button> : null}
        <button type="button" className={btnPrimary} onClick={print}><Printer className="w-4 h-4" />Print</button>
      </div>
    </Modal>
  );
}
