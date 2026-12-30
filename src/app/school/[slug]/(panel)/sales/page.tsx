"use client";

import React, { useEffect, useState } from "react";
import { Ban, BarChart3, CalendarClock, Loader2, Plus, Printer, Receipt, Search, ShoppingBag, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { askReason } from "@/components/shared/ReasonDialog";
import api from "@/lib/api";
import { printPaper } from "@/lib/printPaper";
import { useAuthStore } from "@/store/authStore";
import { StatCard } from "@/components/shared/StatCard";
import ItemSearch from "@/components/school/items/ItemSearch";
import { useModal } from "@/components/shared/useModal";

// ─── Types (shapes from backend /sales and /items, routers/item_desk.py) ───
interface Item { id: string; name: string; class_name: string; sale_price: number; stock: number; for_sale: boolean; is_active: boolean }
interface ItemSet { id: string; name: string; class_name: string; lines: { item_id: string; qty: number }[] }
interface Student { id: string; name: string; admission_number: string; class_name: string; section_name: string }
interface Row { id: string; bill_no: string; kind: "sale" | "return"; date: string; total: number; mode: string; buyer: string; class_name: string; cancelled: boolean; entered_by: string; items: string }
interface Bill {
  id: string; bill_no: string; kind: "sale" | "return"; date: string; total: number; mode: string; reference: string; note: string; buyer: string; admission_number: string;
  class_name: string; entered_by: string; cancelled: boolean; cancel_reason: string; cancelled_by: string; cancelled_on: string | null; original_id: string | null; original_bill_no: string;
  lines: { item_id: string; item: string; qty: number; rate: number; amount: number; returned: number }[];
  returns: { id: string; bill_no: string; date: string; amount: number; cancelled: boolean }[];
  school: { name: string; address: string; phone: string };
  // Bill put into the student's fee dues (or a return from such a bill): amount = part through fees, cash = rest
  fees: { amount: number; cash: number; due_date: string | null; paid: number; balance: number; status: string } | null;
}
interface Report {
  from: string; to: string; sales: number; returns: number; net: number; bills: number; to_fees: number; by_mode: { mode: string; amount: number }[];
  items: { item: string; sold: number; returned: number; amount: number }[]; days: { date: string; sales: number; returns: number; net: number; bills: number }[];
}

const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", cheque: "Cheque", bank_transfer: "Bank transfer", dd: "Demand draft", fees: "Added to fees" };
const ADMIN = ["SUPER_ADMIN", "SCHOOL_ADMIN"];

const rupees = (n: number) => (n < 0 ? "−₹" : "₹") + Math.abs(n || 0).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const niceDate = (d?: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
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
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const label = "text-sm text-slate-700 font-medium space-y-1.5 min-w-0";

const paper = (title: string, body: string) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:32px} h1{font-size:20px;margin:0} h2{font-size:15px;margin:20px 0 0} .muted{color:#64748b;font-size:12px}
    .row{display:flex;justify-content:space-between;gap:16px;margin-top:14px;font-size:13px} table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px}
    th{text-align:left;color:#64748b;font-weight:500;border-bottom:1px solid #cbd5e1;padding:6px 4px} td{border-bottom:1px solid #e2e8f0;padding:7px 4px} .r{text-align:right}
    .total td{font-weight:700;border-bottom:2px solid #0f172a} .stamp{color:#b91c1c;border:2px solid #b91c1c;display:inline-block;padding:4px 10px;font-weight:700;margin-top:12px} .sign{margin-top:56px}
  </style></head><body>${body}</body></html>`;

function printReport(title: string, body: string) {
  const w = window.open("", "_blank", "width=760,height=900");
  if (!w) return toast.error("Allow pop-ups to print");
  w.document.write(paper(title, `${body}<script>window.onload=()=>{window.print()}<\/script>`));
  w.document.close();
}

export default function SalesPage() {
  const isAdmin = ADMIN.includes(useAuthStore((s) => s.user?.role) || "");
  const [tab, setTab] = useState<"bills" | "report">("bills");
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [summary, setSummary] = useState<{ today: number; this_month: number; bills_today: number } | null>(null);
  const [selling, setSelling] = useState(false);
  const [bill, setBill] = useState<Bill | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const res = await api.get("/sales", { params: { from, to, q } });
        if (!stale) setRows(res.data.data.sales);
      } catch (e) {
        if (!stale) toast.error(err(e, "Could not load bills"));
      }
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [from, to, q, reloadKey]);
  useEffect(() => {
    api.get("/sales/summary").then((r) => setSummary(r.data.data)).catch(() => { /* summary is optional */ });
  }, [reloadKey]);

  const changed = () => setReloadKey((k) => k + 1);
  const open = async (id: string) => {
    try {
      setBill((await api.get(`/sales/${id}`)).data.data);
    } catch (e) {
      toast.error(err(e, "Could not open the bill"));
    }
  };
  const tabs = [{ key: "bills" as const, label: "Bills", icon: Receipt }, ...(isAdmin ? [{ key: "report" as const, label: "Report", icon: BarChart3 }] : [])];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><ShoppingBag className="w-6 h-6" />Item Sales</h1>
          <p className="text-sm text-slate-500 mt-1">Sell books, copies, uniform and other items, and print the bill</p>
        </div>
        <button type="button" className={btnPrimary} onClick={() => setSelling(true)}><Plus className="w-4 h-4" />New bill</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard title="Collected today" value={rupees(summary?.today ?? 0)} subtitle="Returns taken off" icon={ShoppingBag} />
        <StatCard title="Bills today" value={String(summary?.bills_today ?? 0)} icon={Receipt} />
        <StatCard title="This month" value={rupees(summary?.this_month ?? 0)} icon={CalendarClock} />
      </div>

      {tabs.length > 1 ? (
        <div className="flex gap-1 border-b border-slate-200" role="tablist">
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === t.key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
              <t.icon className="w-4 h-4" />{t.label}
            </button>
          ))}
        </div>
      ) : null}

      {tab === "report" && isAdmin ? <ReportTab /> : (
        <>
          <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
            <label className={label}>From<input type="date" className={`${input} w-full`} value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
            <label className={label}>To<input type="date" className={`${input} w-full`} value={to} min={from} max={todayISO()} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
            <label className={`${label} flex-1 basis-48`}>Search
              <span className="relative block">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
                <input className={`${input} w-full pl-9`} value={q} maxLength={60} placeholder="Bill no, name or item" onChange={(e) => setQ(e.target.value)} />
              </span>
            </label>
          </div>
          <div className={`${card} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[720px] whitespace-nowrap">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="text-left font-medium px-4 py-3">Bill</th>
                    <th className="text-left font-medium px-4 py-3">Date</th>
                    <th className="text-left font-medium px-4 py-3">Buyer</th>
                    <th className="text-left font-medium px-4 py-3">Items</th>
                    <th className="text-left font-medium px-4 py-3">Mode</th>
                    <th className="text-right font-medium px-4 py-3">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!rows ? (
                    <tr><td colSpan={6} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 inline" /></td></tr>
                  ) : rows.length === 0 ? (
                    <tr><td colSpan={6} className="py-10 text-center text-slate-500">No bills for these dates.</td></tr>
                  ) : rows.map((x) => (
                    <tr key={x.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => open(x.id)}>
                      <td className="px-4 py-3 font-medium">
                        <button type="button" className={x.cancelled ? "line-through text-slate-400" : "text-indigo-700"}>{x.bill_no}</button>
                        {x.kind === "return" ? <span className="ml-2 rounded-md bg-amber-50 text-amber-800 ring-1 ring-amber-200 px-1.5 py-0.5 text-xs">Return</span> : null}
                        {x.cancelled ? <span className="ml-2 rounded-md bg-red-50 text-red-700 ring-1 ring-red-200 px-1.5 py-0.5 text-xs">Cancelled</span> : null}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{niceDate(x.date)}</td>
                      <td className="px-4 py-3 text-slate-900">{x.buyer}{x.class_name ? <span className="text-slate-500"> · {x.class_name}</span> : null}</td>
                      <td className="px-4 py-3 text-slate-600 max-w-[280px] truncate" title={x.items}>{x.items}</td>
                      <td className="px-4 py-3 text-slate-600">{MODE[x.mode] || x.mode}</td>
                      <td className={`px-4 py-3 text-right font-semibold ${x.cancelled ? "line-through text-slate-400" : x.total < 0 ? "text-red-700" : "text-slate-900"}`}>{rupees(x.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {selling ? <SellModal isAdmin={isAdmin} onClose={() => setSelling(false)} onSaved={(b) => { setSelling(false); setBill(b); changed(); }} /> : null}
      {bill ? <BillModal b={bill} isAdmin={isAdmin} onClose={() => setBill(null)} onOpen={open} onChanged={(b) => { setBill(b); changed(); }} /> : null}
    </div>
  );
}

function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  const box = useModal(onClose);
  return (
    <div ref={box} className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`bg-white rounded-xl shadow-xl w-full ${wide ? "max-w-3xl" : "max-w-lg"} max-h-[90vh] overflow-y-auto`}>
        <div className="flex items-center justify-between gap-3 px-6 pt-5">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

type Pay = { mode: string; reference: string; due_date?: string };
function PayFields({ f, setF, fees }: { f: Pay; setF: (v: Pay) => void; fees?: boolean }) {
  return (
    <>
      <label className={label}>Paid by
        <select className={`${input} w-full`} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>
          {Object.entries(MODE).filter(([k]) => fees || k !== "fees").map(([k, v]) => <option key={k} value={k}>{k === "fees" ? "Add to a student's monthly fees (pay later)" : v}</option>)}
        </select>
      </label>
      {f.mode === "fees" ? (
        <label className={label}>Fee due date<input required type="date" min={todayISO()} className={`${input} w-full`} value={f.due_date || todayISO()} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></label>
      ) : f.mode !== "cash" ? <label className={label}>Transaction / cheque no<input required maxLength={100} className={`${input} w-full`} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></label> : null}
    </>
  );
}

type Line = { k: string; item_id: string; qty: string; rate: string };
const newLine = (): Line => ({ k: Math.random().toString(36).slice(2), item_id: "", qty: "1", rate: "" });

function SellModal({ isAdmin, onClose, onSaved }: { isAdmin: boolean; onClose: () => void; onSaved: (b: Bill) => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [sq, setSq] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [student, setStudent] = useState<Student | null>(null);
  const [buyer, setBuyer] = useState("");
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [sets, setSets] = useState<ItemSet[]>([]);
  const [pay, setPay] = useState<Pay>({ mode: "cash", reference: "" });
  const [soldOn, setSoldOn] = useState(todayISO());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/items").then((r) => setItems((r.data.data.items as Item[]).filter((i) => i.for_sale && i.is_active))).catch((e) => toast.error(err(e, "Could not load items")));
    api.get("/item-sets").then((r) => setSets(r.data.data)).catch(() => setSets([]));
  }, []);
  useEffect(() => {
    if (pay.mode !== "fees" || student) return;
    const t = setTimeout(() => {
      api.get("/fees/students", { params: { search: sq } }).then((r) => setStudents(r.data.data.slice(0, 8))).catch(() => setStudents([]));
    }, 300);
    return () => clearTimeout(t);
  }, [sq, pay.mode, student]);

  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const rateOf = (l: { item_id: string; rate: string }) => (l.rate !== "" ? Number(l.rate) : byId[l.item_id]?.sale_price || 0);
  const total = lines.reduce((s, l) => s + (l.item_id ? (Number(l.qty) || 0) * rateOf(l) : 0), 0);
  const setLine = (n: number, k: "item_id" | "qty" | "rate", v: string) =>
    setLines(lines.map((l, i) => (i === n ? { ...l, [k]: v, ...(k === "item_id" ? { rate: "" } : {}) } : l)));
  // A set adds its items (qty added to a line that already has the item); lines can then be changed or removed
  const addSet = (id: string) => {
    const set = sets.find((x) => x.id === id);
    if (!set) return;
    const next = lines.filter((l) => l.item_id).map((l) => ({ ...l }));
    const skipped: string[] = [];
    for (const sl of set.lines) {
      const it = byId[sl.item_id];
      if (!it) { skipped.push("an item not for sale"); continue; }
      if (it.stock <= 0) { skipped.push(it.name); continue; }
      const have = next.find((l) => l.item_id === sl.item_id);
      if (have) have.qty = String((Number(have.qty) || 0) + sl.qty);
      else next.push({ ...newLine(), item_id: sl.item_id, qty: String(sl.qty) });
    }
    setLines(next.length ? next : [newLine()]);
    if (skipped.length) toast.warning(`Not added (out of stock or hidden): ${skipped.join(", ")}`);
  };

  const save = async (e: React.FormEvent | null, again = false) => {
    e?.preventDefault();
    const toFees = pay.mode === "fees";
    if (toFees && !student) return toast.error("Choose the student whose fees this bill goes into");
    setSaving(true);
    try {
      const res = await api.post("/sales", {
        student_id: toFees ? student?.id : undefined, buyer_name: toFees ? undefined : buyer,
        lines: lines.filter((l) => l.item_id).map((l) => ({ item_id: l.item_id, qty: l.qty, rate: isAdmin && l.rate !== "" ? l.rate : undefined })),
        mode: pay.mode, reference: ["cash", "fees"].includes(pay.mode) ? "" : pay.reference, sold_on: soldOn, note,
        due_date: pay.mode === "fees" ? pay.due_date || todayISO() : undefined,
        again,
      });
      toast.success(toFees ? `Bill ${res.data.data.bill_no} added to ${student?.name}'s fees` : `Bill ${res.data.data.bill_no} saved`);
      onSaved(res.data.data);
    } catch (x) {
      // The server saved the same bill a moment ago: a second click, or one more customer buying the same
      if (!again && (x as { response?: { status?: number } }).response?.status === 409 && confirm(`${err(x, "The same bill was just saved.")} Save one more bill like it?`)) return save(null, true);
      toast.error(err(x, "Could not save the bill"));
      setSaving(false);
    }
  };

  return (
    <Modal title="New bill" onClose={onClose} wide>
      <form onSubmit={save}>
        <div className="p-6 space-y-5">
          {sets.length ? (
            <label className={`${label} block`}>Add a set (all items of a class in one click)
              <select className={`${input} w-full`} value="" onChange={(e) => addSet(e.target.value)}>
                <option value="">Choose a set…</option>
                {sets.map((x) => <option key={x.id} value={x.id}>{x.name}{x.class_name ? ` · ${x.class_name}` : ""} · {x.lines.length} items</option>)}
              </select>
            </label>
          ) : null}
          <div className="space-y-2">
            {lines.map((l, n) => {
              const it = byId[l.item_id];
              return (
                <div key={l.k} className="grid grid-cols-[70px_100px_minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_70px_100px_90px_auto] gap-2 items-end">
                  <div className={`${label} col-span-4 sm:col-span-1`}>{n === 0 ? <span className="block">Item</span> : null}
                    <ItemSearch items={items} value={l.item_id} onPick={(id) => setLine(n, "item_id", id)} sell ariaLabel={`Item ${n + 1}`} />
                  </div>
                  <label className={label}>{n === 0 ? "Qty" : <span className="sr-only">Qty</span>}<input required type="number" min="1" max={it?.stock || undefined} step="1" className={`${input} w-full`} value={l.qty} onChange={(e) => setLine(n, "qty", e.target.value)} /></label>
                  <label className={label}>{n === 0 ? "Rate ₹" : <span className="sr-only">Rate</span>}
                    <input type="number" min="0" step="0.01" readOnly={!isAdmin} className={`${input} w-full ${isAdmin ? "" : "bg-slate-50"}`} value={l.rate !== "" ? l.rate : it ? String(it.sale_price) : ""} onChange={(e) => setLine(n, "rate", e.target.value)} />
                  </label>
                  <p className="h-10 flex items-center justify-end text-sm font-medium text-slate-900">{rupees(it ? (Number(l.qty) || 0) * rateOf(l) : 0)}</p>
                  <button type="button" className="p-1.5 mb-1.5 rounded-md text-slate-500 hover:bg-slate-100" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, i) => i !== n))}><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
            <button type="button" className="text-sm font-medium text-indigo-700 hover:underline" onClick={() => setLines([...lines, newLine()])}>+ Add another item</button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <PayFields f={pay} setF={setPay} fees />
            <label className={label}>Date<input required type="date" max={todayISO()} className={`${input} w-full`} value={soldOn} onChange={(e) => setSoldOn(e.target.value)} /></label>
            {pay.mode !== "fees" ? <label className={label}>Buyer name (optional)<input maxLength={150} className={`${input} w-full`} placeholder="Walk-in customer" value={buyer} onChange={(e) => setBuyer(e.target.value)} /></label> : null}
            <label className={label}>Note (optional)<input maxLength={300} className={`${input} w-full`} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          </div>
          {pay.mode === "fees" ? (
            <div className="space-y-2">
              <p className="text-sm text-slate-600">No money now. The total goes into this student&apos;s fee dues and is collected on the Fees page.</p>
              {student ? (
                <div className="flex items-center justify-between rounded-lg bg-indigo-50 px-3 py-2 text-sm">
                  <span><b>{student.name}</b> · {student.class_name || "Left"}{student.section_name ? `-${student.section_name}` : ""} · {student.admission_number}</span>
                  <button type="button" className="text-indigo-700 font-medium hover:underline" onClick={() => setStudent(null)}>Change</button>
                </div>
              ) : (
                <div>
                  <input className={`${input} w-full`} placeholder="Search student name or admission no" value={sq} onChange={(e) => setSq(e.target.value)} aria-label="Search student" />
                  <div className="mt-1 max-h-48 overflow-y-auto">
                    {students.map((s) => (
                      <button key={s.id} type="button" onClick={() => setStudent(s)} className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-slate-50">
                        {s.name} <span className="text-slate-500">· {s.class_name || "Left"}{s.section_name ? `-${s.section_name}` : ""} · {s.admission_number}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
          <p className="text-right text-xl font-semibold text-slate-900">Total {rupees(total)}</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
          <button type="submit" className={btnPrimary} disabled={saving || total <= 0}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Save bill</button>
        </div>
      </form>
    </Modal>
  );
}

function BillModal({ b, isAdmin, onClose, onOpen, onChanged }: { b: Bill; isAdmin: boolean; onClose: () => void; onOpen: (id: string) => void; onChanged: (b: Bill) => void }) {
  const [returning, setReturning] = useState(false);
  const isReturn = b.kind === "return";
  const canReturn = !isReturn && !b.cancelled && b.lines.some((l) => l.qty > l.returned);
  const f = b.fees;
  const totalLabel = isReturn ? (f ? "Items returned" : "Money paid back") : f ? "Total (added to fees)" : "Total paid";
  const feesLine = !f ? "" : isReturn
    ? `Taken off the fee due: ${rupees(-f.amount)}${f.cash ? ` · Paid back: ${rupees(f.cash)} (${MODE[b.mode] || b.mode})` : ""}`
    : `Added to the student's fees${f.due_date ? `, due ${niceDate(f.due_date)}` : ""}`;

  const print = () => void printPaper(paper(b.bill_no, `
    <h1>${esc(b.school.name)}</h1><div class="muted">${esc(b.school.address)}${b.school.phone ? " · " + esc(b.school.phone) : ""}</div>
    <div class="row"><b>${isReturn ? "Return slip" : "Bill"} ${esc(b.bill_no)}</b><span>${niceDate(b.date)}</span></div>
    <div class="row"><span>${isReturn ? "Returned by" : "Sold to"}: <b>${esc(b.buyer)}</b>${b.class_name ? " · Class " + esc(b.class_name) : ""}${b.admission_number ? " · Adm. " + esc(b.admission_number) : ""}</span>
      ${isReturn ? `<span>Against bill ${esc(b.original_bill_no)}</span>` : ""}</div>
    <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>
      ${b.lines.map((l) => `<tr><td>${esc(l.item)}</td><td class="r">${l.qty}</td><td class="r">${rupees(l.rate)}</td><td class="r">${rupees(l.amount)}</td></tr>`).join("")}
      <tr class="total"><td colspan="3">${totalLabel}</td><td class="r">${rupees(b.total)}</td></tr></tbody></table>
    <div class="row"><span>${feesLine || `Paid by: ${MODE[b.mode] || b.mode}${b.reference ? " · " + esc(b.reference) : ""}`}</span><span class="muted">Entered by ${esc(b.entered_by)}</span></div>
    ${b.note ? `<div class="muted" style="margin-top:8px">${isReturn ? "Reason" : "Note"}: ${esc(b.note)}</div>` : ""}
    ${b.cancelled ? `<div class="stamp">CANCELLED</div><div class="muted">${esc(b.cancel_reason)}</div>` : ""}
    <div class="row sign"><span>Buyer's signature</span><span>Authorised signature</span></div>`), { party: !isReturn && !b.cancelled });

  const cancel = async () => {
    const reason = await askReason(`Why cancel this ${isReturn ? "return slip" : "bill"}? Stock and money go back${f && !isReturn ? " and the fee due is removed" : ""}. It stays in the list, marked cancelled.`);
    if (!reason) return;
    try {
      const res = await api.post(`/sales/${b.id}/cancel`, { reason });
      toast.success("Cancelled");
      onChanged(res.data.data);
    } catch (e) {
      toast.error(err(e, "Could not cancel"));
    }
  };

  if (returning) return <ReturnModal b={b} onClose={() => setReturning(false)} onSaved={(r) => { setReturning(false); onChanged(r); }} />;
  return (
    <Modal title={`${isReturn ? "Return slip" : "Bill"} ${b.bill_no}`} onClose={onClose}>
      <div className="px-6 pb-6 pt-1">
        <p className="text-sm text-slate-500">{niceDate(b.date)} · {b.buyer}{b.class_name ? ` · ${b.class_name}` : ""}</p>
        {isReturn && b.original_id ? <button type="button" className="text-sm text-indigo-700 hover:underline" onClick={() => onOpen(b.original_id as string)}>Against bill {b.original_bill_no}</button> : null}
        <table className="w-full mt-3 text-sm">
          <tbody className="divide-y divide-slate-100">
            {b.lines.map((l) => (
              <tr key={l.item_id}>
                <td className="py-2 text-slate-900">{l.item}{l.returned ? <span className="text-xs text-amber-700"> · {l.returned} returned</span> : null}</td>
                <td className="py-2 text-right text-slate-600 whitespace-nowrap">{l.qty} × {rupees(l.rate)}</td>
                <td className="py-2 text-right font-medium text-slate-900">{rupees(l.amount)}</td>
              </tr>
            ))}
            <tr className="font-semibold text-slate-900"><td className="py-2" colSpan={2}>{totalLabel}</td><td className="py-2 text-right">{rupees(b.total)}</td></tr>
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-500">{feesLine || `${MODE[b.mode] || b.mode}${b.reference ? ` · ${b.reference}` : ""}`} · Entered by {b.entered_by || "—"}{b.note ? ` · ${b.note}` : ""}</p>
        {f && !isReturn ? (
          <p className="mt-2 rounded-md bg-indigo-50 text-indigo-800 px-2.5 py-1.5 text-xs">
            {f.status === "removed" ? "Fee due removed (bill cancelled)." : `Fee due: ${rupees(f.paid)} paid, ${rupees(f.balance)} left${f.status === "waived" ? " (waived)" : ""}. Collect it on the Fees page.`}
          </p>
        ) : null}
        {b.returns.length ? (
          <p className="mt-2 text-xs text-slate-600">Returns: {b.returns.map((r) => (
            <button key={r.id} type="button" className={`mr-2 hover:underline ${r.cancelled ? "line-through text-slate-400" : "text-indigo-700"}`} onClick={() => onOpen(r.id)}>{r.bill_no} ({rupees(r.amount)})</button>
          ))}</p>
        ) : null}
        {b.cancelled ? (
          <p className="mt-3 rounded-md bg-red-50 text-red-700 ring-1 ring-red-200 px-2.5 py-1.5 text-xs break-words"><b>Cancelled</b> on {niceDate(b.cancelled_on)} by {b.cancelled_by || "—"}: {b.cancel_reason}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 p-4">
        {isAdmin && !b.cancelled ? <button type="button" className={btnSecondary} onClick={cancel}><Ban className="w-4 h-4" />Cancel</button> : null}
        {isAdmin && canReturn ? <button type="button" className={btnSecondary} onClick={() => setReturning(true)}><Undo2 className="w-4 h-4" />Return items</button> : null}
        <button type="button" className={btnPrimary} onClick={print}><Printer className="w-4 h-4" />Print</button>
      </div>
    </Modal>
  );
}

function ReturnModal({ b, onClose, onSaved }: { b: Bill; onClose: () => void; onSaved: (r: Bill) => void }) {
  const [qty, setQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [pay, setPay] = useState<Pay>({ mode: "cash", reference: "" });
  const [saving, setSaving] = useState(false);
  const total = b.lines.reduce((s, l) => s + (Number(qty[l.item_id]) || 0) * l.rate, 0);
  const offDue = b.fees ? Math.min(total, b.fees.balance) : 0; // unpaid fee due is cut first
  const payBack = total - offDue;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post(`/sales/${b.id}/return`, { lines: Object.entries(qty).map(([item_id, q]) => ({ item_id, qty: q })), reason, ...pay, reference: pay.mode === "cash" ? "" : pay.reference });
      const r: Bill = res.data.data;
      toast.success(r.fees ? `Return ${r.bill_no} saved. ${rupees(-r.fees.amount)} taken off the fee due${r.fees.cash ? `, pay back ${rupees(r.fees.cash)}` : ""}.` : `Return ${r.bill_no} saved. Pay back ${rupees(r.total)}.`);
      onSaved(res.data.data);
    } catch (x) {
      toast.error(err(x, "Could not save the return"));
      setSaving(false);
    }
  };
  return (
    <Modal title={`Return items · ${b.bill_no}`} onClose={onClose}>
      <form onSubmit={save}>
        <div className="p-6 space-y-4">
          {b.lines.map((l) => (
            <label key={l.item_id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">{l.item} <span className="text-slate-500">· {l.qty - l.returned} can come back · {rupees(l.rate)} each</span></span>
              <input type="number" min="0" max={l.qty - l.returned} step="1" className={`${input} w-20`} value={qty[l.item_id] || ""} disabled={l.qty <= l.returned}
                onChange={(e) => setQty({ ...qty, [l.item_id]: e.target.value })} aria-label={`Return qty for ${l.item}`} />
            </label>
          ))}
          <label className={`${label} block`}>Reason<input required maxLength={300} className={`${input} w-full`} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          {payBack > 0 ? <div className="grid sm:grid-cols-2 gap-4"><PayFields f={pay} setF={setPay} /></div> : null}
          {offDue > 0 ? <p className="text-sm text-slate-600">{rupees(offDue)} comes off the unpaid fee due.</p> : null}
          <p className="text-right text-lg font-semibold text-slate-900">Pay back {rupees(payBack)}</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" className={btnSecondary} onClick={onClose}>Back</button>
          <button type="submit" className={btnPrimary} disabled={saving || total <= 0}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Save return</button>
        </div>
      </form>
    </Modal>
  );
}

function ReportTab() {
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  const [r, setR] = useState<Report | null>(null);
  useEffect(() => {
    setR(null);
    api.get("/sales/report", { params: { from, to } }).then((x) => setR(x.data.data)).catch((e) => toast.error(err(e, "Could not load the report")));
  }, [from, to]);
  const quick = (days: number | "month") => {
    const d = new Date();
    if (days === "month") d.setDate(1); else d.setDate(d.getDate() - days);
    setFrom(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
    setTo(todayISO());
  };
  const print = () => r && printReport(`Sales report ${r.from} to ${r.to}`, `
    <h1>Item sales report</h1><div class="muted">${niceDate(r.from)} to ${niceDate(r.to)}</div>
    <table><tbody><tr><td>Sold</td><td class="r">${rupees(r.sales)}</td></tr><tr><td>Returned</td><td class="r">− ${rupees(r.returns)}</td></tr>
      <tr class="total"><td>Money collected (net)</td><td class="r">${rupees(r.net)}</td></tr>
      ${r.by_mode.map((m) => `<tr><td>${MODE[m.mode] || m.mode}</td><td class="r">${rupees(m.amount)}</td></tr>`).join("")}</tbody></table>
    <h2>Item-wise</h2><table><thead><tr><th>Item</th><th class="r">Sold</th><th class="r">Returned</th><th class="r">Amount</th></tr></thead><tbody>
      ${r.items.map((i) => `<tr><td>${esc(i.item)}</td><td class="r">${i.sold}</td><td class="r">${i.returned}</td><td class="r">${rupees(i.amount)}</td></tr>`).join("")}</tbody></table>
    <h2>Day-wise</h2><table><thead><tr><th>Date</th><th class="r">Bills</th><th class="r">Sold</th><th class="r">Returned</th><th class="r">Net</th></tr></thead><tbody>
      ${r.days.map((d) => `<tr><td>${niceDate(d.date)}</td><td class="r">${d.bills}</td><td class="r">${rupees(d.sales)}</td><td class="r">${rupees(d.returns)}</td><td class="r">${rupees(d.net)}</td></tr>`).join("")}</tbody></table>`);

  const th = "font-medium py-2 px-3";
  return (
    <div className="space-y-6">
      <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
        <label className={label}>From<input type="date" className={`${input} w-full`} value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
        <label className={label}>To<input type="date" className={`${input} w-full`} value={to} min={from} max={todayISO()} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnSecondary} onClick={() => quick(0)}>Today</button>
          <button type="button" className={btnSecondary} onClick={() => quick(6)}>Last 7 days</button>
          <button type="button" className={btnSecondary} onClick={() => quick("month")}>This month</button>
        </div>
        <button type="button" className={`${btnPrimary} ml-auto`} onClick={print} disabled={!r}><Printer className="w-4 h-4" />Print report</button>
      </div>
      {!r ? <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mx-auto" /> : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard title="Money collected" value={rupees(r.net)} subtitle="Sold minus returned" icon={ShoppingBag} />
            <StatCard title="Sold" value={rupees(r.sales)} icon={Receipt} />
            <StatCard title="Returned" value={rupees(r.returns)} icon={Undo2} />
            <StatCard title="Bills" value={String(r.bills)} icon={Receipt} />
          </div>
          <div className={`${card} p-4`}>
            <h2 className="text-sm font-semibold text-slate-900">Money by payment mode</h2>
            {r.to_fees ? <p className="mt-1 text-xs text-slate-500">Bills added to fees: {rupees(r.to_fees)} (counted when collected on the Fees page)</p> : null}
            {r.by_mode.length === 0 ? <p className="mt-2 text-sm text-slate-500">No sales in these dates.</p> : (
              <dl className="mt-2 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
                {r.by_mode.map((m) => (
                  <div key={m.mode} className="flex justify-between gap-3 py-1.5 text-sm border-b border-slate-100"><dt className="text-slate-600">{MODE[m.mode] || m.mode}</dt><dd className="font-medium text-slate-900">{rupees(m.amount)}</dd></div>
                ))}
              </dl>
            )}
          </div>
          <div className="grid xl:grid-cols-2 gap-6">
            <div className={`${card} overflow-x-auto`}>
              <h2 className="text-sm font-semibold text-slate-900 px-4 pt-4">Item-wise</h2>
              <table className="w-full text-sm whitespace-nowrap mt-2">
                <thead className="text-slate-500 text-xs uppercase tracking-wide"><tr><th className={`${th} text-left`}>Item</th><th className={`${th} text-right`}>Sold</th><th className={`${th} text-right`}>Returned</th><th className={`${th} text-right`}>Amount</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {r.items.map((i) => <tr key={i.item}><td className="py-2 px-3 text-slate-900">{i.item}</td><td className="py-2 px-3 text-right">{i.sold}</td><td className="py-2 px-3 text-right text-slate-500">{i.returned || "—"}</td><td className="py-2 px-3 text-right font-medium">{rupees(i.amount)}</td></tr>)}
                </tbody>
              </table>
            </div>
            <div className={`${card} overflow-x-auto`}>
              <h2 className="text-sm font-semibold text-slate-900 px-4 pt-4">Day-wise</h2>
              <table className="w-full text-sm whitespace-nowrap mt-2">
                <thead className="text-slate-500 text-xs uppercase tracking-wide"><tr><th className={`${th} text-left`}>Date</th><th className={`${th} text-right`}>Bills</th><th className={`${th} text-right`}>Returned</th><th className={`${th} text-right`}>Net</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {r.days.map((d) => <tr key={d.date}><td className="py-2 px-3 text-slate-900">{niceDate(d.date)}</td><td className="py-2 px-3 text-right">{d.bills}</td><td className="py-2 px-3 text-right text-slate-500">{d.returns ? rupees(d.returns) : "—"}</td><td className="py-2 px-3 text-right font-medium">{rupees(d.net)}</td></tr>)}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
