// God Mode = the owner's Control Room: every service live, traffic and errors, who is online,
// every school, and the switches. Owner only (members never see it). Every switch asks for a
// reason, then the owner code (OwnerCodeDialog), and is written to the Activity Log.
"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Activity, AlertTriangle, CheckCircle2, Circle, Cpu, Database, ExternalLink, Loader2, LogOut, Power,
  RefreshCw, Shield, XCircle,
} from "lucide-react";
import { godModeApi } from "@/lib/api";
import { useSaSections } from "@/lib/saAccess";
import { timeAgo } from "@/lib/utils";
import { Figures } from "@/components/shared/Figures";
import { ServerCheck } from "@/components/superadmin/ServerCheck";
import { LoadError } from "@/components/shared/LoadError";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Tab = "overview" | "bills" | "traffic" | "people" | "schools" | "controls" | "internals";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Live status" },
  { id: "bills", label: "APIs & bills" },
  { id: "traffic", label: "Traffic & errors" },
  { id: "people", label: "People & activity" },
  { id: "schools", label: "Schools" },
  { id: "controls", label: "Controls" },
  { id: "internals", label: "Database & Redis" },
];
const errorText = (e: any, fallback: string) => e?.response?.data?.error?.message || e?.response?.data?.detail || fallback;
const STATUS: Record<string, { text: string; dot: string; label: string }> = {
  ok: { text: "text-green-700", dot: "bg-green-500", label: "OK" },
  warn: { text: "text-amber-700", dot: "bg-amber-500", label: "Check" },
  down: { text: "text-red-700", dot: "bg-red-500", label: "Down" },
  off: { text: "text-slate-500", dot: "bg-slate-300", label: "Off" },
};
const ago = (iso?: string | null) => (iso ? timeAgo(iso) : "never");

function askReason(question: string): string | null {
  const r = window.prompt(`${question}\n\nWrite the reason (at least 10 letters). It goes to the Activity Log.`);
  if (r === null) return null;
  if (r.trim().length < 10) {
    toast.error("Reason must be at least 10 letters.");
    return null;
  }
  return r.trim();
}

export default function ControlRoomPage() {
  const { data: sections, isLoading } = useSaSections();
  const [tab, setTab] = useState<Tab>("overview");
  if (isLoading) return <p className="text-slate-500 text-sm">Loading…</p>;
  if (sections !== null) return <p className="text-slate-600">God Mode is only for the owner.</p>;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-indigo-600/15 flex items-center justify-center">
          <Shield className="w-6 h-6 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">God Mode</h1>
          <p className="text-slate-500 text-sm">Your control room: every service, school and switch, live. Refreshes by itself.</p>
        </div>
      </div>
      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto [scrollbar-width:none]">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${tab === t.id
              ? "border-indigo-500 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "overview" && <Overview />}
      {tab === "bills" && <Bills />}
      {tab === "traffic" && <Traffic />}
      {tab === "people" && <People />}
      {tab === "schools" && <Schools />}
      {tab === "controls" && <Controls />}
      {tab === "internals" && <Internals />}
    </div>
  );
}

function useLive() {
  return useQuery({ queryKey: ["gm-live"], queryFn: () => godModeApi.live().then((r) => r.data), refetchInterval: 10_000 });
}

function useAppCrashes() {
  return useQuery({ queryKey: ["gm-app-crashes"], refetchInterval: 60_000, queryFn: async () => {
    const list: any[] = (await godModeApi.appCrashes()).data.crashes;
    return { list, last24h: list.filter((c) => Date.now() - new Date(c.last_at).getTime() < 86_400_000).length };
  } });
}

