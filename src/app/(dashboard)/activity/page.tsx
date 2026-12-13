// Activity Log: every recorded action on the platform, with filters (GET /god-mode/audit-logs).

"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, RefreshCw } from "lucide-react";
import { godModeApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Log {
  id: string; action: string; created_at: string | null; description: string; user_role: string;
  ip_address: string; success: boolean; user_email: string; school_name: string; resource_type: string | null;
}
interface LogPage { total: number; page: number; total_pages: number; logs: Log[] }

const PER_PAGE = 50;
const ACTION_GROUPS = [
  { label: "All actions", value: "" },
  { label: "Schools (created, updated, deleted)", value: "TENANT" },
  { label: "Logins", value: "LOGIN" },
  { label: "Students", value: "STUDENT" },
  { label: "Fees and payments", value: "FEE" },
  { label: "Staff", value: "STAFF" },
];

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
const nice = (action: string) => action.replaceAll("_", " ").toLowerCase();

export default function ActivityLogPage() {
  const [page, setPage] = useState(1);
  const [scope, setScope] = useState("platform");
  const [action, setAction] = useState("");
  const [school, setSchool] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState(""); // search, sent once typing pauses
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const { data: schools } = useQuery({
    queryKey: ["god-mode-dashboard"],
    queryFn: () => godModeApi.dashboard().then((r) => r.data),
    select: (d: { schools?: { id: string; school_name: string }[] }) => d.schools ?? [],
  });

  const filters: Record<string, string> = { scope };
  if (action) filters.action = action;
  if (school) filters.tenant_id = school;
  if (query) filters.search = query;
  if (from) filters.date_from = from;
  if (to) filters.date_to = to;

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["audit-logs", page, filters],
    queryFn: () => godModeApi.auditLogs(page, PER_PAGE, filters).then((r) => r.data as LogPage),
  });
  const logs = data?.logs ?? [];
  const reset = (fn: (v: string) => void) => (v: string) => { fn(v); setPage(1); };

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [search]);

  const select = "h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
            <History className="w-6 h-6 text-indigo-600" /> Activity Log
          </h1>
          <p className="text-slate-500 text-sm mt-1">Who did what, when, and in which school</p>
        </div>
        <Button variant="secondary" onClick={() => refetch()} disabled={isFetching}
          className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300">
          <RefreshCw className={`w-4 h-4 mr-2 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end gap-3">
        <label className="text-xs text-slate-500 space-y-1">
          <span className="block">Show</span>
          <select className={select} value={scope} onChange={(e) => reset(setScope)(e.target.value)}>
            <option value="platform">Super Admin actions</option>
            <option value="all">Everything (schools too)</option>
          </select>
        </label>
        <label className="text-xs text-slate-500 space-y-1">
          <span className="block">Action</span>
          <select className={select} value={action} onChange={(e) => reset(setAction)(e.target.value)}>
            {ACTION_GROUPS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500 space-y-1">
          <span className="block">School</span>
          <select className={select} value={school} onChange={(e) => reset(setSchool)(e.target.value)}>
            <option value="">All schools</option>
            {(schools ?? []).map((s) => <option key={s.id} value={s.id}>{s.school_name}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500 space-y-1">
          <span className="block">From</span>
          <Input type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} className="h-9" />
        </label>
        <label className="text-xs text-slate-500 space-y-1">
          <span className="block">To</span>
          <Input type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} className="h-9" />
        </label>
        <label className="text-xs text-slate-500 space-y-1 flex-1 min-w-[180px]">
          <span className="block">Search</span>
          <Input placeholder="Email, school or text" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9" />
        </label>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                {["When", "Action", "School", "Done by", "Details", "IP"].map((h) => (
                  <th key={h} className="text-left font-medium px-4 py-2 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50 align-top">
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">{when(l.created_at)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`font-medium ${l.success ? "text-slate-800" : "text-red-700"}`}>{nice(l.action)}</span>
                    {!l.success && <span className="ml-2 text-xs text-red-700">failed</span>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-700">{l.school_name || "Platform"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="text-slate-700">{l.user_email || "System"}</div>
                    {l.user_role && <div className="text-xs text-slate-500">{nice(l.user_role)}</div>}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{l.description}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">{l.ip_address}</td>
                </tr>
              ))}
              {isLoading && (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">Loading…</td></tr>
              )}
              {!isLoading && logs.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No actions match these filters.</td></tr>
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
