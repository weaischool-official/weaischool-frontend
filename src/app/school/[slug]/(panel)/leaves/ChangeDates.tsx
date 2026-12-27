"use client";

import React, { useState } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { FIELD, LABEL } from "./shared";

// Longer, shorter or moved: the dates of an approved leave
export function ChangeDates({ url, from, to, note, onSaved }: { url: string; from: string; to: string; note: string; onSaved: () => void }) {
  const [f, setF] = useState<{ start_date: string; end_date: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post(url, f);
      toast.success("Leave dates changed");
      setF(null);
      onSaved();
    } catch (err: any) {
      const d = err?.response?.data?.detail;
      toast.error(typeof d === "string" ? d : "Could not change the dates");
    } finally {
      setSaving(false);
    }
  };

  if (!f) return (
    <button type="button" onClick={() => setF({ start_date: from, end_date: to })}
      className="mt-4 mr-2 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
      <CalendarDays className="w-4 h-4" /> Change dates
    </button>
  );
  return (
    <form onSubmit={save} className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={LABEL}>From
          <input type="date" required value={f.start_date} className={FIELD}
            onChange={(e) => setF({ start_date: e.target.value, end_date: f.end_date < e.target.value ? e.target.value : f.end_date })} />
        </label>
        <label className={LABEL}>To
          <input type="date" required min={f.start_date} value={f.end_date} className={FIELD} onChange={(e) => setF({ ...f, end_date: e.target.value })} />
        </label>
      </div>
      <p className="mt-2 text-xs text-slate-500">{note}</p>
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={saving || (f.start_date === from && f.end_date === to)} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save dates
        </button>
        <button type="button" onClick={() => setF(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
      </div>
    </form>
  );
}
