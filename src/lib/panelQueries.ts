// What the two dashboards load, in one place: the sign-in pages start the same requests at once,
// so the numbers are there when the dashboard opens (instead of being asked for only then).
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import api, { appsApi, godModeApi, healthApi, platformApi } from "@/lib/api";
import { canOpen, type Sections } from "@/lib/saAccess";
import { modulesQuery } from "@/lib/modules";
import type { TenantStatus } from "@/types";

/** The server sleeps when nobody uses it: opening a sign-in page wakes it while the person types. */
export const wakeServer = () => { healthApi.check().catch(() => {}); };

/* ── Super Admin ──────────────────────────────────────────── */

export interface SchoolRow {
  id: string; school_name: string; status: TenantStatus; students: number; staff: number; classes: number;
  attendance_today: number; idle_days: number | null;
}
interface Dashboard {
  total_tenants: number; active_tenants: number; suspended_tenants: number; total_students: number; total_staff: number;
  schools: SchoolRow[]; attention: { school_id: string | null; deleted_id?: string | null; text: string }[];
}
export interface Billing { tenant_id: string; plan_id: string | null; ends_at: string | null; days_left: number | null; unpaid: boolean }
export interface AppRow { tenant_id: string; school_name: string; last_job: { kind: string; status: string; at: string } | null }
interface ServiceCard { key: string; name: string; status: "ok" | "warn" | "down" | "off" }
interface LogRow { id: string; description: string; action: string; school_name: string; user_name: string; created_at: string }

export const saQueries = {
  main: queryOptions({
    queryKey: ["god-mode-dashboard"],
    queryFn: () => godModeApi.dashboard().then((r) => r.data as Dashboard),
  }),
  billing: queryOptions({
    queryKey: ["platform-billing", "list"],
    queryFn: () => platformApi.billing().then((r) => r.data.schools as Billing[]),
  }),
  money: queryOptions({
    queryKey: ["platform-overview", "dashboard"],
    queryFn: () => platformApi.overview().then((r) => r.data as { received: number; mrr: number }),
  }),
  apps: queryOptions({
    queryKey: ["apps", "dashboard"],
    queryFn: () => appsApi.list().then((r) => r.data.apps as AppRow[]),
  }),
  status: queryOptions({
    queryKey: ["gm-status", "dashboard"],
    queryFn: () => godModeApi.status().then((r) => r.data.cards as ServiceCard[]),
  }),
  live: queryOptions({
    queryKey: ["gm-live", "dashboard"],
    queryFn: () => godModeApi.live().then((r) => r.data as { last_60_min: { c5xx: number } }),
  }),
  crashes: queryOptions({
    queryKey: ["gm-crashes", "dashboard"],
    queryFn: () => godModeApi.appCrashes().then((r) => (r.data.crashes as { times: number }[]).reduce((n, c) => n + c.times, 0)),
  }),
  logs: queryOptions({
    queryKey: ["god-mode-audit", "dashboard"],
    // changes only: sign-ins and members' page views would push them out (the API has no such filter)
    queryFn: () => godModeApi.auditLogs(1, 200, { scope: "platform" })
      .then((r) => (r.data.logs as LogRow[]).filter((l) => !/^(LOGIN|LOGOUT|OWNER_CODE|VIEWED)/.test(l.action)).slice(0, 6)),
  }),
};

/** Right after sign-in (tokens saved). `clear`: nothing of an earlier login in this tab may show. */
export function startSaPanel(qc: QueryClient, userId: string, sections: Sections | undefined) {
  qc.clear();
  if (sections === undefined) return; // an older server does not send them: the panel asks, as before
  qc.setQueryData(["sa-me", userId], sections);
  if (!canOpen(sections, "dashboard")) return;
  const q = saQueries;
  qc.prefetchQuery(q.main);
  qc.prefetchQuery(q.billing);
  if (canOpen(sections, "finance")) qc.prefetchQuery(q.money);
  if (canOpen(sections, "apps")) qc.prefetchQuery(q.apps);
  if (sections === null) { qc.prefetchQuery(q.status); qc.prefetchQuery(q.live); qc.prefetchQuery(q.crashes); qc.prefetchQuery(q.logs); }
}

/* ── School panel ─────────────────────────────────────────── */

// Shape of GET /dashboard (backend routers/dashboard.py); money is null for office staff
export interface Dash {
  today: string;
  school: { students: number; new_this_month: number; left_this_month: number; staff: number; classes: number; sections_with_students: number };
  fees: { today: number; this_month: number; this_year: number; receipts_today: number; outstanding: number; overdue: number; overdue_students: number; due_this_month: number };
  sales: { today: number; this_month: number; bills_today: number; bills_month: number; to_fees_month: number };
  stock: { items: number; out: number; low: number; value: number; short: { name: string; stock: number }[] };
  attendance: { sections_marked: number; students_marked: number; present: number; absent: number; staff_present: number; staff_absent: number; staff_on_leave: number };
  alerts: { leaves_pending: number; complaints_open: number; complaints_in_progress: number; password_requests?: number; new_enquiries?: number; salary_requests?: number };
  exams: { date: string; exam: string; class_name: string; subject: string }[];
  holidays: { name: string; from: string; to: string }[];
  trend: { date: string; fees: number; sales: number }[];
  setup: { attendance_started: boolean; fees_configured: boolean };
  money: { out_today: number; out_month: number; salary_month: number; advance_month: number; expenses_month: number; in_month: number; left_month: number } | null;
}

export const schoolDashboardQuery = (slug: string) => queryOptions({
  queryKey: ["school-dashboard", slug],
  queryFn: () => api.get("/dashboard").then((r) => r.data.data as Dash),
  staleTime: 5_000, // coming back after taking a fee: the old numbers for a moment, then the new ones
});

export function startSchoolPanel(qc: QueryClient, slug: string, tenantId: string | undefined) {
  qc.clear();
  qc.prefetchQuery(modulesQuery(tenantId));
  qc.prefetchQuery(schoolDashboardQuery(slug));
}
