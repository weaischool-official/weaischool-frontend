"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Boxes, History, IndianRupee, Layers, Loader2, PackageMinus, PackagePlus, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { askReason } from "@/components/shared/ReasonDialog";
import api from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { StatCard } from "@/components/shared/StatCard";
import ItemSearch from "@/components/school/items/ItemSearch";
import { useModal } from "@/components/shared/useModal";

// ─── Types (shapes from backend /items, routers/item_desk.py) ───
interface Item { id: string; name: string; category: string; class_id: string | null; class_name: string; unit: string; sale_price: number; low_stock: number; for_sale: boolean; is_active: boolean; stock: number; status: "ok" | "low" | "out"; value: number }
interface ListData { items: Item[]; classes: { id: string; name: string }[]; categories: string[]; units: string[]; summary: { items: number; low: number; out: number; value: number } }
interface ItemSet { id: string; name: string; class_id: string | null; class_name: string; lines: { item_id: string; qty: number }[] }
interface Move { id: string; date: string; item: string; qty: number; kind: string; rate: number | null; reason: string; by: string; expense_id: string | null; voucher_no: string; can_cancel: boolean; bill_no: string }

const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", cheque: "Cheque", bank_transfer: "Bank transfer", dd: "Demand draft" };
const KIND: Record<string, string> = { purchase: "Bought", opening: "Opening stock", used: "Used in school", damaged: "Damaged / lost", count: "Stock count", sale: "Sold", return: "Returned", cancel: "Cancelled" };
const ADMIN = ["SUPER_ADMIN", "SCHOOL_ADMIN"];

const rupees = (n: number) => "₹" + (n || 0).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const niceDate = (d?: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const err = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
};
const label4 = (i: Item) => i.name + (i.class_name ? ` (${i.class_name})` : "");
const input = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const iconBtn = "p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const label = "text-sm text-slate-700 font-medium space-y-1.5 min-w-0";

function StockBadge({ i }: { i: Item }) {
  const cls = i.status === "out" ? "bg-red-50 text-red-700 ring-red-200" : i.status === "low" ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200";
  return <span className={`rounded-md ring-1 px-2 py-0.5 text-xs font-semibold ${cls}`}>{i.stock} {i.status === "out" ? "· Out" : i.status === "low" ? "· Low" : ""}</span>;
}

