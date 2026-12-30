// Activity Log: who did what, when, from where. Super Admin actions, each school's activity, or everything.
// Backend: /god-mode/audit-logs (+ /schools, /schools/{id}). School changes are logged by middleware/activity_log.py.

"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, History, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { godModeApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Figures } from "@/components/shared/Figures";
import { LoadError } from "@/components/shared/LoadError";

interface Log {
  id: string; action: string; created_at: string | null; description: string; user_role: string; user_id: string | null;
  ip_address: string; success: boolean; user_email: string; user_name: string; school_name: string;
  resource_type: string | null; error: string; device: string;
}
interface LogPage { total: number; page: number; total_pages: number; logs: Log[] }
interface Counts { events: number; logins: number; failed_logins: number; changes: number; deletes: number; refused: number; people: number; last_at: string | null }
interface SchoolRow extends Counts { id: string; school_name: string; slug: string; status: string; deleted: boolean }
interface Person extends Counts { user_id: string; email: string; name: string; role: string; ips: number; last_ip: string }
interface Detail { totals: Counts; people: Person[]; per_day: { date: string; events: number; failed: number }[] }

const PER_PAGE = 50;
const TABS = [["platform", "Super Admin"], ["school", "By school"], ["all", "Everything"]] as const;
type Tab = (typeof TABS)[number][0];
const PERIODS = [[1, "Today"], [7, "Last 7 days"], [30, "Last 30 days"], [90, "Last 90 days"]] as const;
const ACTION_GROUPS = [
  { label: "All actions", value: "" },
  { label: "Logins (all)", value: "LOGIN" },
  { label: "Changes saved", value: "SAVED" },
  { label: "Changes edited", value: "EDITED" },
  { label: "Deleted", value: "DELETED" },
  { label: "School settings by Super Admin", value: "TENANT" },
  { label: "Finance (plans, payments)", value: "PLATFORM" },
  { label: "Logouts", value: "LOGOUT" },
];
const ROLES = [["", "Anyone"], ["SCHOOL_ADMIN", "School admin"], ["TEACHER", "Teacher"], ["NON_TEACHING_STAFF", "Office staff"],
  ["PARENT", "Parent"], ["SUPER_ADMIN", "Super Admin"]] as const;

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const nice = (s: string) => s.replaceAll("_", " ").toLowerCase();
const device = (ua: string) =>
  !ua ? "" : /okhttp|expo|reactnative|cfnetwork|darwin/i.test(ua) ? "App"
    : !/mozilla/i.test(ua) ? "Other program" : /android|iphone|mobile/i.test(ua) ? "Phone browser" : "Computer browser";
const select = "h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700";
const card = "bg-white border border-slate-200 rounded-xl";

function useDebounced(value: string) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value.trim()), 400); return () => clearTimeout(t); }, [value]);
  return v;
}

function Field({ label, children, grow }: { label: string; children: React.ReactNode; grow?: boolean }) {
  return <label className={`text-xs text-slate-500 space-y-1 ${grow ? "flex-1 min-w-[180px]" : ""}`}><span className="block">{label}</span>{children}</label>;
}

