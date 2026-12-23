"use client";

import { useMemo, useRef, useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { cardSheets, fitCards, idCard, type Card } from "@/lib/idCards";
import type { School } from "@/lib/printDocs";

const input = "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const lab = "text-sm text-slate-700 font-medium space-y-1.5 block";

/** Print & Certificates → ID cards. Data: GET /print/id-cards */
export function IdCards({ school, classes }: { school: School; classes: { id: string; name: string }[] }) {
  const [who, setWho] = useState<"students" | "staff">("students");
  const [classId, setClassId] = useState("");
  const [section, setSection] = useState("");
  const [rows, setRows] = useState<Card[] | null>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [style, setStyle] = useState({ color: "#4f46e5", validTill: "", signer: "Principal", address: false });
  const [sheet, setSheet] = useState<"a4" | "card">("a4");
  const [ready, setReady] = useState("");
  const [bad, setBad] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);

  const latest = useRef(0); // a slow answer for the class picked before must not replace this one
  const load = (w: typeof who, cls: string) => {
    const mine = ++latest.current;
    setWho(w);
    setClassId(cls);
    setSection("");
    setPicked(new Set());
    if (w === "students" && !cls) { setRows([]); return; }
    setRows(null);
    api.get("/print/id-cards", { params: { who: w, class_id: w === "students" ? cls : undefined } })
      .then((r) => { if (mine === latest.current) { setRows(r.data.data); setPicked(new Set(r.data.data.map((x: Card) => x.id))); } })
      .catch((e) => { if (mine === latest.current) { setRows([]); toast.error(e?.response?.data?.detail || "Could not load the list"); } });
  };

  const sections = [...new Set((rows || []).map((r) => r.section).filter(Boolean))].sort();
  const shown = useMemo(() => (rows || []).filter((r) => !section || r.section === section), [rows, section]);
  const chosen = shown.filter((r) => picked.has(r.id));
  const noPhoto = chosen.filter((r) => !r.photo).length;
  const html = chosen.length ? cardSheets(chosen.map((c) => idCard(school, c, who === "staff", style)), sheet, style.color, school.signature) : "";
  const all = shown.length > 0 && shown.every((r) => picked.has(r.id));
  const flip = (id: string) => { const n = new Set(picked); if (!n.delete(id)) n.add(id); setPicked(n); };

  return (
    <div className="space-y-6">
      <div className={`${card} p-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4`}>
        <label className={lab}>Cards for
          <select className={input} value={who} onChange={(e) => load(e.target.value as typeof who, classId)}><option value="students">Students</option><option value="staff">Staff</option></select>
        </label>
        {who === "students" ? (
          <>
            <label className={lab}>Class
              <select className={input} value={classId} onChange={(e) => load(who, e.target.value)}>
                <option value="">Pick a class</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className={lab}>Section
              <select className={input} value={section} disabled={!sections.length} onChange={(e) => setSection(e.target.value)}>
                <option value="">All sections</option>{sections.map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          </>
        ) : null}
        <label className={lab}>Valid till<input type="date" className={input} value={style.validTill} onChange={(e) => setStyle({ ...style, validTill: e.target.value })} /></label>
        <label className={lab}>Signed by<input className={input} maxLength={30} value={style.signer} onChange={(e) => setStyle({ ...style, signer: e.target.value })} /></label>
        <label className={lab}>Colour<input type="color" className={`${input} p-1`} value={style.color} onChange={(e) => setStyle({ ...style, color: e.target.value })} /></label>
        <label className="flex items-center gap-2 self-end h-10 text-sm font-medium text-slate-700">
          <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={style.address} onChange={(e) => setStyle({ ...style, address: e.target.checked })} />Print the address
        </label>
      </div>

      {!rows ? <div className={`${card} py-12 grid place-items-center`}><Loader2 className="w-5 h-5 animate-spin text-indigo-600" /></div>
        : !shown.length ? <div className={`${card} py-12 text-center text-sm text-slate-500`}>{who === "students" && !classId ? "Pick a class to see its students." : "Nobody found."}</div> : (
          <div className={`${card} p-4`}>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-900">
              <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={all} onChange={() => setPicked(new Set(all ? [] : shown.map((r) => r.id)))} />All ({shown.length})
            </label>
            <div className="mt-3 max-h-64 overflow-y-auto grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((r) => (
                <label key={r.id} className="flex items-center gap-2 py-1.5 text-sm text-slate-700">
                  <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={picked.has(r.id)} onChange={() => flip(r.id)} />
                  <span className="truncate">{r.name}</span>{r.photo ? null : <span className="ml-auto shrink-0 text-xs text-amber-800">No photo</span>}
                </label>
              ))}
            </div>
          </div>
        )}

      <div className={`${card} p-4 space-y-4`}>
        <div className="flex flex-wrap items-end gap-4">
          <label className={`${lab} w-72`}>Print on
            <select className={input} value={sheet} onChange={(e) => setSheet(e.target.value as typeof sheet)}>
              <option value="a4">A4 sheet, 9 cards with cut lines</option><option value="card">ID card printer (54 × 86 mm)</option>
            </select>
          </label>
          <button type="button" disabled={!html || ready !== html} onClick={() => { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); }}
            className="inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50">
            <Printer className="w-4 h-4" />Print {chosen.length || ""} card{chosen.length === 1 ? "" : "s"}
          </button>
        </div>
        {noPhoto ? <p className="text-sm text-amber-800">{noPhoto} without a photo: an empty box is printed. Add the photo on the {who === "staff" ? "staff member's Documents (Passport size photo)" : "student's page"}.</p> : null}
        {html && bad ? <p className="text-sm text-red-700">{bad} card(s) are too full. Switch off the address.</p> : null}
        {html ? <iframe ref={frame} title="ID card preview" srcDoc={html} className="w-full h-[75vh] rounded-lg border border-slate-200 bg-slate-200"
          onLoad={() => { const doc = frame.current?.contentDocument; if (doc) { setBad(fitCards(doc)); setReady(html); } }} />
          : <p className="text-sm text-slate-500">Select at least one person to see the cards.</p>}
        <p className="text-xs text-slate-500">In the print window keep Scale at 100% and switch on “Background graphics”.</p>
      </div>
    </div>
  );
}