export default function InventoryPage() {
  const isAdmin = ADMIN.includes(useAuthStore((s) => s.user?.role) || "");
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const [category, setCategory] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [data, setData] = useState<ListData | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [buying, setBuying] = useState(false);
  const [adjusting, setAdjusting] = useState<Item | null>(null);
  const [history, setHistory] = useState<Item | "all" | null>(null);
  const [showSets, setShowSets] = useState(false);

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const res = await api.get("/items", { params: { q, class_id: classId || undefined, category, only_low: onlyLow, show_hidden: showHidden } });
        if (!stale) setData(res.data.data);
      } catch (e) {
        if (!stale) toast.error(err(e, "Could not load items"));
      }
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [q, classId, category, onlyLow, showHidden, reloadKey]);
  const changed = () => setReloadKey((k) => k + 1);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><Boxes className="w-6 h-6" />Inventory</h1>
          <p className="text-sm text-slate-500 mt-1">How many books, copies, ties, belts and other items the school has</p>
        </div>
        {isAdmin ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnSecondary} onClick={() => setHistory("all")}><History className="w-4 h-4" />Stock history</button>
            <button type="button" className={btnSecondary} onClick={() => setShowSets(true)}><Layers className="w-4 h-4" />Item sets</button>
            <button type="button" className={btnSecondary} onClick={() => setEditing("new")}><Plus className="w-4 h-4" />Add item</button>
            <button type="button" className={btnPrimary} onClick={() => setBuying(true)} disabled={!data?.summary.items}><PackagePlus className="w-4 h-4" />Stock in (bought)</button>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="Items" value={String(data?.summary.items ?? 0)} icon={Boxes} />
        <StatCard title="Low stock" value={String(data?.summary.low ?? 0)} subtitle="Buy more soon" icon={AlertTriangle} />
        <StatCard title="Out of stock" value={String(data?.summary.out ?? 0)} icon={PackageMinus} />
        <StatCard title="Stock value" value={rupees(data?.summary.value ?? 0)} subtitle="At selling price" icon={IndianRupee} />
      </div>

      <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
        <label className={label}>Class
          <select className={`${input} w-full`} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">All classes</option>
            {(data?.classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className={label}>Type
          <select className={`${input} w-full`} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All types</option>
            {(data?.categories || []).map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className={`${label} flex-1 basis-48`}>Search
          <span className="relative block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
            <input className={`${input} w-full pl-9`} value={q} maxLength={60} placeholder="Item name" onChange={(e) => setQ(e.target.value)} />
          </span>
        </label>
        <label className="flex items-center gap-2 h-10 text-sm text-slate-700"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />Only low / out</label>
        {isAdmin ? <label className="flex items-center gap-2 h-10 text-sm text-slate-700"><input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />Show hidden</label> : null}
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px] whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left font-medium px-4 py-3">Item</th>
                <th className="text-left font-medium px-4 py-3">Class</th>
                <th className="text-left font-medium px-4 py-3">Type</th>
                <th className="text-right font-medium px-4 py-3">Price</th>
                <th className="text-right font-medium px-4 py-3">In stock</th>
                {isAdmin ? <th className="px-4 py-3"><span className="sr-only">Actions</span></th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!data ? (
                <tr><td colSpan={6} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 inline" /></td></tr>
              ) : data.items.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-500">{q || classId || category || onlyLow || data.summary.items ? "No item matches. Change the search or filters." : "No items yet."}{isAdmin && !data.summary.items ? " Click “Add item” to add books, copies, ties, belts…" : ""}</td></tr>
              ) : data.items.map((i) => (
                <tr key={i.id} className={i.is_active ? "" : "opacity-50"}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {i.name}
                    {!i.is_active ? <span className="ml-2 text-xs text-slate-500">(hidden)</span> : !i.for_sale ? <span className="ml-2 text-xs text-slate-500">(not for sale)</span> : null}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{i.class_name || "All classes"}</td>
                  <td className="px-4 py-3 text-slate-600">{i.category}</td>
                  <td className="px-4 py-3 text-right text-slate-900">{rupees(i.sale_price)}</td>
                  <td className="px-4 py-3 text-right"><StockBadge i={i} /> <span className="text-xs text-slate-500">{i.unit}</span></td>
                  {isAdmin ? (
                    <td className="px-4 py-3 text-right">
                      <button type="button" className={iconBtn} title="Edit" aria-label={`Edit ${i.name}`} onClick={() => setEditing(i)}><Pencil className="w-4 h-4" /></button>
                      <button type="button" className={iconBtn} title="Correct stock" aria-label={`Correct stock of ${i.name}`} onClick={() => setAdjusting(i)}><PackageMinus className="w-4 h-4" /></button>
                      <button type="button" className={iconBtn} title="History" aria-label={`History of ${i.name}`} onClick={() => setHistory(i)}><History className="w-4 h-4" /></button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && data ? <ItemModal item={editing === "new" ? null : editing} data={data} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); changed(); }} /> : null}
      {buying && data ? <PurchaseModal onClose={() => setBuying(false)} onSaved={() => { setBuying(false); changed(); }} /> : null}
      {adjusting ? <AdjustModal item={adjusting} onClose={() => setAdjusting(null)} onSaved={() => { setAdjusting(null); changed(); }} /> : null}
      {showSets && data ? <SetsModal classes={data.classes} onClose={() => setShowSets(false)} /> : null}
      {history ? <HistoryModal item={history === "all" ? null : history} onClose={() => setHistory(null)} onChanged={changed} /> : null}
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

function Footer({ onClose, saving, text }: { onClose: () => void; saving: boolean; text: string }) {
  return (
    <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
      <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
      <button type="submit" className={btnPrimary} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}{text}</button>
    </div>
  );
}

function ItemModal({ item, data, onClose, onSaved }: { item: Item | null; data: ListData; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: item?.name || "", category: item?.category || "", class_id: item?.class_id || "", unit: item?.unit || "piece",
    sale_price: item ? String(item.sale_price) : "", low_stock: item ? String(item.low_stock) : "5", opening_stock: "",
    for_sale: item?.for_sale ?? true, is_active: item?.is_active ?? true,
  });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { ...f, class_id: f.class_id || null };
      if (item) {
        const { opening_stock: _skip, ...rest } = body; // opening stock only when adding; later use "Correct stock"
        void _skip;
        await api.patch(`/items/${item.id}`, rest);
      } else await api.post("/items", body);
      toast.success(item ? "Item saved" : "Item added");
      onSaved();
    } catch (x) {
      toast.error(err(x, "Could not save the item"));
      setSaving(false);
    }
  };

  return (
    <Modal title={item ? `Edit ${item.name}` : "Add item"} onClose={onClose}>
      <form onSubmit={save}>
        <div className="p-6 grid sm:grid-cols-2 gap-4">
          <label className={`${label} sm:col-span-2`}>Item name<input required minLength={2} maxLength={120} placeholder="e.g. Maths Book, Tie, Belt, Long notebook" className={`${input} w-full`} value={f.name} onChange={set("name")} /></label>
          <label className={label}>Type
            <input required list="item-types" minLength={2} maxLength={60} className={`${input} w-full`} value={f.category} onChange={set("category")} />
            <datalist id="item-types">{data.categories.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label className={label}>For class
            <select className={`${input} w-full`} value={f.class_id} onChange={set("class_id")}>
              <option value="">All classes (tie, belt…)</option>
              {data.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className={label}>Selling price (₹)<input required type="number" min="0" step="0.01" max="10000000" inputMode="decimal" className={`${input} w-full`} value={f.sale_price} onChange={set("sale_price")} /></label>
          <label className={label}>Counted in
            <select className={`${input} w-full`} value={f.unit} onChange={set("unit")}>{data.units.map((u) => <option key={u}>{u}</option>)}</select>
          </label>
          <label className={label}>Warn when stock is at or below<input type="number" min="0" max="100000" step="1" className={`${input} w-full`} value={f.low_stock} onChange={set("low_stock")} /></label>
          {!item ? <label className={label}>Stock you have now (optional)<input type="number" min="0" max="100000" step="1" className={`${input} w-full`} value={f.opening_stock} onChange={set("opening_stock")} /></label> : null}
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={f.for_sale} onChange={set("for_sale")} />Can be sold</label>
          {item ? <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!f.is_active} onChange={(e) => setF({ ...f, is_active: !e.target.checked })} />Hide this item (old bills stay)</label> : null}
        </div>
        <Footer onClose={onClose} saving={saving} text={item ? "Save" : "Add item"} />
      </form>
    </Modal>
  );
}

function PurchaseModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [items, setItems] = useState<Item[]>([]); // every item, not only the ones the page is filtered to
  useEffect(() => {
    api.get("/items").then((r) => setItems(r.data.data.items)).catch((e) => toast.error(err(e, "Could not load items")));
  }, []);
  const [lines, setLines] = useState([{ item_id: "", qty: "", rate: "" }]);
  const [f, setF] = useState({ supplier: "", bill_no: "", paid_on: todayISO(), mode: "cash", reference: "" });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const setLine = (n: number, k: "item_id" | "qty" | "rate", v: string) => setLines(lines.map((l, i) => (i === n ? { ...l, [k]: v } : l)));
  const total = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.some((l) => !l.item_id)) return toast.error("Pick the item on every line, or remove the empty line");
    setSaving(true);
    try {
      const res = await api.post("/items/purchase", { ...f, reference: f.mode === "cash" ? "" : f.reference, lines });
      toast.success(`Stock added. Expense of ${rupees(res.data.data.total)} written in Expenses.`);
      onSaved();
    } catch (x) {
      toast.error(err(x, "Could not save"));
      setSaving(false);
    }
  };

  return (
    <Modal title="Stock in (bought)" onClose={onClose} wide>
      <form onSubmit={save}>
        <div className="p-6 space-y-4">
          <p className="text-xs text-slate-500">Stock goes up and the money is written in Expenses as “Stock purchase” on its own. Do not add it in Expenses again.</p>
          <div className="space-y-2">
            {lines.map((l, n) => (
              <div key={n} className="grid grid-cols-[minmax(0,1fr)_80px_110px_auto] gap-2 items-end">
                <div className={label}>{n === 0 ? <span className="block">Item</span> : null}
                  <ItemSearch items={items} value={l.item_id} onPick={(id) => setLine(n, "item_id", id)} ariaLabel={`Item ${n + 1}`} />
                </div>
                <label className={label}>{n === 0 ? "Qty" : <span className="sr-only">Qty</span>}<input required type="number" min="1" max="100000" step="1" className={`${input} w-full`} value={l.qty} onChange={(e) => setLine(n, "qty", e.target.value)} /></label>
                <label className={label}>{n === 0 ? "Buying rate ₹" : <span className="sr-only">Buying rate</span>}<input required type="number" min="0" step="0.01" className={`${input} w-full`} value={l.rate} onChange={(e) => setLine(n, "rate", e.target.value)} /></label>
                <button type="button" className={`${iconBtn} mb-1.5`} aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, i) => i !== n))}><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            <button type="button" className="text-sm font-medium text-indigo-700 hover:underline" onClick={() => setLines([...lines, { item_id: "", qty: "", rate: "" }])}>+ Add another item</button>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className={label}>Bought from (optional)<input maxLength={150} className={`${input} w-full`} value={f.supplier} onChange={set("supplier")} /></label>
            <label className={label}>Their bill number (optional)<input maxLength={60} className={`${input} w-full`} value={f.bill_no} onChange={set("bill_no")} /></label>
            <label className={label}>Date<input required type="date" max={todayISO()} className={`${input} w-full`} value={f.paid_on} onChange={set("paid_on")} /></label>
            <label className={label}>Paid by
              <select className={`${input} w-full`} value={f.mode} onChange={set("mode")}>{Object.entries(MODE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
            {f.mode !== "cash" ? <label className={label}>Transaction / cheque no<input required maxLength={100} className={`${input} w-full`} value={f.reference} onChange={set("reference")} /></label> : null}
          </div>
          <p className="text-right text-lg font-semibold text-slate-900">Total paid {rupees(total)}</p>
        </div>
        <Footer onClose={onClose} saving={saving} text="Save stock in" />
      </form>
    </Modal>
  );
}