function Box({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-slate-200 rounded-xl">
      <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-slate-100">
        <h2 className="font-semibold text-slate-900 text-sm">{title}</h2>
        {right}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-2xl font-semibold mt-1 ${tone || "text-slate-900"}`}><Figures value={value} /></p>
    </div>
  );
}

// ── Live status ───────────────────────────────────────────────
function Overview() {
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["gm-status"], queryFn: () => godModeApi.status().then((r) => r.data), refetchInterval: 15_000,
  });
  const { data: live } = useLive();
  const { data: crashes } = useAppCrashes();
  if (!data) return (
    <div className="space-y-5">
      <ServerCheck />
      <p className="text-slate-500 text-sm">{isError ? "The list of services comes back when the server answers." : "Checking every service…"}</p>
    </div>
  );
  const groups: [string, string][] = [["core", "Core"], ["service", "Services"], ["school", "School tools"],
    ["provider", "Deploys and builds"], ["security", "Security"]];
  return (
    <div className="space-y-5">
      <ServerCheck />
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Stat label="Down" value={data.summary.down} tone={data.summary.down ? "text-red-700" : "text-slate-900"} />
        <Stat label="Need a look" value={data.summary.warn} tone={data.summary.warn ? "text-amber-700" : "text-slate-900"} />
        <Stat label="Requests / min" value={live?.per_minute ?? "…"} />
        <Stat label="Server errors (60 min)" value={live?.last_60_min?.c5xx ?? "…"}
          tone={live?.last_60_min?.c5xx ? "text-red-700" : "text-slate-900"} />
        <Stat label="App crashes (24 h)" value={crashes?.last24h ?? "…"} tone={crashes?.last24h ? "text-red-700" : "text-slate-900"} />
        <Stat label="Online now" value={live?.online_count ?? "…"} />
      </div>
      {groups.map(([g, label]) => {
        const cards = data.cards.filter((c: any) => c.group === g);
        if (!cards.length) return null;
        return (
          <Box key={g} title={label} right={g === "core" && (
            <button onClick={() => refetch()} className="text-xs text-slate-500 flex items-center gap-1">
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} /> Checked {ago(data.checked_at)}
            </button>)}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {cards.map((c: any) => <ServiceCard key={c.key} c={c} />)}
            </div>
          </Box>
        );
      })}
    </div>
  );
}

function ServiceCard({ c }: { c: any }) {
  const s = STATUS[c.status] || STATUS.off;
  return (
    <div className="border border-slate-200 rounded-lg p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-sm text-slate-900 flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${s.dot}`} /> {c.name}
        </p>
        <span className={`text-xs font-medium ${s.text}`}>
          {s.label}{c.latency_ms != null && c.latency_ms > 0 ? ` · ${Math.round(c.latency_ms)} ms` : ""}
        </span>
      </div>
      {c.detail && <p className="text-xs text-slate-600 mt-1.5 break-words">{c.detail}</p>}
      {c.error && <p className="text-xs text-red-700 mt-1">{c.error}</p>}
      {!c.error && c.last_error && <p className="text-xs text-slate-400 mt-1">Last error {ago(c.last_error.at)}: {c.last_error.error}</p>}
      {c.items?.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {c.items.slice(0, 3).map((i: any, n: number) => (
            <li key={n} className="text-xs text-slate-500 truncate">{i.status}{i.result ? `/${i.result}` : ""} · {i.name || "—"}</li>
          ))}
        </ul>
      )}
      {c.link && (
        <a href={c.link} target="_blank" rel="noreferrer" className="text-xs text-indigo-600 mt-2 inline-flex items-center gap-1">
          Open <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
}

// ── APIs & bills ──────────────────────────────────────────────
const BAR: Record<string, string> = { ok: "bg-green-500", warn: "bg-amber-500", down: "bg-red-500", off: "bg-slate-300" };

function Bills() {
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ["gm-bills"], queryFn: () => godModeApi.bills().then((r) => r.data), refetchInterval: 60_000,
  });
  if (isError && !data) return <LoadError onRetry={refetch} />;
  if (!data) return <p className="text-slate-500 text-sm">Reading the usage of every service…</p>;
  const s = data.summary;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Over 95 % of a limit" value={s.over} tone={s.over ? "text-red-700" : "text-slate-900"} />
        <Stat label="Over 80 % (look soon)" value={s.near} tone={s.near ? "text-amber-700" : "text-slate-900"} />
        <Stat label="Read live" value={`${s.live} of ${s.total}`} />
        <Stat label="On a free plan" value={`${data.items.filter((i: any) => i.cost.startsWith("₹0")).length} of ${s.total}`} />
      </div>
      <Box title="Every API and bill (closest to its limit first)" right={
        <button onClick={() => refetch()} className="text-xs text-slate-500 flex items-center gap-1">
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} /> Checked {ago(data.checked_at)}
        </button>}>
        <p className="text-xs text-slate-500 mb-3">Amber at 80 %, red at 95 %. At 90 % you also get one email a day for that limit.
          Pause stops a paid service for every school or one school; it asks for a reason and your approval code.</p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {data.items.map((i: any) => <BillCard key={i.key} i={i} schools={data.schools} />)}
        </div>
      </Box>
    </div>
  );
}

