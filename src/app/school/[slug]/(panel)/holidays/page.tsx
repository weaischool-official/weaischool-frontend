"use client";

import React, { useState, useEffect } from "react";
import { CalendarDays, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

interface Holiday {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  description: string;
}

const fmt = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

const inputCls =
  "rounded-xl bg-slate-950/60 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";

export default function HolidaysPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [items, setItems] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", start_date: "", end_date: "", description: "" });

  const load = async () => {
    try {
      setLoading(true);
      const res = await api.get("/holidays", { params: { year } });
      setItems(res.data?.data || []);
    } catch {
      toast.error("Failed to load holidays");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post("/holidays", { ...form, end_date: form.end_date || form.start_date });
      setForm({ name: "", start_date: "", end_date: "", description: "" });
      toast.success("Holiday added — parents see it in the app");
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Could not add holiday");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (h: Holiday) => {
    if (!confirm(`Delete "${h.name}"?`)) return;
    try {
      await api.delete(`/holidays/${h.id}`);
      setItems((list) => list.filter((x) => x.id !== h.id));
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Could not delete holiday");
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] p-6 lg:p-8 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/25">
            <CalendarDays className="h-6 w-6 text-rose-400" />
          </div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-white">Holidays</h1>
            <p className="text-sm text-slate-400 mt-1">School holiday calendar · shown to parents in the app</p>
          </div>
        </div>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={inputCls}>
          {[-1, 0, 1].map((d) => {
            const y = new Date().getFullYear() + d;
            return <option key={y} value={y}>{y}</option>;
          })}
        </select>
      </div>

      <form onSubmit={add} className="rounded-2xl border border-white/10 bg-slate-900/70 p-5 mb-6 grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto]">
        <input required maxLength={150} placeholder="Holiday name (e.g. Diwali)" value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
        <label className="flex flex-col text-[11px] text-slate-400 gap-1">From
          <input required type="date" value={form.start_date}
            onChange={(e) => setForm({ ...form, start_date: e.target.value })} className={inputCls} />
        </label>
        <label className="flex flex-col text-[11px] text-slate-400 gap-1">To (optional)
          <input type="date" min={form.start_date} value={form.end_date}
            onChange={(e) => setForm({ ...form, end_date: e.target.value })} className={inputCls} />
        </label>
        <button type="submit" disabled={saving}
          className="self-end inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-40">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Add
        </button>
        <input maxLength={500} placeholder="Note (optional)" value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })} className={`${inputCls} md:col-span-4`} />
      </form>

      {loading ? (
        <div className="flex justify-center py-24">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-500/30 border-t-indigo-500" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-slate-900/60 px-6 py-20 text-center">
          <h3 className="text-lg font-semibold text-white">No holidays for {year}</h3>
          <p className="mt-2 text-sm text-slate-400">Add the first one above.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((h) => (
            <div key={h.id} className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 flex items-center gap-4">
              <div className="flex-1">
                <h3 className="text-base font-bold text-white">{h.name}</h3>
                <p className="text-sm text-slate-300">
                  {fmt(h.start_date)}
                  {h.end_date !== h.start_date ? ` – ${fmt(h.end_date)}` : ""}
                </p>
                {h.description ? <p className="text-xs text-slate-500 mt-1">{h.description}</p> : null}
              </div>
              <button type="button" onClick={() => remove(h)} aria-label={`Delete ${h.name}`}
                className="rounded-lg p-2 text-slate-400 hover:text-rose-400 hover:bg-white/5">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
