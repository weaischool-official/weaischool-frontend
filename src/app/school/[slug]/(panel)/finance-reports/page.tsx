"use client";

import React, { useEffect, useState } from "react";
import { BarChart3, Boxes, Download, Loader2, Printer, ShoppingBag, Wallet, ArrowLeftRight, Banknote } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { StatCard } from "@/components/shared/StatCard";

// ─── Every report from backend /finance/* (routers/finance_reports.py) has this one shape ───
type Kind = "text" | "money" | "int" | "date";
interface Col { key: string; label: string; type: Kind }
type Cell = string | number | null;
interface Table { title: string; columns: Col[]; rows: Record<string, Cell>[]; total: Record<string, Cell> | null }
interface Report { title: string; period: string; cards: { label: string; value: Cell; type: Kind }[]; tables: Table[]; note?: string }

const REPORTS = [
  { key: "money", label: "Money in / out", icon: ArrowLeftRight },
  { key: "expenses", label: "Expenses", icon: Wallet },
  { key: "salaries", label: "Salary register", icon: Banknote },
  { key: "sales", label: "Item sales", icon: ShoppingBag },
  { key: "stock", label: "Stock", icon: Boxes },
] as const;
type Key = (typeof REPORTS)[number]["key"];

const rupees = (n: number) => (n < 0 ? "−₹" : "₹") + Math.abs(n || 0).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const niceDate = (d?: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayISO = () => iso(new Date());
const err = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const show = (v: Cell, t: Kind) => (v === null || v === undefined || v === "" ? "—" : t === "money" ? rupees(Number(v)) : t === "date" ? niceDate(String(v)) : String(v));
const input = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const label = "text-sm text-slate-700 font-medium space-y-1.5 min-w-0";

function printReport(r: Report) {
  const w = window.open("", "_blank", "width=900,height=900");
  if (!w) return toast.error("Allow pop-ups to print");
  const right = (t: Kind) => (t === "text" || t === "date" ? "" : ' class="r"');
  const tables = r.tables.map((t) => `<h2>${esc(t.title)}</h2><table><thead><tr>${t.columns.map((c) => `<th${right(c.type)}>${esc(c.label)}</th>`).join("")}</tr></thead><tbody>
    ${t.rows.map((row) => `<tr>${t.columns.map((c) => `<td${right(c.type)}>${esc(show(row[c.key], c.type))}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${t.columns.length}">Nothing in these dates.</td></tr>`}
    ${t.total ? `<tr class="total">${t.columns.map((c, i) => `<td${right(c.type)}>${i === 0 ? "Total" : t.total![c.key] === undefined ? "" : esc(show(t.total![c.key], c.type))}</td>`).join("")}</tr>` : ""}</tbody></table>`).join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.title)}</title><style>
    body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:28px} h1{font-size:20px;margin:0} h2{font-size:14px;margin:22px 0 0} .muted{color:#64748b;font-size:12px}
    .cards{display:flex;flex-wrap:wrap;gap:24px;margin-top:14px;font-size:13px} .cards b{display:block;font-size:16px}
    table{width:100%;border-collapse:collapse;margin-top:8px;font-size:12px} th{text-align:left;color:#64748b;font-weight:500;border-bottom:1px solid #cbd5e1;padding:5px 4px}
    td{border-bottom:1px solid #e2e8f0;padding:5px 4px} .r{text-align:right} .total td{font-weight:700;border-bottom:2px solid #0f172a}
  </style></head><body><h1>${esc(r.title)}</h1><div class="muted">${esc(r.period)}</div>
    <div class="cards">${r.cards.map((c) => `<div>${esc(c.label)}<b>${esc(show(c.value, c.type))}</b></div>`).join("")}</div>
    ${tables}${r.note ? `<p class="muted">${esc(r.note)}</p>` : ""}<script>window.onload=()=>{window.print()}<\/script></body></html>`);
  w.document.close();
}

export default function FinanceReportsPage() {
  const [tab, setTab] = useState<Key>("money");
  const first = new Date();
  first.setDate(1);
  const [from, setFrom] = useState(iso(first));
  const [to, setTo] = useState(todayISO());
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [staffId, setStaffId] = useState("");
  const [staff, setStaff] = useState<{ id: string; name: string }[]>([]);
  const [r, setR] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);

  const params = tab === "salaries" ? (staffId ? { staff_id: staffId } : { month }) : { from, to };

  useEffect(() => {
    api.get("/salaries", { params: { show_left: true } }).then((x) => setStaff(x.data.data.staff.map((s: { id: string; name: string }) => ({ id: s.id, name: s.name })))).catch(() => {});
  }, []);

  useEffect(() => {
    let stale = false;
    setR(null);
    api.get(`/finance/${tab}`, { params })
      .then((x) => { if (!stale) setR(x.data.data); })
      .catch((e) => { if (!stale) toast.error(err(e, "Could not load the report")); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, from, to, month, staffId]);

  const download = async (path: string = tab, extra: Record<string, string> = { format: "xlsx" }, fallback = `${tab}-report.xlsx`) => {
    setBusy(true);
    try {
      const res = await api.get(`/finance/${path}`, { params: { ...params, ...extra }, responseType: "blob" });
      const name = /filename="([^"]+)"/.exec(res.headers["content-disposition"] || "")?.[1] || fallback;
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Could not download the file");
    } finally {
      setBusy(false);
    }
  };

  const quick = (k: "month" | "last" | "year") => {
    const d = new Date();
    if (k === "month") { setFrom(iso(new Date(d.getFullYear(), d.getMonth(), 1))); setTo(todayISO()); }
    if (k === "last") { setFrom(iso(new Date(d.getFullYear(), d.getMonth() - 1, 1))); setTo(iso(new Date(d.getFullYear(), d.getMonth(), 0))); }
    if (k === "year") { const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; setFrom(`${y}-04-01`); setTo(todayISO()); }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><BarChart3 className="w-6 h-6" />Finance Reports</h1>
        <p className="text-sm text-slate-500 mt-1">Money in and out, expenses, salaries, item sales and stock. Print or download as Excel.</p>
      </div>

      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto overflow-y-hidden" role="tablist">
        {REPORTS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`inline-flex shrink-0 items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === t.key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            <t.icon className="w-4 h-4" />{t.label}
          </button>
        ))}
      </div>

      <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
        {tab === "salaries" ? (
          <>
            <label className={label}>Staff<select className={`${input} w-full`} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">Everyone (one month)</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></label>
            {staffId ? <p className="text-sm text-slate-500 pb-2">Shows this financial year (April to March)</p> : (
              <label className={label}>Month<input type="month" className={`${input} w-full`} value={month} max={todayISO().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
            )}
          </>
        ) : (
          <>
            <label className={label}>From<input type="date" className={`${input} w-full`} value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
            <label className={label}>To<input type="date" className={`${input} w-full`} value={to} min={from} max={todayISO()} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnSecondary} onClick={() => quick("month")}>This month</button>
              <button type="button" className={btnSecondary} onClick={() => quick("last")}>Last month</button>
              <button type="button" className={btnSecondary} onClick={() => quick("year")}>This year</button>
            </div>
          </>
        )}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <button type="button" className={btnSecondary} onClick={() => r && printReport(r)} disabled={!r}><Printer className="w-4 h-4" />Print</button>
          <button type="button" className={btnPrimary} onClick={() => download()} disabled={!r || busy}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}Download Excel</button>
        </div>
      </div>

      {!r ? <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mx-auto" /> : (
        <>
          <p className="text-sm text-slate-500">{r.title} · {r.period}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {r.cards.map((c) => <StatCard key={c.label} title={c.label} value={show(c.value, c.type)} icon={BarChart3} />)}
          </div>
          {r.tables.map((t) => <ReportTable key={t.title} t={t} />)}
          {tab === "money" ? <TallyBox busy={busy} onGet={(part, bank) => download("tally", { part, bank }, `tally-${part}-${from}-to-${to}.xml`)} /> : null}
          {r.note ? <p className="text-xs text-slate-500">{r.note}</p> : null}
        </>
      )}
    </div>
  );
}

function TallyBox({ busy, onGet }: { busy: boolean; onGet: (part: "masters" | "vouchers", bank: string) => void }) {
  const [bank, setBank] = useState(() => localStorage.getItem("tally_bank") || "School Bank Account"); // this box shows only after the report has loaded, never on the server
  const get = (part: "masters" | "vouchers") => { localStorage.setItem("tally_bank", bank.trim()); onGet(part, bank.trim()); };
  return (
    <div className={`${card} p-4 space-y-3`}>
      <div>
        <h2 className="text-sm font-semibold text-slate-900">Files for Tally</h2>
        <p className="text-sm text-slate-500 mt-1">Every receipt, item bill and expense of these dates, for your accountant. Import the ledgers first, then the entries. Import the same dates only once, or the entries come twice.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className={`${label} w-full sm:w-72`}>Bank ledger name in Tally<input className={`${input} w-full block`} value={bank} maxLength={100} onChange={(e) => setBank(e.target.value)} /></label>
        <button type="button" className={btnSecondary} disabled={busy || !bank.trim()} onClick={() => get("masters")}><Download className="w-4 h-4" />1. Ledgers</button>
        <button type="button" className={btnSecondary} disabled={busy || !bank.trim()} onClick={() => get("vouchers")}><Download className="w-4 h-4" />2. Entries</button>
      </div>
      <p className="text-xs text-slate-500">Not yet tried in a real Tally. Take a Tally backup and try one day first. Cash goes to the Cash ledger, every other way of paying to the bank ledger.</p>
    </div>
  );
}

function ReportTable({ t }: { t: Table }) {
  const cls = (c: Col) => `py-2 px-3 ${c.type === "text" || c.type === "date" ? "text-left" : "text-right"}`;
  return (
    <div className={`${card} overflow-x-auto`}>
      <h2 className="text-sm font-semibold text-slate-900 px-4 pt-4">{t.title}</h2>
      {t.rows.length === 0 ? <p className="px-4 py-3 text-sm text-slate-500">Nothing in these dates.</p> : (
        <table className="w-full text-sm whitespace-nowrap mt-2">
          <thead className="text-slate-500 text-xs uppercase tracking-wide"><tr>{t.columns.map((c) => <th key={c.key} className={`${cls(c)} font-medium`}>{c.label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {t.rows.map((row, i) => <tr key={i}>{t.columns.map((c) => <td key={c.key} className={`${cls(c)} text-slate-800`}>{show(row[c.key], c.type)}</td>)}</tr>)}
          </tbody>
          {t.total ? (
            <tfoot className="border-t-2 border-slate-300 font-semibold text-slate-900">
              <tr>{t.columns.map((c, i) => <td key={c.key} className={cls(c)}>{i === 0 ? "Total" : t.total![c.key] === undefined ? "" : show(t.total![c.key], c.type)}</td>)}</tr>
            </tfoot>
          ) : null}
        </table>
      )}
    </div>
  );
}