function AdjustModal({ item, onClose, onSaved }: { item: Item; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ kind: "count", qty: "", reason: "" });
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post("/items/adjust", { item_id: item.id, ...f });
      toast.success(`Stock is now ${res.data.data.stock}`);
      onSaved();
    } catch (x) {
      toast.error(err(x, "Could not change the stock"));
      setSaving(false);
    }
  };
  return (
    <Modal title={`Correct stock · ${label4(item)}`} onClose={onClose}>
      <form onSubmit={save}>
        <div className="p-6 grid gap-4">
          <p className="text-sm text-slate-600">In stock now: <b>{item.stock}</b> {item.unit}</p>
          <label className={label}>What happened
            <select className={`${input} w-full`} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              <option value="count">I counted the stock (set the real number)</option>
              <option value="opening">Stock we already had (add)</option>
              <option value="used">Used in school (take out)</option>
              <option value="damaged">Damaged / lost (take out)</option>
            </select>
          </label>
          <label className={label}>{f.kind === "count" ? "Counted number" : "How many"}
            <input required type="number" min={f.kind === "count" ? 0 : 1} max="100000" step="1" className={`${input} w-full`} value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} />
          </label>
          <label className={label}>Reason{f.kind === "opening" ? " (optional)" : ""}
            <input required={f.kind !== "opening"} maxLength={300} className={`${input} w-full`} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          </label>
        </div>
        <Footer onClose={onClose} saving={saving} text="Save" />
      </form>
    </Modal>
  );
}