function BillCard({ i, schools }: { i: any; schools: { id: string; name: string }[] }) {
  const st = STATUS[i.status] || STATUS.off;
  return (
    <div className={`border rounded-lg p-4 ${i.status === "down" ? "border-red-300" : i.status === "warn" ? "border-amber-300" : "border-slate-200"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium text-sm text-slate-900 flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${st.dot}`} /> {i.name}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">{i.what}</p>
        </div>
        <span className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${i.live ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-500"}`}>
          {i.live ? "Live" : "Plan only"}
        </span>
      </div>
      <p className="text-xs text-slate-700 mt-2"><span className="font-medium">{i.plan}</span> · {i.cost}</p>
      {i.meters.map((m: any) => (
        <div key={m.label} className="mt-3">
          <div className="flex justify-between text-xs">
            <span className="text-slate-600">{m.label}</span>
            <span className={`font-medium ${(STATUS[m.status] || STATUS.off).text}`}>
              {m.used ?? "?"} / {m.limit?.toLocaleString("en-IN")} {m.unit} {m.pct != null && `· ${m.pct} %`}
            </span>
          </div>
          <div className="h-2 bg-slate-100 rounded-full mt-1 overflow-hidden">
            <div className={`h-full ${BAR[m.status] || BAR.off}`} style={{ width: `${Math.min(100, m.pct ?? 0)}%` }} />
          </div>
          {m.note && <p className="text-[11px] text-slate-400 mt-0.5">{m.note}</p>}
        </div>
      ))}
      {i.notes.length > 0 && (
        <ul className="mt-2 space-y-0.5 list-disc pl-4">
          {i.notes.map((n: string) => <li key={n} className="text-xs text-slate-600">{n}</li>)}
        </ul>
      )}
      {i.pause && <PausePanel p={i.pause} schools={schools} />}
      <div className="flex flex-wrap items-center gap-2 mt-3">
        {i.upgrade && (
          <a href={i.upgrade} target="_blank" rel="noreferrer"
            className="text-xs font-medium bg-indigo-600 text-white rounded-md px-3 py-1.5 inline-flex items-center gap-1 hover:bg-indigo-700">
            Pay / billing <ExternalLink className="w-3 h-3" />
          </a>
        )}
        <a href={i.link} target="_blank" rel="noreferrer"
          className="text-xs border border-slate-200 rounded-md px-3 py-1.5 text-slate-700 inline-flex items-center gap-1 hover:bg-slate-50">
          Usage <ExternalLink className="w-3 h-3" />
        </a>
        {i.panel && (
          <Link href={i.panel} className="text-xs border border-slate-200 rounded-md px-3 py-1.5 text-slate-700 hover:bg-slate-50">
            Settings page
          </Link>
        )}
      </div>
    </div>
  );
}

function PausePanel({ p, schools }: { p: any; schools: { id: string; name: string }[] }) {
  const qc = useQueryClient();
  const [school, setSchool] = useState("");
  const [busy, setBusy] = useState("");
  const pausedIds = new Set(p.schools.map((s: any) => s.id));
  const run = async (id: string, question: string, data: { tenant_id?: string; paused: boolean }) => {
    const reason = askReason(question);
    if (!reason) return;
    setBusy(id);
    try {
      toast.success((await godModeApi.pauseService({ service: p.service, reason, ...data })).data.message);
      setSchool("");
      qc.invalidateQueries({ queryKey: ["gm-bills"] });
    } catch (e) { toast.error(errorText(e, "Could not do it")); } finally { setBusy(""); }
  };
  return (
    <div className={`mt-3 rounded-lg p-3 ${p.all ? "bg-red-50 border border-red-200" : "bg-slate-50"}`}>
      <div className="flex items-center justify-between gap-2">
        <p className={`text-xs font-medium ${p.all ? "text-red-700" : "text-slate-700"}`}>
          {p.all ? "Paused for every school" : p.schools.length ? `Paused for ${p.schools.length} school(s)` : "Running for every school"}
        </p>
        <button disabled={!!busy} onClick={() => run("all", p.all ? "Start it again for every school?" : "Pause it for EVERY school?", { paused: !p.all })}
          className={`text-xs rounded-md px-2.5 py-1 inline-flex items-center gap-1 disabled:opacity-50 ${p.all
            ? "bg-green-600 text-white hover:bg-green-700" : "border border-red-300 text-red-700 hover:bg-red-50"}`}>
          {busy === "all" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Power className="w-3 h-3" />}
          {p.all ? "Start for all" : "Pause for all"}
        </button>
      </div>
      {p.schools.length > 0 && (
        <ul className="mt-2 space-y-1">
          {p.schools.map((s: any) => (
            <li key={s.id} className="flex items-center justify-between text-xs text-slate-600">
              <span>Paused: {s.name}</span>
              <button disabled={!!busy} onClick={() => run(s.id, `Start it again for ${s.name}?`, { tenant_id: s.id, paused: false })}
                className="text-green-700 hover:underline disabled:opacity-50">{busy === s.id ? "…" : "Start"}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2 mt-2">
        <select value={school} onChange={(e) => setSchool(e.target.value)} aria-label="School to pause"
          className="flex-1 min-w-0 text-xs border border-slate-200 rounded-md px-2 py-1 bg-white">
          <option value="">Pause for one school…</option>
          {schools.filter((s) => !pausedIds.has(s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button disabled={!school || !!busy}
          onClick={() => run("one", `Pause it for ${schools.find((s) => s.id === school)?.name}?`, { tenant_id: school, paused: true })}
          className="text-xs border border-red-300 text-red-700 rounded-md px-2.5 py-1 hover:bg-red-50 disabled:opacity-40">
          {busy === "one" ? "…" : "Pause"}
        </button>
      </div>
    </div>
  );
}

// ── Traffic & errors ──────────────────────────────────────────
function Traffic() {
  const { data, isError, refetch } = useLive();
  if (isError && !data) return <LoadError onRetry={refetch} />;
  if (!data) return <p className="text-slate-500 text-sm">Loading…</p>;
  const series = data.series.map((s: any) => ({ ...s, t: new Date(s.minute).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) }));
  const up = data.uptime_seconds;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Requests (60 min)" value={data.last_60_min.requests} />
        <Stat label="4xx (60 min)" value={data.last_60_min.c4xx} />
        <Stat label="5xx (60 min)" value={data.last_60_min.c5xx} tone={data.last_60_min.c5xx ? "text-red-700" : ""} />
        <Stat label="API up for" value={`${Math.floor(up / 3600)} h ${Math.floor((up % 3600) / 60)} m`} />
      </div>
      <Box title="Requests per minute (last hour)" right={<span className="text-xs text-slate-400">Counts start again after every deploy</span>}>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series}>
              <XAxis dataKey="t" tick={{ fontSize: 11 }} interval={9} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} width={32} />
              <Tooltip />
              <Area type="monotone" dataKey="requests" name="Requests" stroke="#4f46e5" fill="#4f46e520" />
              <Area type="monotone" dataKey="c4xx" name="4xx" stroke="#d97706" fill="#d9770620" />
              <Area type="monotone" dataKey="c5xx" name="5xx" stroke="#dc2626" fill="#dc262630" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Box>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <EndpointTable title="Slowest endpoints (p95)" rows={data.slowest} />
        <EndpointTable title="Busiest endpoints" rows={data.busiest} />
      </div>
      <Box title={`Last server errors (${data.errors.length})`}>
        {data.errors.length === 0 ? <p className="text-sm text-slate-500">No server errors since the last deploy.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 pr-3">When</th><th className="pr-3">Endpoint</th><th className="pr-3">Code</th><th className="pr-3">Error</th><th>School</th></tr></thead>
              <tbody>
                {data.errors.map((e: any, i: number) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="py-1.5 pr-3 whitespace-nowrap text-slate-500">{ago(e.at)}</td>
                    <td className="pr-3 font-mono text-xs">{e.endpoint}</td>
                    <td className="pr-3 text-red-700">{e.status}</td>
                    <td className="pr-3">{e.error}</td>
                    <td>{e.school_name || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>
      <AppCrashes />
    </div>
  );
}

// Sent by the school phone apps (JavaScript errors). Crashes inside Android itself are in Google Play Console.
function AppCrashes() {
  const { data: crashes, isError } = useAppCrashes();
  const data = crashes?.list;
  return (
    <Box title={`Phone app crashes, last 30 days (${data?.length ?? "…"})`}
      right={<span className="text-xs text-slate-400">Same crash in one school = one line</span>}>
      {isError ? <p className="text-sm text-red-700">Could not load the crashes.</p>
        : !data ? <p className="text-sm text-slate-500">Loading…</p>
        : data.length === 0 ? <p className="text-sm text-slate-500">No crashes reported.</p> : (
          <ul className="divide-y divide-slate-100">
            {data.map((c: any) => (
              <li key={`${c.school_name}${c.fingerprint}`} className="py-2.5">
                <details>
                  <summary className="cursor-pointer text-sm text-slate-900 break-words">
                    {c.message} <span className="text-red-700 font-medium">× {c.times}</span>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      {c.school_name} · last {ago(c.last_at)} · first {ago(c.first_at)} · {c.platform} · app {c.app_version}
                    </span>
                  </summary>
                  <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{c.stack || "No code path was sent."}</pre>
                </details>
              </li>
            ))}
          </ul>
        )}
    </Box>
  );
}

function EndpointTable({ title, rows }: { title: string; rows: any[] }) {
  return (
    <Box title={title}>
      {rows.length === 0 ? <p className="text-sm text-slate-500">No requests yet.</p> : (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-1">Endpoint</th><th className="text-right">Calls</th><th className="text-right">Avg</th><th className="text-right">p95</th><th className="text-right">5xx</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.endpoint} className="border-t border-slate-100">
                <td className="py-1.5 font-mono text-xs truncate max-w-[220px]">{r.endpoint}</td>
                <td className="text-right">{r.count}</td>
                <td className="text-right">{Math.round(r.avg_ms)} ms</td>
                <td className={`text-right ${r.p95_ms > 1000 ? "text-red-700" : ""}`}>{Math.round(r.p95_ms)} ms</td>
                <td className={`text-right ${r.errors ? "text-red-700" : "text-slate-400"}`}>{r.errors}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Box>
  );
}

// ── People & activity ─────────────────────────────────────────
function People() {
  const { data, isError, refetch } = useLive();
  const qc = useQueryClient();
  const [busy, setBusy] = useState("");
  if (isError && !data) return <LoadError onRetry={refetch} />;
  if (!data) return <p className="text-slate-500 text-sm">Loading…</p>;
  const l = data.logins_24h || {};
  const signOut = async (u: any) => {
    const reason = askReason(`Sign out ${u.name} (${u.email}) on every device?`);
    if (!reason) return;
    setBusy(u.user_id);
    try {
      const r = await godModeApi.killSessions({ scope: "user", user_id: u.user_id, reason });
      toast.success(r.data.message);
      qc.invalidateQueries({ queryKey: ["gm-live"] });
    } catch (e) { toast.error(errorText(e, "Could not sign out")); } finally { setBusy(""); }
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Online now (5 min)" value={data.online_count} />
        <Stat label="Signed-in logins" value={data.users_with_sessions ?? "—"} />
        <Stat label="Sign-ins (24 h)" value={l.LOGIN_SUCCESS || 0} />
        <Stat label="Wrong passwords (24 h)" value={(l.LOGIN_FAILED || 0) + (l.LOGIN_BLOCKED || 0)} tone={l.LOGIN_FAILED ? "text-amber-700" : ""} />
        <Stat label="Wrong codes (24 h)" value={(l.LOGIN_OTP_FAILED || 0) + (l.OWNER_CODE_FAILED || 0)}
          tone={(l.LOGIN_OTP_FAILED || l.OWNER_CODE_FAILED) ? "text-red-700" : ""} />
      </div>
      <Box title={`Online now (${data.online_count})`}>
        {data.online.length === 0 ? <p className="text-sm text-slate-500">Nobody in the last 5 minutes.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 pr-3">Person</th><th className="pr-3">Role</th><th className="pr-3">School</th><th className="pr-3">Device / IP</th><th className="pr-3">Last page</th><th className="pr-3">Seen</th><th /></tr></thead>
              <tbody>
                {data.online.map((u: any) => (
                  <tr key={u.user_id} className="border-t border-slate-100">
                    <td className="py-1.5 pr-3"><p className="font-medium">{u.name}</p><p className="text-xs text-slate-500">{u.email}</p></td>
                    <td className="pr-3 text-xs">{u.role.replace(/_/g, " ").toLowerCase()}</td>
                    <td className="pr-3">{u.school_name || "—"}</td>
                    <td className="pr-3 text-xs">{u.device}<br /><span className="text-slate-400">{u.ip}</span></td>
                    <td className="pr-3 font-mono text-xs truncate max-w-[180px]">{u.path}</td>
                    <td className="pr-3 text-xs text-slate-500 whitespace-nowrap">{ago(u.last_seen)}</td>
                    <td>
                      <button onClick={() => signOut(u)} disabled={busy === u.user_id}
                        className="text-xs text-red-700 border border-red-200 rounded px-2 py-1 hover:bg-red-50 inline-flex items-center gap-1">
                        {busy === u.user_id ? <Loader2 className="w-3 h-3 animate-spin" /> : <LogOut className="w-3 h-3" />} Sign out
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>
      <Box title="Live activity (newest 30)" right={<Link href="/activity" className="text-xs text-indigo-600">Full Activity Log</Link>}>
        <ul className="divide-y divide-slate-100">
          {data.feed.map((f: any) => (
            <li key={f.id} className="py-2 flex items-start gap-3 text-sm">
              {f.success === false ? <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className="text-slate-900"><span className="font-medium">{f.user_name || f.user_email || "System"}</span>{" "}
                  <span className="text-xs text-slate-500">{f.action}</span></p>
                <p className="text-xs text-slate-600 break-words">{f.description}</p>
                <p className="text-xs text-slate-400">{[f.school_name, f.ip_address, f.device].filter(Boolean).join(" · ")}</p>
              </div>
              <span className="text-xs text-slate-400 whitespace-nowrap">{ago(f.created_at)}</span>
            </li>
          ))}
        </ul>
      </Box>
    </div>
  );
}

// ── Schools ───────────────────────────────────────────────────
function Schools() {
  const { data, isError, refetch } = useQuery({ queryKey: ["gm-schools"], queryFn: () => godModeApi.schools().then((r) => r.data), refetchInterval: 30_000 });
  const [busy, setBusy] = useState("");
  if (isError && !data) return <LoadError onRetry={refetch} />;
  if (!data) return <p className="text-slate-500 text-sm">Loading…</p>;
  const run = async (id: string, fn: () => Promise<any>) => {
    setBusy(id);
    try { toast.success((await fn()).data.message); } catch (e) { toast.error(errorText(e, "Could not do it")); } finally { setBusy(""); }
  };
  return (
    <div className="space-y-5">
      {data.attention.length > 0 && (
        <Box title={`Needs attention (${data.attention.length})`}>
          <ul className="space-y-1.5">
            {data.attention.map((a: any, i: number) => (
              <li key={i} className="text-sm flex items-start gap-2">
                <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${a.level === "high" ? "text-red-600" : a.level === "medium" ? "text-amber-600" : "text-slate-400"}`} />
                {a.school_id ? <Link href={`/schools/${a.school_id}`} className="hover:underline">{a.text}</Link> : a.text}
              </li>
            ))}
          </ul>
        </Box>
      )}
      <Box title={`Every school (${data.schools.length})`} right={<span className="text-xs text-slate-400">Suspend and modules: open the school</span>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500">
              <th className="py-1 pr-3">School</th><th className="pr-3">Status</th><th className="pr-3 text-right">Students</th>
              <th className="pr-3 text-right">Requests today</th><th className="pr-3 text-right">Errors</th><th className="pr-3">Attendance today</th>
              <th className="pr-3 text-right">Fees (month)</th><th className="pr-3">Tools</th><th className="pr-3">Last activity</th><th />
            </tr></thead>
            <tbody>
              {data.schools.map((s: any) => (
                <tr key={s.id} className="border-t border-slate-100 align-top">
                  <td className="py-2 pr-3"><Link href={`/schools/${s.id}`} className="font-medium text-indigo-700 hover:underline">{s.school_name}</Link>
                    <p className="text-xs text-slate-400">{s.plan ? `${s.plan} · ${s.ends_at ? `paid till ${s.ends_at}` : "not paid yet"}` : "No plan"}</p></td>
                  <td className={`pr-3 text-xs ${s.status === "SUSPENDED" ? "text-red-700" : "text-slate-700"}`}>{s.status}</td>
                  <td className="pr-3 text-right">{s.students}</td>
                  <td className="pr-3 text-right">{s.requests}</td>
                  <td className={`pr-3 text-right ${s.errors ? "text-red-700" : "text-slate-400"}`}>{s.errors}</td>
                  <td className="pr-3 text-xs">{s.attendance_today ? `${s.attendance_today} class(es)` : "—"}</td>
                  <td className="pr-3 text-right">₹{Math.round(s.fees_this_month).toLocaleString("en-IN")}</td>
                  <td className="pr-3 text-xs text-slate-600">
                    {[s.app_users ? `${s.app_users} app` : null, s.razorpay ? "Razorpay" : null, s.sms ? "SMS" : null,
                      s.gps_last ? `GPS ${ago(s.gps_last)}` : null, s.card_last ? `Card ${ago(s.card_last)}` : null,
                      s.modules_off ? `${s.modules_off} modules off` : null].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="pr-3 text-xs text-slate-500 whitespace-nowrap">{ago(s.last_activity)}</td>
                  <td className="whitespace-nowrap space-x-1">
                    <button disabled={!!busy} onClick={() => { const r = askReason(`Sign out everyone in ${s.school_name}?`); if (r) run(s.id + "o", () => godModeApi.killSessions({ scope: "school", tenant_id: s.id, reason: r })); }}
                      className="text-xs border border-slate-300 rounded px-2 py-1 hover:bg-slate-50">{busy === s.id + "o" ? "…" : "Sign out all"}</button>
                    <button disabled={!!busy} onClick={() => { const r = askReason(`Clear the caches of ${s.school_name}?`); if (r) run(s.id + "c", () => godModeApi.clearTenantCache(s.id, r)); }}
                      className="text-xs border border-slate-300 rounded px-2 py-1 hover:bg-slate-50">{busy === s.id + "c" ? "…" : "Clear cache"}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Box>
    </div>
  );
}

// ── Controls ──────────────────────────────────────────────────
function Controls() {
  const qc = useQueryClient();
  const { data, isError, refetch } = useQuery({ queryKey: ["gm-controls"], queryFn: () => godModeApi.controls().then((r) => r.data) });
  const { data: live } = useLive();
  const [message, setMessage] = useState("");
  const [off, setOff] = useState<string[] | null>(null);
  const [busy, setBusy] = useState("");
  if (isError && !data) return <LoadError onRetry={refetch} />;
  if (!data) return <p className="text-slate-500 text-sm">Loading…</p>;
  const disabled: string[] = off ?? data.disabled_modules;
  const m = data.maintenance;
  const run = async (id: string, fn: () => Promise<any>) => {
    setBusy(id);
    try {
      toast.success((await fn()).data.message);
      setOff(null);
      qc.invalidateQueries({ queryKey: ["gm-controls"] });
      qc.invalidateQueries({ queryKey: ["gm-live"] });
    } catch (e) { toast.error(errorText(e, "Could not do it")); } finally { setBusy(""); }
  };
  const changed = JSON.stringify([...disabled].sort()) !== JSON.stringify([...data.disabled_modules].sort());
  return (
    <div className="space-y-5">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800 flex gap-2">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
        Every switch asks for a reason and then the approval code from your email, and is written to the Activity Log.
        Big switches also send you an email. A sign-in older than 12 hours must sign in again before using a switch.
      </div>

      <Box title="Maintenance mode">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${m.on ? "text-red-700" : "text-green-700"}`}>
            <Circle className={`w-3 h-3 ${m.on ? "fill-red-600" : "fill-green-600"}`} /> {m.on ? `ON since ${ago(m.since)}` : "OFF: everyone can use the site"}
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-2">ON = schools, teachers, parents and apps get your message; only Super Admin can sign in. GPS, payments and app build webhooks keep working.</p>
        {!m.on && (
          <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={300} placeholder={data.default_message}
            className="mt-3 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
        )}
        <button disabled={!!busy}
          onClick={() => { const r = askReason(m.on ? "Turn maintenance mode OFF?" : "Turn maintenance mode ON? Every school user is stopped."); if (r) run("m", () => godModeApi.setMaintenance({ on: !m.on, message: message || undefined, reason: r })); }}
          className={`mt-3 inline-flex items-center gap-2 text-sm font-medium rounded-lg px-4 py-2 text-white ${m.on ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"}`}>
          {busy === "m" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />} {m.on ? "Turn OFF" : "Turn ON"}
        </button>
      </Box>

      <Box title="Switch a module off for every school">
        <p className="text-xs text-slate-500 mb-3">For emergencies (e.g. a broken module). Ticked = off for all schools, on top of each school&apos;s own switches.</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {data.modules.map((mod: any) => (
            <label key={mod.key} className={`flex items-center gap-2 text-sm border rounded-lg px-3 py-2 cursor-pointer ${disabled.includes(mod.key) ? "border-red-300 bg-red-50 text-red-800" : "border-slate-200"}`}>
              <input type="checkbox" checked={disabled.includes(mod.key)}
                onChange={(e) => setOff(e.target.checked ? [...disabled, mod.key] : disabled.filter((k) => k !== mod.key))} />
              {mod.label}
            </label>
          ))}
        </div>
        <button disabled={!changed || !!busy}
          onClick={() => { const r = askReason("Save which modules are off for every school?"); if (r) run("mod", () => godModeApi.setDisabledModules(disabled, r)); }}
          className="mt-3 text-sm font-medium rounded-lg px-4 py-2 bg-indigo-600 text-white disabled:opacity-40">
          {busy === "mod" ? "Saving…" : "Save"}
        </button>
      </Box>

      <Box title="Sign everyone out">
        <p className="text-xs text-slate-500 mb-3">Every login on every device is signed out, except this device. One person or one school: use People or Schools.</p>
        <button disabled={!!busy}
          onClick={() => { const r = askReason("Sign out EVERY user on every device (except this one)?"); if (r && window.confirm("Really sign out everyone?")) run("all", () => godModeApi.killSessions({ scope: "all", reason: r })); }}
          className="text-sm font-medium rounded-lg px-4 py-2 bg-red-600 text-white inline-flex items-center gap-2">
          {busy === "all" ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />} Sign out everyone
        </button>
      </Box>

      <Box title="Background jobs">
        <div className="space-y-2">
          {Object.entries(data.jobs).map(([key, label]: [string, any]) => {
            const runs = Object.entries(live?.jobs || {}).filter(([k]) => k === key || (key === "results_push" && k.includes("push"))).map(([, v]) => v as any)
              .sort((a, b) => Number(a.last_ok) - Number(b.last_ok)); // a failed one is shown first
            const j = runs[0];
            return (
              <div key={key} className="flex flex-wrap items-center justify-between gap-2 border border-slate-200 rounded-lg px-3 py-2">
                <div className="text-sm">
                  <p className="font-medium">{label}</p>
                  <p className="text-xs text-slate-500">{j ? `Last run ${ago(j.last_run)} · ${j.last_ok ? "ok" : "failed"} · ${j.runs} runs, ${j.errors} failed${j.last_error ? ` · last error ${j.last_error}` : ""}` : "No run since the last deploy yet"}</p>
                </div>
                <button disabled={!!busy} onClick={() => { const r = askReason(`Run "${label}" now?`); if (r) run("j" + key, () => godModeApi.runJob(key, r)); }}
                  className="text-xs border border-slate-300 rounded px-3 py-1.5 hover:bg-slate-50">{busy === "j" + key ? "Running…" : "Run now"}</button>
              </div>
            );
          })}
        </div>
      </Box>

      <Box title="Apps, builds and OTA updates">
        <p className="text-sm text-slate-600">Builds and app updates start from the Apps page (they already ask for the approval code where needed). Their live state is on the Live status tab.</p>
        <Link href="/apps" className="mt-2 inline-block text-sm text-indigo-600">Open Apps</Link>
      </Box>
    </div>
  );
}

// ── Database & Redis ──────────────────────────────────────────
function Internals() {
  const qc = useQueryClient();
  const { data: tables } = useQuery({ queryKey: ["gm-tables"], queryFn: () => godModeApi.dbTables().then((r) => r.data) });
  const { data: mig } = useQuery({ queryKey: ["gm-mig"], queryFn: () => godModeApi.listMigrations().then((r) => r.data) });
  const [pattern, setPattern] = useState("*");
  const { data: keys, refetch, isFetching } = useQuery({
    queryKey: ["gm-redis", pattern], queryFn: () => godModeApi.redisKeys(pattern).then((r) => r.data),
  });
  const [value, setValue] = useState<any>(null);
  const open = async (key: string) => {
    try { setValue((await godModeApi.getRedisValue(key)).data); } catch (e) { toast.error(errorText(e, "Could not read")); }
  };
  const del = async (key: string) => {
    if (!window.confirm(`Delete Redis key ${key}?`)) return;
    try { await godModeApi.deleteRedisKey(key); toast.success("Deleted"); setValue(null); qc.invalidateQueries({ queryKey: ["gm-redis"] }); }
    catch (e) { toast.error(errorText(e, "Could not delete")); }
  };
  return (
    <div className="space-y-5">
      <Box title="Database version">
        {mig ? (
          <p className="text-sm flex items-center gap-2">
            {mig.is_at_head ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <AlertTriangle className="w-4 h-4 text-amber-600" />}
            Database at <span className="font-mono">{mig.current_revision}</span>, code at <span className="font-mono">{mig.code_heads.join(", ")}</span>
            {mig.is_at_head ? " (up to date)" : " (not the same: check the Render deploy log)"}
          </p>
        ) : <p className="text-sm text-slate-500">Loading…</p>}
      </Box>
      <Box title={`Tables (${tables?.total_tables ?? "…"})`} right={<span className="text-xs text-slate-400 flex items-center gap-1"><Database className="w-3.5 h-3.5" /> Row counts are Postgres estimates</span>}>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-80 overflow-y-auto">
          {tables?.tables.map((t: any) => (
            <div key={t.table_name} className="bg-slate-50 rounded-lg px-3 py-2">
              <p className="font-mono text-xs truncate">{t.table_name}</p>
              <p className="text-xs text-slate-500">{t.row_count.toLocaleString("en-IN")} rows · {t.size_kb.toLocaleString("en-IN")} KB</p>
            </div>
          ))}
        </div>
      </Box>
      <Box title={`Redis keys (${keys?.total_keys ?? "…"}${keys?.more ? "+" : ""})`}
        right={<button onClick={() => refetch()} className="text-xs text-slate-500 flex items-center gap-1"><RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh</button>}>
        <form onSubmit={(e) => { e.preventDefault(); setPattern((new FormData(e.currentTarget).get("p") as string) || "*"); }} className="flex gap-2 mb-3">
          <input name="p" defaultValue={pattern} className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono flex-1" />
          <button className="text-sm border border-slate-300 rounded-lg px-3">Search</button>
        </form>
        <p className="text-xs text-slate-500 mb-2 flex items-center gap-1"><Cpu className="w-3.5 h-3.5" /> Sign-in keys (sessions, tokens, codes, limits) show only name, type and time left; their values are never shown.</p>
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
          {keys?.keys.map((k: any) => (
            <div key={k.key} className="flex items-center justify-between gap-2 py-1.5">
              <div className="min-w-0">
                <p className="font-mono text-xs truncate">{k.key}</p>
                <p className="text-xs text-slate-400">{k.type} · {k.ttl === -1 ? "no expiry" : `${k.ttl}s left`}{k.secret ? " · sign-in data" : ""}</p>
              </div>
              {k.real_key && (
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => open(k.real_key)} className="text-xs border border-slate-300 rounded px-2 py-0.5">View</button>
                  <button onClick={() => del(k.real_key)} className="text-xs border border-red-200 text-red-700 rounded px-2 py-0.5">Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>
        {value && (
          <pre className="mt-3 bg-slate-900 text-slate-100 text-xs rounded-lg p-3 overflow-auto max-h-64">{JSON.stringify(value, null, 2)}</pre>
        )}
      </Box>
      <div className="flex flex-wrap gap-2 text-xs text-slate-500 items-center">
        <Activity className="w-3.5 h-3.5" /> Links: <a className="text-indigo-600" href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">Supabase</a> ·
        <a className="text-indigo-600" href="https://console.upstash.com" target="_blank" rel="noreferrer">Upstash</a> ·
        <a className="text-indigo-600" href="https://dashboard.render.com" target="_blank" rel="noreferrer">Render</a> ·
        <a className="text-indigo-600" href="https://vercel.com/dashboard" target="_blank" rel="noreferrer">Vercel</a> ·
        <a className="text-indigo-600" href="https://expo.dev" target="_blank" rel="noreferrer">Expo</a>
      </div>
    </div>
  );
}
