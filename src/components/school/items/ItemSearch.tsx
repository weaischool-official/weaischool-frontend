"use client";

import { useId, useState } from "react";
import { Search, X } from "lucide-react";

// Type-to-search item picker for bills, stock-in and item sets ("math 9" finds Maths Book of Class 9)
export interface PickItem { id: string; name: string; class_name: string; category?: string; sale_price: number; stock: number }

const input = "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const rupees = (n: number) => "₹" + (n || 0).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const itemLabel = (i: PickItem) => i.name + (i.class_name ? ` (${i.class_name})` : "");

export default function ItemSearch({ items, value, onPick, sell, ariaLabel = "Search item" }: {
  items: PickItem[]; value: string; onPick: (id: string) => void; sell?: boolean; ariaLabel?: string;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const listId = useId();
  const picked = items.find((i) => i.id === value);

  if (picked) {
    return (
      <div className="h-10 flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 min-w-0">
        <span className="truncate">{itemLabel(picked)}</span>
        <button type="button" aria-label="Change item" className="p-1 -mr-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200" onClick={() => { onPick(""); setQ(""); }}><X className="w-4 h-4" /></button>
      </div>
    );
  }

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = items.filter((i) => {
    const hay = `${i.name} ${i.class_name} ${i.category || ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  }).slice(0, 40);
  const usable = (i: PickItem) => !sell || i.stock > 0;
  const pick = (i?: PickItem) => { if (i && usable(i)) { onPick(i.id); setQ(""); setOpen(false); } };

  return (
    <div className="relative">
      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" aria-hidden="true" />
      <input className={`${input} pl-9`} value={q} placeholder="Type item name, e.g. math" aria-label={ariaLabel} role="combobox"
        aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setAt(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(at + 1, hits.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(at - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); pick(hits[at]); }
        }} />
      {open ? (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg py-1">
          {hits.length === 0 ? <li className="px-3 py-2 text-sm text-slate-500">No item matches “{q}”</li> : hits.map((i, n) => (
            <li key={i.id} role="option" aria-selected={n === at} aria-disabled={!usable(i)}
              onMouseDown={(e) => { e.preventDefault(); pick(i); }}
              className={`px-3 py-2 text-sm flex items-center justify-between gap-3 ${usable(i) ? "cursor-pointer" : "opacity-50 cursor-not-allowed"} ${n === at ? "bg-indigo-50" : "hover:bg-slate-50"}`}>
              <span className="min-w-0 truncate text-slate-900">{i.name}{i.class_name ? <span className="text-slate-500"> · {i.class_name}</span> : null}</span>
              <span className="shrink-0 text-xs text-slate-500">{rupees(i.sale_price)} · {i.stock > 0 ? `${i.stock} left` : "out of stock"}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
