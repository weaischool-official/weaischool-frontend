"use client";

// Super Admin: turn each module on/off for one school (Basic / Advanced fill the switches)
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { tenantApi } from "@/lib/api";
import { useModules, type ModuleState } from "@/lib/modules";

export function SchoolModules({ schoolId }: { schoolId: string }) {
  const queryClient = useQueryClient();
  const { data: modules, isLoading, isError } = useModules(schoolId);
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (modules) setDraft(Object.fromEntries(modules.map((m) => [m.key, m.on])));
  }, [modules]);

  if (isLoading) return <Box><p className="text-sm text-slate-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Loading modules…</p></Box>;
  if (isError || !modules) return <Box><p className="text-sm text-red-700">Could not load modules.</p></Box>;

  const changed = modules.some((m) => draft[m.key] !== m.on);
  const label = (key: string) => modules.find((m) => m.key === key)?.label || key;
  const missing = modules.filter((m) => draft[m.key] && m.needs && !draft[m.needs]);
  const applyPlan = (plan: "basic" | "advanced") =>
    setDraft(Object.fromEntries(modules.map((m) => [m.key, plan === "advanced" || m.plan === "basic"])));

  const save = async () => {
    setSaving(true);
    try {
      await tenantApi.updateFeatures(schoolId, draft);
      await queryClient.invalidateQueries({ queryKey: ["modules", schoolId] });
      toast.success("Modules saved. The school sees the change within a minute.");
    } catch (e: unknown) {
      const err = e as { response?: { data?: { detail?: string } } };
      toast.error(err.response?.data?.detail || "Could not save modules");
    } finally {
      setSaving(false);
    }
  };

  const group = (plan: ModuleState["plan"], title: string) => (
    <div>
      <p className="text-xs font-semibold text-slate-500 mb-2">{title}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {modules.filter((m) => m.plan === plan).map((m) => (
          <label key={m.key} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={!!draft[m.key]}
              onChange={(e) => setDraft({ ...draft, [m.key]: e.target.checked })}
            />
            <span className="text-sm text-slate-800 flex-1">{m.label}</span>
            <span className={`text-xs font-medium ${draft[m.key] ? "text-emerald-700" : "text-slate-400"}`}>{draft[m.key] ? "On" : "Off"}</span>
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <Box>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-foreground">Modules</h3>
          <p className="text-sm text-slate-500">Off = hidden from the school&apos;s website and apps, and blocked on the server. Data is kept.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => applyPlan("basic")} className="h-9 px-3 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50">Apply Basic</button>
          <button type="button" onClick={() => applyPlan("advanced")} className="h-9 px-3 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50">Apply Advanced</button>
        </div>
      </div>
      <p className="text-xs text-slate-500">Always on (core): Dashboard, Students, Staff, Classes, Settings, Session change, app login.</p>
      {group("basic", "BASIC PLAN")}
      {group("advanced", "ADVANCED PLAN (extra)")}
      {missing.length > 0 && (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {missing.map((m) => `${m.label} needs ${label(m.needs!)}`).join(". ")}. Turn it on too, or these pages will not work fully.
        </p>
      )}
      <div className="flex justify-end">
        <button type="button" onClick={save} disabled={!changed || saving}
          className="h-10 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}Save modules
        </button>
      </div>
    </Box>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">{children}</div>;
}