function Stat({ label, value, warn }: { label: string; value: number | string; warn?: boolean }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-2xl font-semibold mt-1 ${warn ? "text-red-700" : "text-slate-900"}`}><Figures value={value} /></p>
    </div>
  );
}

/** The log table with its own filters. `fixed` = filters set by the view (scope, school, person). */
function LogList({ fixed, showSchool, person, onClearPerson }: {
  fixed: Record<string, string>; showSchool: boolean; person?: string; onClearPerson?: () => void;
}) {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [role, setRole] = useState("");
  const [failed, setFailed] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const query = useDebounced(search);

  const filters: Record<string, string> = { ...fixed };
  if (action) filters.action = action;
  if (role) filters.role = role;
  if (failed) filters.result = "failed";
  if (from) filters.date_from = from;
  if (to) filters.date_to = to;
  if (query) filters.search = query;

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["audit-logs", page, filters],
    queryFn: () => godModeApi.auditLogs(page, PER_PAGE, filters).then((r) => r.data as LogPage),
  });
  const logs = data?.logs ?? [];
  const cols = ["When", "Action", ...(showSchool ? ["School"] : []), "Done by", "Details", "From"];

  return (
    <div className="space-y-3">
      <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
        <Field label="Action">
          <select className={select} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
            {ACTION_GROUPS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </Field>
        {!fixed.user_id && (
          <Field label="Done by">
            <select className={select} value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
              {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
        )}
        <Field label="From"><Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="h-9" /></Field>
        <Field label="To"><Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="h-9" /></Field>
        <Field label="Search" grow>
          <Input placeholder="Email, page or text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="h-9" />
        </Field>
        <label className="h-9 flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={failed} onChange={(e) => { setFailed(e.target.checked); setPage(1); }} /> Only failed / refused
        </label>
        <Button variant="secondary" onClick={() => refetch()} disabled={isFetching} aria-label="Refresh">
          <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {person && (
        <div className="flex items-center gap-2 text-sm text-slate-700">
          Showing only <span className="font-medium">{person}</span>
          <button type="button" onClick={onClearPerson} className="text-indigo-700 hover:underline">Show everyone</button>
        </div>
      )}

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>{cols.map((h) => <th key={h} className="text-left font-medium px-4 py-2 whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id} className={`align-top ${l.success ? "hover:bg-slate-50" : "bg-red-50/50"}`}>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">{when(l.created_at)}</td>
                  <td className="px-4 py-3">
                    <span className={`font-medium ${l.success ? "text-slate-800" : "text-red-700"}`}>{nice(l.action)}</span>
                    {!l.success && <div className="text-xs text-red-700">{l.error ? `refused (${l.error})` : "failed"}</div>}
                    {l.resource_type && l.resource_type !== "auth" && <div className="text-xs text-slate-500">{nice(l.resource_type)}</div>}
                  </td>
                  {showSchool && <td className="px-4 py-3 whitespace-nowrap text-slate-700">{l.school_name || "Platform"}</td>}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="text-slate-700">{l.user_name || l.user_email || "Unknown"}</div>
                    {l.user_name && <div className="text-xs text-slate-500">{l.user_email}</div>}
                    {l.user_role && <div className="text-xs text-slate-500">{nice(l.user_role)}</div>}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{l.description}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {l.ip_address}{l.device && <div>{device(l.device)}</div>}
                  </td>
                </tr>
              ))}
              {isLoading && <tr><td colSpan={cols.length} className="px-4 py-6 text-center text-slate-500">Loading…</td></tr>}
              {isError && !data && <tr><td colSpan={cols.length} className="p-4"><LoadError onRetry={refetch} /></td></tr>}
              {!isLoading && !isError && logs.length === 0 && (
                <tr><td colSpan={cols.length} className="px-4 py-6 text-center text-slate-500">No actions match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600">
          <span>{data ? `${data.total} actions` : ""}</span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span>Page {data?.page ?? page} of {data?.total_pages ?? 1}</span>
            <Button variant="secondary" disabled={!data || page >= data.total_pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Searchable list of schools with their activity; pick one to open it. */
function SchoolPicker({ days, onPick }: { days: number; onPick: (s: SchoolRow) => void }) {
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["audit-schools", days, q],
    queryFn: () => godModeApi.auditSchools(days, q).then((r) => r.data.schools as SchoolRow[]),
  });
  return (
    <div className="space-y-3">
      <div className="relative max-w-xl">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <Input autoFocus placeholder="Search a school by name or slug" value={search} onChange={(e) => setSearch(e.target.value)}
          className="h-10 pl-9" aria-label="Search a school" />
      </div>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
            <tr>{["School", "Last activity", "Logins", "Failed logins", "Changes", "Deletes", "Refused", "People", ""].map((h) =>
              <th key={h} className="text-left font-medium px-4 py-2 whitespace-nowrap">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data ?? []).map((s) => (
              <tr key={s.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => onPick(s)}>
                <td className="px-4 py-3">
                  <button type="button" className="text-left font-medium text-slate-800">{s.school_name}</button>
                  <div className="text-xs text-slate-500">{s.deleted ? "deleted" : nice(s.status)} · {s.slug}</div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-slate-600">{when(s.last_at)}</td>
                <td className="px-4 py-3">{s.logins}</td>
                <td className={`px-4 py-3 ${s.failed_logins ? "text-red-700 font-medium" : ""}`}>{s.failed_logins}</td>
                <td className="px-4 py-3">{s.changes}</td>
                <td className={`px-4 py-3 ${s.deletes ? "text-amber-700 font-medium" : ""}`}>{s.deletes}</td>
                <td className={`px-4 py-3 ${s.refused ? "text-red-700 font-medium" : ""}`}>{s.refused}</td>
                <td className="px-4 py-3">{s.people}</td>
                <td className="px-4 py-3"><Button variant="secondary" onClick={(e) => { e.stopPropagation(); onPick(s); }}>Open</Button></td>
              </tr>
            ))}
            {isLoading && <tr><td colSpan={9} className="px-4 py-6 text-center text-slate-500">Loading…</td></tr>}
            {isError && !data && <tr><td colSpan={9} className="p-4"><LoadError onRetry={refetch} /></td></tr>}
            {!isLoading && !isError && (data ?? []).length === 0 && <tr><td colSpan={9} className="px-4 py-6 text-center text-slate-500">No school matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** One school: totals, people with their activity (click to filter), per-day bars, and its log. */
function SchoolView({ school, days, onBack }: { school: SchoolRow; days: number; onBack: () => void }) {
  const [person, setPerson] = useState<Person | null>(null);
  const { data, isError, refetch } = useQuery({
    queryKey: ["audit-school", school.id, days],
    queryFn: () => godModeApi.auditSchool(school.id, days).then((r) => r.data as Detail),
  });
  const t = data?.totals;
  const maxDay = Math.max(1, ...(data?.per_day ?? []).map((d) => d.events));
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="secondary" onClick={onBack}><ArrowLeft className="w-4 h-4 mr-1" /> All schools</Button>
        <h2 className="text-lg font-semibold text-slate-900">{school.school_name}</h2>
        <span className="text-xs text-slate-500">{school.deleted ? "deleted" : nice(school.status)}</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat label="Logins" value={t?.logins ?? "…"} />
        <Stat label="Failed logins" value={t?.failed_logins ?? "…"} warn={!!t?.failed_logins} />
        <Stat label="Changes" value={t?.changes ?? "…"} />
        <Stat label="Deletes" value={t?.deletes ?? "…"} warn={!!t?.deletes} />
        <Stat label="Refused actions" value={t?.refused ?? "…"} warn={!!t?.refused} />
        <Stat label="People active" value={t?.people ?? "…"} />
      </div>

      {(data?.per_day ?? []).length > 1 && (
        <div className={`${card} p-4`}>
          <p className="text-sm font-medium text-slate-900 mb-3">Actions per day</p>
          <div className="flex items-end gap-1 h-24" role="img" aria-label="Actions per day">
            {data!.per_day.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col justify-end h-full" title={`${d.date}: ${d.events} actions, ${d.failed} failed`}>
                <div className="bg-indigo-500 rounded-t" style={{ height: `${(d.events / maxDay) * 100}%` }}>
                  {d.failed > 0 && <div className="bg-red-500 rounded-t" style={{ height: `${(d.failed / d.events) * 100}%` }} />}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-2">Red part = failed or refused.</p>
        </div>
      )}

      <div className={`${card} overflow-x-auto`}>
        <div className="px-4 pt-4 flex items-center gap-2 flex-wrap">
          <ShieldAlert className="w-4 h-4 text-indigo-600" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-900">People in this school</p>
          <p className="text-xs text-slate-500">Click a person to see only their actions. Many IPs for one person can mean a shared or stolen login.</p>
        </div>
        <table className="w-full text-sm mt-2">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
            <tr>{["Person", "Role", "Logins", "Failed logins", "Changes", "Deletes", "Refused", "IPs", "Last seen"].map((h) =>
              <th key={h} className="text-left font-medium px-4 py-2 whitespace-nowrap">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.people ?? []).map((p) => (
              <tr key={p.user_id} onClick={() => setPerson(p)} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") setPerson(p); }}
                className={`cursor-pointer ${person?.user_id === p.user_id ? "bg-indigo-50" : "hover:bg-slate-50"}`}>
                <td className="px-4 py-3"><div className="text-slate-800">{p.name || p.email}</div>{p.name && <div className="text-xs text-slate-500">{p.email}</div>}</td>
                <td className="px-4 py-3 whitespace-nowrap">{nice(p.role)}</td>
                <td className="px-4 py-3">{p.logins}</td>
                <td className={`px-4 py-3 ${p.failed_logins ? "text-red-700 font-medium" : ""}`}>{p.failed_logins}</td>
                <td className="px-4 py-3">{p.changes}</td>
                <td className={`px-4 py-3 ${p.deletes ? "text-amber-700 font-medium" : ""}`}>{p.deletes}</td>
                <td className={`px-4 py-3 ${p.refused ? "text-red-700 font-medium" : ""}`}>{p.refused}</td>
                <td className={`px-4 py-3 ${p.ips > 2 ? "text-amber-700 font-medium" : ""}`} title={`Last IP ${p.last_ip}`}>{p.ips}</td>
                <td className="px-4 py-3 whitespace-nowrap text-slate-600">{when(p.last_at)}</td>
              </tr>
            ))}
            {isError && !data && <tr><td colSpan={9} className="p-4"><LoadError onRetry={refetch} /></td></tr>}
            {data && data.people.length === 0 && <tr><td colSpan={9} className="px-4 py-6 text-center text-slate-500">No one was active in this period.</td></tr>}
          </tbody>
        </table>
      </div>

      <LogList key={`${school.id}-${person?.user_id ?? ""}`} showSchool={false}
        fixed={{ tenant_id: school.id, ...(person ? { user_id: person.user_id } : {}) }}
        person={person ? (person.name || person.email) : undefined} onClearPerson={() => setPerson(null)} />
    </div>
  );
}

export default function ActivityLogPage() {
  const [tab, setTab] = useState<Tab>("platform");
  const [days, setDays] = useState(7);
  const [school, setSchool] = useState<SchoolRow | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
            <History className="w-6 h-6 text-indigo-600" /> Activity Log
          </h1>
          <p className="text-slate-500 text-sm mt-1">Who did what, when, from where, in which school</p>
        </div>
        {tab === "school" && (
          <Field label="Period">
            <select className={select} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {PERIODS.map(([d, l]) => <option key={d} value={d}>{l}</option>)}
            </select>
          </Field>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`px-4 py-2 text-sm border-b-2 -mb-px ${tab === k ? "border-indigo-600 text-indigo-700 font-medium" : "border-transparent text-slate-600 hover:text-slate-900"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "platform" && <LogList key="platform" fixed={{ scope: "platform" }} showSchool />}
      {tab === "all" && <LogList key="all" fixed={{ scope: "all" }} showSchool />}
      {tab === "school" && (school
        ? <SchoolView school={school} days={days} onBack={() => setSchool(null)} />
        : <SchoolPicker days={days} onPick={setSchool} />)}
    </div>
  );
}