function HistoryModal({ item, onClose, onChanged }: { item: Item | null; onClose: () => void; onChanged: () => void }) {
  const [rows, setRows] = useState<Move[] | null>(null);
  const [key, setKey] = useState(0);
  useEffect(() => {
    api.get("/items/moves", { params: { item_id: item?.id } }).then((r) => setRows(r.data.data)).catch((e) => toast.error(err(e, "Could not load history")));
  }, [item, key]);

  const cancel = async (m: Move) => {
    const reason = await askReason(`Cancel this purchase (${m.voucher_no})? The stock comes off again and its expense is cancelled. Why?`);
    if (!reason) return;
    try {
      await api.post(`/items/purchase/${m.expense_id}/cancel`, { reason });
      toast.success("Purchase cancelled");
      setKey((k) => k + 1);
      onChanged();
    } catch (e) {
      toast.error(err(e, "Could not cancel"));
    }
  };

  return (
    <Modal title={item ? `History · ${label4(item)}` : "Stock history (last 30 days)"} onClose={onClose} wide>
      <div className="p-6">
        {!rows ? <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mx-auto" /> : rows.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">Nothing yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="text-slate-500 text-xs uppercase tracking-wide">
                <tr><th className="text-left font-medium py-2 pr-3">Date</th>{!item ? <th className="text-left font-medium py-2 pr-3">Item</th> : null}<th className="text-left font-medium py-2 pr-3">What</th><th className="text-right font-medium py-2 pr-3">Qty</th><th className="text-left font-medium py-2 pr-3">Details</th><th /></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 pr-3 text-slate-600">{niceDate(m.date)}</td>
                    {!item ? <td className="py-2 pr-3 text-slate-900">{m.item}</td> : null}
                    <td className="py-2 pr-3 text-slate-700">{KIND[m.kind] || m.kind}</td>
                    <td className={`py-2 pr-3 text-right font-semibold ${m.qty > 0 ? "text-emerald-700" : "text-red-700"}`}>{m.qty > 0 ? "+" : ""}{m.qty}</td>
                    <td className="py-2 pr-3 text-slate-500 max-w-[260px] truncate" title={m.reason}>
                      {[m.voucher_no, m.bill_no, m.rate != null ? `@ ${rupees(m.rate)}` : "", m.reason, m.by].filter(Boolean).join(" · ")}
                    </td>
                    <td className="py-2 text-right">{m.can_cancel ? <button type="button" className="text-xs font-medium text-red-700 hover:underline" onClick={() => cancel(m)}>Cancel purchase</button> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ─── Item sets: e.g. "Class 9 set" = all Class 9 books + copies + tie; picked on New bill in one click ───
function SetsModal({ classes, onClose }: { classes: { id: string; name: string }[]; onClose: () => void }) {
  const [sets, setSets] = useState<ItemSet[] | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [editing, setEditing] = useState<ItemSet | "new" | null>(null);
  const load = () => api.get("/item-sets").then((r) => setSets(r.data.data)).catch((e) => toast.error(err(e, "Could not load sets")));
  useEffect(() => {
    load();
    api.get("/items", { params: { show_hidden: true } }).then((r) => setItems(r.data.data.items)).catch(() => setItems([]));
  }, []);
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const worth = (x: ItemSet) => x.lines.reduce((t, l) => t + (byId[l.item_id]?.sale_price || 0) * l.qty, 0);

  const remove = async (x: ItemSet) => {
    if (!confirm(`Delete the set “${x.name}”? Items and old bills are not touched.`)) return;
    try { await api.delete(`/item-sets/${x.id}`); toast.success("Set deleted"); load(); } catch (e) { toast.error(err(e, "Could not delete")); }
  };

  if (editing) return <SetEditor set={editing === "new" ? null : editing} classes={classes} items={items.filter((i) => i.is_active)} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />;
  return (
    <Modal title="Item sets" onClose={onClose} wide>
      <div className="p-6 space-y-4">
        <p className="text-sm text-slate-600">Make a set once (e.g. all books and copies of Class 9). On <b>Item Sales → New bill</b>, pick the set and all its items come into the bill; you can still add or remove items there.</p>
        {!sets ? <Loader2 className="w-5 h-5 animate-spin text-indigo-600" /> : sets.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">No sets yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {sets.map((x) => (
              <li key={x.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-900 truncate">{x.name}{x.class_name ? <span className="text-slate-500 font-normal"> · {x.class_name}</span> : null}</p>
                  <p className="text-xs text-slate-500 truncate">{x.lines.length} items · {rupees(worth(x))} · {x.lines.map((l) => (byId[l.item_id] ? `${byId[l.item_id].name}${l.qty > 1 ? ` ×${l.qty}` : ""}` : "")).filter(Boolean).join(", ")}</p>
                </div>
                <button type="button" className={iconBtn} aria-label={`Edit ${x.name}`} onClick={() => setEditing(x)}><Pencil className="w-4 h-4" /></button>
                <button type="button" className={iconBtn} aria-label={`Delete ${x.name}`} onClick={() => remove(x)}><Trash2 className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
        <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
        <button type="button" className={btnPrimary} onClick={() => setEditing("new")}><Plus className="w-4 h-4" />Make a set</button>
      </div>
    </Modal>
  );
}

function SetEditor({ set, classes, items, onClose, onSaved }: { set: ItemSet | null; classes: { id: string; name: string }[]; items: Item[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(set?.name || "");
  const [classId, setClassId] = useState(set?.class_id || "");
  const [lines, setLines] = useState(set ? set.lines.map((l) => ({ item_id: l.item_id, qty: String(l.qty) })) : [{ item_id: "", qty: "1" }]);
  const [saving, setSaving] = useState(false);
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const total = lines.reduce((t, l) => t + (byId[l.item_id]?.sale_price || 0) * (Number(l.qty) || 0), 0);
  const setLine = (n: number, k: "item_id" | "qty", v: string) => setLines(lines.map((l, i) => (i === n ? { ...l, [k]: v } : l)));
  // Picking a class fills the set with that class's items (and the name, if empty); edit after
  const pickClass = (id: string) => {
    setClassId(id);
    const c = classes.find((x) => x.id === id);
    if (c && !name.trim()) setName(`${c.name} set`);
    if (c && !lines.some((l) => l.item_id)) {
      const mine = items.filter((i) => i.class_id === id);
      if (mine.length) setLines(mine.map((i) => ({ item_id: i.id, qty: "1" })));
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const used = lines.filter((l) => l.item_id);
    if (!used.length) return toast.error("Add at least one item");
    setSaving(true);
    try {
      const body = { name, class_id: classId || null, lines: used.map((l) => ({ item_id: l.item_id, qty: Number(l.qty) || 1 })) };
      if (set) await api.put(`/item-sets/${set.id}`, body); else await api.post("/item-sets", body);
      toast.success(set ? "Set saved" : "Set made");
      onSaved();
    } catch (x) {
      toast.error(err(x, "Could not save the set"));
      setSaving(false);
    }
  };

  return (
    <Modal title={set ? `Edit ${set.name}` : "Make a set"} onClose={onClose} wide>
      <form onSubmit={save}>
        <div className="p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className={label}>For class (fills its items)
              <select className={`${input} w-full`} value={classId} onChange={(e) => pickClass(e.target.value)}>
                <option value="">Any class</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className={label}>Set name<input required minLength={2} maxLength={120} placeholder="e.g. Class 9 set" className={`${input} w-full`} value={name} onChange={(e) => setName(e.target.value)} /></label>
          </div>
          <div className="space-y-2">
            {lines.map((l, n) => (
              <div key={`${n}-${l.item_id}`} className="grid grid-cols-[minmax(0,1fr)_80px_auto] gap-2 items-end">
                <div className={label}>{n === 0 ? <span className="block">Item</span> : null}
                  <ItemSearch items={items} value={l.item_id} onPick={(id) => setLine(n, "item_id", id)} ariaLabel={`Set item ${n + 1}`} />
                </div>
                <label className={label}>{n === 0 ? "Qty" : <span className="sr-only">Qty</span>}<input required type="number" min="1" max="1000" step="1" className={`${input} w-full`} value={l.qty} onChange={(e) => setLine(n, "qty", e.target.value)} /></label>
                <button type="button" className={`${iconBtn} mb-1.5`} aria-label="Remove item" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, i) => i !== n))}><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            <button type="button" className="text-sm font-medium text-indigo-700 hover:underline" onClick={() => setLines([...lines, { item_id: "", qty: "1" }])}>+ Add another item</button>
          </div>
          <p className="text-right text-lg font-semibold text-slate-900">Set price today {rupees(total)}</p>
        </div>
        <Footer onClose={onClose} saving={saving} text={set ? "Save set" : "Make set"} />
      </form>
    </Modal>
  );
}
