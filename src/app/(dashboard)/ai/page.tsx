// Super Admin → AI: is the key there, each school's limit and cost, model per tool, monthly budget. Backend: routers/platform_ai.py
"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { aiError } from "@/lib/ai";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Figures } from "@/components/shared/Figures";
import { LoadError } from "@/components/shared/LoadError";

interface Row { id: string; name: string; slug: string; module_on: boolean; monthly_limit: number; used: number; reused: number; failed: number; cost_usd: number }
interface Overview {
  key_set: boolean; models: Record<string, string>; monthly_budget_usd: number; usd_inr: number; spent_usd: number;
  model_list: { id: string; name: string; input_usd: number; output_usd: number }[];
  tools: { key: string; title: string; default_model: string }[];
  schools: Row[]; errors: { at: string; tool: string; school: string; error: string }[];
}

const card = "rounded-xl border border-slate-200 bg-white p-5";
const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

function SchoolRow({ s, rate, onSaved }: { s: Row; rate: number; onSaved: () => void }) {
  const [limit, setLimit] = useState(String(s.monthly_limit));
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/platform/ai/schools/${s.id}`, { monthly_limit: Number(limit) });
      toast.success(Number(limit) ? `AI is on for ${s.name}: ${Number(limit)} drafts a month` : `AI is off for ${s.name}`);
      onSaved();
    } catch (e) {
      toast.error(aiError(e, "Could not save."));
    } finally {
      setSaving(false);
    }
  };
  return (
    <tr>
      <td className="px-4 py-2"><span className="font-medium text-slate-900">{s.name}</span>
        <span className={`block text-xs ${s.monthly_limit && s.module_on ? "text-emerald-700" : "text-slate-500"}`}>
          {!s.monthly_limit ? "Off" : s.module_on ? "On" : "Off: the AI Assistant module is switched off in Schools"}</span></td>
      <td className="px-4 py-2">
        <div className="flex items-center gap-2">
          <Input type="number" min={0} max={100000} aria-label={`Drafts a month for ${s.name}`} className="w-24" value={limit} onChange={(e) => setLimit(e.target.value)} />
          {limit !== "" && Number(limit) !== s.monthly_limit && <Button size="sm" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save"}</Button>}
        </div>
      </td>
      <td className="px-4 py-2">{s.used}</td><td className="px-4 py-2">{s.reused}</td><td className="px-4 py-2">{s.failed}</td>
      <td className="px-4 py-2 text-right">{inr(s.cost_usd * rate)}</td>
    </tr>
  );
}

export default function AiAdminPage() {
  const qc = useQueryClient();
  const { data, isError, refetch } = useQuery({ queryKey: ["platform-ai"], queryFn: async () => (await api.get("/platform/ai")).data as Overview });
  const [changed, setForm] = useState<{ models: Record<string, string>; budget: string; rate: string } | null>(null);
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState("");
  const reload = () => qc.invalidateQueries({ queryKey: ["platform-ai"] });

  if (isError && !data) return <LoadError onRetry={refetch} />;
  if (!data) return <Loader2 className="h-6 w-6 animate-spin text-indigo-600" aria-label="Loading" />;
  const form = changed ?? { models: data.models, budget: String(data.monthly_budget_usd), rate: String(data.usd_inr) };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    try {
      await api.put("/platform/ai", { models: form.models, monthly_budget_usd: Number(form.budget), usd_inr: Number(form.rate) });
      toast.success("AI settings saved");
      reload();
    } catch (err) {
      toast.error(aiError(err, "Could not save."));
    } finally {
      setBusy("");
    }
  };
  const test = async () => {
    setBusy("test");
    try {
      await api.post("/platform/ai/test", {}, { timeout: 180_000 });
      toast.success("The AI answered. The key works.");
    } catch (err) {
      toast.error(aiError(err, "The AI did not answer."));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI</h1>
        <p className="mt-1 text-sm text-slate-600">Which schools can use the AI Assistant, and what it costs you.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className={card}>
          <p className="text-sm text-slate-600">AI key</p>
          <p className={`mt-1 text-xl font-semibold ${data.key_set ? "text-emerald-700" : "text-slate-900"}`}>{data.key_set ? "On the server" : "Not added yet"}</p>
          {data.key_set
            ? <Button variant="outline" size="sm" className="mt-3" disabled={!!busy} onClick={test}>{busy === "test" ? "Asking the AI…" : "Test the key"}</Button>
            : <p className="mt-2 text-sm text-slate-600">In Render, open the backend service → Environment, add <b>AI_API_KEY</b> and save. AI stays off for every school until then.</p>}
        </div>
        <div className={card}>
          <p className="text-sm text-slate-600">Spent this month</p>
          <p className="mt-1 text-xl font-semibold text-slate-900"><Figures value={inr(data.spent_usd * data.usd_inr)} /></p>
          <p className="mt-2 text-sm text-slate-600">${data.spent_usd.toFixed(2)} of ${data.monthly_budget_usd} budget. At the budget, AI stops for all schools until next month.</p>
        </div>
        <div className={card}>
          <p className="text-sm text-slate-600">Schools with AI on</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">{data.schools.filter((s) => s.monthly_limit && s.module_on).length} of {data.schools.length}</p>
          <p className="mt-2 text-sm text-slate-600">A new school starts with AI off.</p>
        </div>
      </div>

      <section className={`${card} !p-0`}>
        <div className="p-5 pb-3">
          <h2 className="text-base font-semibold text-slate-900">Schools</h2>
          <p className="text-sm text-slate-600">Set how many drafts a school can write in a month. 0 switches AI off for it.</p>
          {data.schools.length > 5 && <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a school…" aria-label="Find a school" className="h-9 max-w-sm mt-3" />}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-slate-600"><tr>
              {["School", "Drafts a month", "Written", "Reused (free)", "Failed"].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}
              <th className="px-4 py-2 text-right font-medium">Cost this month</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{data.schools.filter((s) => s.name.toLowerCase().includes(find.trim().toLowerCase())).map((s) => <SchoolRow key={`${s.id}-${s.monthly_limit}`} s={s} rate={data.usd_inr} onSaved={reload} />)}</tbody>
          </table>
        </div>
      </section>

      <form onSubmit={save} className={`${card} space-y-4`}>
        <h2 className="text-base font-semibold text-slate-900">Model and budget</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.tools.map((t) => (
            <label key={t.key} className="text-sm text-slate-700">{t.title}
              <select className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900" value={form.models[t.key]}
                      onChange={(e) => setForm({ ...form, models: { ...form.models, [t.key]: e.target.value } })}>
                {data.model_list.map((m) => <option key={m.id} value={m.id}>{m.name} (about {inr((0.005 * m.output_usd) * data.usd_inr)} a draft){m.id === t.default_model ? " · default" : ""}</option>)}
              </select>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm text-slate-700">Budget a month, all schools ($)<Input type="number" min={0} max={10000} step="any" required className="mt-1 w-40" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} /></label>
          <label className="text-sm text-slate-700">1 US dollar in ₹<Input type="number" min={1} max={1000} step="any" required className="mt-1 w-32" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} /></label>
          <Button type="submit" disabled={!!busy}>{busy === "save" ? "Saving…" : "Save"}</Button>
        </div>
        <p className="text-sm text-slate-600">The price of a draft is an estimate for a long answer. The cost above uses the real size of each answer; your bill is on the Claude Console.</p>
      </form>

      {data.errors.length > 0 && (
        <section className={card}>
          <h2 className="text-base font-semibold text-slate-900">Last failures</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {data.errors.map((e, i) => <li key={i} className="text-slate-700"><span className="text-slate-500">{when(e.at)} · {e.school} · {data.tools.find((t) => t.key === e.tool)?.title}</span><span className="block break-words">{e.error}</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
