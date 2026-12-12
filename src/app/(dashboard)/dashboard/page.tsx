// Super Admin dashboard: what needs attention, one row per school, recent platform actions.
// Data: GET /god-mode/dashboard (backend services/god_mode_service.py get_dashboard).

"use client";

import { useQuery } from "@tanstack/react-query";
import { Building2, Users, GraduationCap, Smartphone, Plus, RefreshCw, AlertTriangle, IndianRupee } from "lucide-react";
import Link from "next/link";
import { godModeApi } from "@/lib/api";
import { StatCard } from "@/components/shared/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatIndianNumber, getPlanColor, getStatusColor } from "@/lib/utils";
import type { PlanType, TenantStatus } from "@/types";

interface SchoolRow {
  id: string; school_name: string; slug: string; plan: PlanType; status: TenantStatus;
  ends_at: string | null; days_left: number | null; students: number; staff: number; classes: number;
  attendance_today: number; fees_this_month: number; last_activity: string | null; idle_days: number | null;
  modules_off: number; app_users: number;
}
interface Attention { level: "high" | "medium" | "low"; school_id: string | null; text: string }
interface Action { at: string | null; action: string; description: string; school: string | null; by: string }
interface DashboardResponse {
  total_tenants: number; active_tenants: number; trial_tenants: number; suspended_tenants: number;
  total_students: number; total_staff: number; total_users: number;
  schools: SchoolRow[]; attention: Attention[]; recent_actions: Action[];
  fees_this_month: number; attendance_today_schools: number; app_users: number;
}

const LEVEL_STYLE: Record<Attention["level"], string> = {
  high: "bg-red-50 text-red-800 border-red-200",
  medium: "bg-amber-50 text-amber-800 border-amber-200",
  low: "bg-slate-50 text-slate-700 border-slate-200",
};

function daysLeftText(s: SchoolRow) {
  if (s.days_left === null) return "No end date";
  if (s.days_left < 0) return `Ended ${-s.days_left} days ago`;
  return `${s.days_left} days left`;
}

function lastActivityText(s: SchoolRow) {
  if (s.idle_days === null) return "Never";
  if (s.idle_days === 0) return "Today";
  return `${s.idle_days} days ago`;
}

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

export default function DashboardPage() {
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["god-mode-dashboard"],
    queryFn: () => godModeApi.dashboard().then((r) => r.data as DashboardResponse),
  });
  const schools = data?.schools ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Platform Dashboard</h1>
          <p className="text-slate-500 text-sm mt-1">What needs your attention and how each school is doing</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => refetch()} disabled={isFetching}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300">
            <RefreshCw className={`w-4 h-4 mr-2 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Link href="/schools/new">
            <Button className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm">
              <Plus className="w-4 h-4 mr-2" />
              Add School
            </Button>
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="bg-white border border-slate-200 rounded-xl h-32 animate-pulse" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Schools" value={formatIndianNumber(data?.total_tenants ?? 0)} icon={Building2}
            subtitle={`${data?.active_tenants ?? 0} active · ${data?.trial_tenants ?? 0} trial · ${data?.suspended_tenants ?? 0} suspended`} />
          <StatCard title="Students" value={formatIndianNumber(data?.total_students ?? 0)} icon={GraduationCap}
            subtitle={`${formatIndianNumber(data?.total_staff ?? 0)} staff`} />
          <StatCard title="Using the app" value={formatIndianNumber(data?.app_users ?? 0)} icon={Smartphone}
            subtitle={`of ${formatIndianNumber(data?.total_users ?? 0)} logins (push turned on)`} />
          <StatCard title="Fees collected by schools" value={`₹${formatIndianNumber(data?.fees_this_month ?? 0)}`}
            icon={IndianRupee} subtitle={`This month · attendance marked today in ${data?.attendance_today_schools ?? 0} schools`} />
        </div>
      )}

      {/* Needs attention */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="font-semibold text-slate-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" /> Needs attention
        </h2>
        {!isLoading && (data?.attention ?? []).length === 0 && (
          <p className="text-sm text-slate-500 mt-3">Nothing needs attention right now.</p>
        )}
        <ul className="mt-3 space-y-2">
          {(data?.attention ?? []).map((a, i) => (
            <li key={i} className={`text-sm border rounded-lg px-3 py-2 flex items-center justify-between gap-3 ${LEVEL_STYLE[a.level]}`}>
              <span>{a.text}</span>
              {a.school_id && <Link href={`/schools/${a.school_id}`} className="text-xs font-medium underline shrink-0">Open</Link>}
            </li>
          ))}
        </ul>
      </div>

      {/* Schools */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-600" />
          <h2 className="font-semibold text-slate-900">Schools</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                {["School", "Plan / status", "Plan ends", "Students", "Staff", "Attendance today", "Fees this month", "Last activity", "App users", "Modules off"].map((h) => (
                  <th key={h} className="text-left font-medium px-4 py-2 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schools.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/schools/${s.id}`} className="font-medium text-indigo-700 hover:underline">{s.school_name}</Link>
                    <div className="text-xs text-slate-500">{s.slug}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Badge className={getPlanColor(s.plan)}>{s.plan}</Badge>{" "}
                    <Badge className={getStatusColor(s.status)}>{s.status}</Badge>
                  </td>
                  <td className={`px-4 py-3 whitespace-nowrap ${s.days_left !== null && s.days_left < 0 ? "text-red-700 font-medium" : s.days_left !== null && s.days_left <= 30 ? "text-amber-700" : "text-slate-700"}`}>
                    {daysLeftText(s)}
                    {s.ends_at && <div className="text-xs text-slate-500">{s.ends_at}</div>}
                  </td>
                  <td className="px-4 py-3">{formatIndianNumber(s.students)}</td>
                  <td className="px-4 py-3">{formatIndianNumber(s.staff)}</td>
                  <td className="px-4 py-3">{s.attendance_today > 0 ? `${s.attendance_today} sections` : "Not marked"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">₹{formatIndianNumber(s.fees_this_month)}</td>
                  <td className={`px-4 py-3 whitespace-nowrap ${s.idle_days === null || s.idle_days >= 7 ? "text-amber-700" : "text-slate-700"}`}>{lastActivityText(s)}</td>
                  <td className="px-4 py-3">{s.app_users}</td>
                  <td className="px-4 py-3">{s.modules_off === 0 ? "All on" : `${s.modules_off} off`}</td>
                </tr>
              ))}
              {!isLoading && schools.length === 0 && (
                <tr><td colSpan={10} className="px-4 py-6 text-center text-slate-500">No schools yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent platform actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="font-semibold text-slate-900">Recent platform actions</h2>
        {!isLoading && (data?.recent_actions ?? []).length === 0 && (
          <p className="text-sm text-slate-500 mt-3">No actions recorded yet.</p>
        )}
        <ul className="mt-3 divide-y divide-slate-100">
          {(data?.recent_actions ?? []).map((a, i) => (
            <li key={i} className="py-2 text-sm flex items-start justify-between gap-4">
              <div>
                <span className="font-medium text-slate-800">{a.action.replaceAll("_", " ").toLowerCase()}</span>
                {a.school && <span className="text-slate-600"> · {a.school}</span>}
                {a.description && <div className="text-xs text-slate-500">{a.description}</div>}
              </div>
              <div className="text-xs text-slate-500 text-right shrink-0">
                {when(a.at)}
                {a.by && <div>{a.by}</div>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
