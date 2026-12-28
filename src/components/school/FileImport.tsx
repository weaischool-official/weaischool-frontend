"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Download, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { downloadBlob } from "@/lib/studentHelpers";

type Row = Record<string, string | number>;
export interface Checked { rows: Row[]; errors: { row: number; name: string; errors: string[] }[]; total?: number; new_departments?: string[]; new_designations?: string[] }

/** Template, check, save. `path` + "/template", "/check" and `path` itself are the server's three steps. */
export function FileImport({ path, file, columns, save, note, extra, body, onSaved }: {
  path: { template: string; check: string; save: string };
  file: string;
  columns: [key: string, label: string][];
  save: (c: Checked) => string;
  note?: (c: Checked) => string;
  extra?: React.ReactNode;
  body?: Row;
  onSaved: (saved: number) => void;
}) {
  const [got, setGot] = useState<Checked | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const say = (e: unknown, fallback: string) => {
    const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
    toast.error(typeof d === "string" ? d : fallback);
  };

  const template = async () => {
    try {
      downloadBlob((await api.get(path.template, { responseType: "blob" })).data, file);
    } catch {
      toast.error("Could not download the template");
    }
  };
  const check = async (f?: File) => {
    if (!f) return;
    setGot(null); setName(f.name); setBusy("check");
    try {
      const form = new FormData();
      form.append("file", f);
      setGot((await api.post(path.check, form, { headers: { "Content-Type": "multipart/form-data" } })).data);
    } catch (e) {
      say(e, "Could not read the file");
    }
    setBusy("");
  };
  const store = async () => {
    if (!got) return;
    setBusy("save");
    try {
      const n = (await api.post(path.save, { ...body, rows: got.rows })).data.saved as number;
      setGot(null); setName("");
      onSaved(n);
    } catch (e) {
      say(e, "Could not save");
    }
    setBusy("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={template} className="inline-flex items-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700">
          <Download className="w-4 h-4" /> Download template
        </button>
        <label className="inline-flex items-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white cursor-pointer focus-within:ring-2 focus-within:ring-indigo-500/50">
          {busy === "check" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Choose file
          <input type="file" accept=".csv,.xlsx" className="sr-only" disabled={!!busy} onChange={(e) => { check(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {name && <span className="self-center text-sm text-slate-500">{name}</span>}
      </div>

      {got && (
        <>
          <p className="flex items-center gap-2 text-sm text-slate-700">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span><b>{got.rows.length}</b> ready to save{got.errors.length ? <>, <b className="text-red-700">{got.errors.length}</b> with mistakes (these will be left out)</> : null}. Nothing is saved yet.</span>
          </p>
          {note && note(got) ? <p className="text-sm text-slate-600">{note(got)}</p> : null}
          {got.errors.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 max-h-60 overflow-auto">
              <ul className="space-y-1 text-sm text-red-800">
                {got.errors.map((e) => <li key={e.row} className="flex gap-2"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /><span>Row {e.row}{e.name ? ` (${e.name})` : ""}: {e.errors.join("; ")}</span></li>)}
              </ul>
            </div>
          )}
          {got.rows.length > 0 && (
            <>
              <div className="rounded-xl border border-slate-200 max-h-80 overflow-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide sticky top-0"><tr>{columns.map(([k, l]) => <th key={k} className="text-left font-medium px-3 py-2.5">{l}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {got.rows.map((r) => <tr key={r.row} className="text-slate-700">{columns.map(([k]) => <td key={k} className="px-3 py-2">{r[k] || "—"}</td>)}</tr>)}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                {extra}
                <button type="button" onClick={store} disabled={!!busy} className="inline-flex items-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50">
                  {busy === "save" && <Loader2 className="w-4 h-4 animate-spin" />} {save(got)}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
