// Super Admin dashboard: key figures, what needs action, system + app updates, schools, recent changes.
// No route of its own: it reads the APIs of the pages it links to, and only those this login may open
// (backend app/utils/sa_members.py). Billing decides plan and paid-till, same as Finance.

"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Activity, AlertTriangle, Building2, CalendarClock, CheckCircle2, GraduationCap, IndianRupee, Plus, RefreshCw, School, Smartphone,
} from "lucide-react";
import api, { appsApi, godModeApi, platformApi } from "@/lib/api";
import { canOpen, useSaSections } from "@/lib/saAccess";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatIndianNumber, getStatusColor, timeAgo } from "@/lib/utils";
import type { TenantStatus } from "@/types";
import { Figures } from "@/components/shared/Figures";

interface SchoolRow {
  id: string; school_name: string; status: TenantStatus; students: number; staff: number; classes: number;
  attendance_today: number; idle_days: number | null;
}
interface Dashboard {
  total_tenants: number; active_tenants: number; suspended_tenants: number; total_students: number; total_staff: number;
  schools: SchoolRow[]; attention: { school_id: string | null; deleted_id?: string | null; text: string }[];
}
interface Billing { tenant_id: string; plan_id: string | null; ends_at: string | null; days_left: number | null; unpaid: boolean }
interface AppRow { tenant_id: string; school_name: string; last_job: { kind: string; status: string; at: string } | null }
interface ServiceCard { key: string; name: string; status: "ok" | "warn" | "down" | "off" }
interface LogRow { id: string; description: string; action: string; school_name: string; user_name: string; created_at: string }

const SHOW = 8; // rows before "Show all"
const card = "bg-white border border-slate-200 rounded-xl";
const pill = "inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";
const PILL = {
  red: "bg-red-50 text-red-700", amber: "bg-amber-50 text-amber-800",
  green: "bg-emerald-50 text-emerald-700", grey: "bg-slate-100 text-slate-600",
};
const plural = (n: number, w: string) => `${formatIndianNumber(n)} ${w}${n === 1 ? "" : "s"}`;
const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const activeText = (d: number | null) => (d === null ? "Never" : d === 0 ? "Today" : `${plural(d, "day")} ago`);

/* ── small pieces ─────────────────────────────────────────── */

function Tile({ title, value, sub, icon: Icon, href }: {
  title: string; value: string; sub: string; icon: typeof Building2; href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-500">{title}</p>
        <Icon className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
      </div>
      <p className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-2"><Figures value={value} /></p>
      <p className="text-xs text-slate-500 mt-1">{sub}</p>
    </>
  );
  const cls = `${card} shadow-sm p-4 sm:p-5 block`;
  return href ? <Link href={href} className={`${cls} hover:border-indigo-300 transition-colors`}>{body}</Link> : <div className={cls}>{body}</div>;
}

function Section({ title, icon: Icon, link, children }: {
  title: string; icon: typeof Building2; link?: { href: string; text: string }; children: React.ReactNode;
}) {
  return (
    <section className={`${card} overflow-hidden`}>
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900 flex items-center gap-2">
          <Icon className="w-4 h-4 text-indigo-600" aria-hidden="true" /> {title}
        </h2>
        {link && <Link href={link.href} className="text-sm text-indigo-700 hover:underline shrink-0">{link.text}</Link>}
      </div>
      {children}
    </section>
  );
}

const Skeleton = ({ rows = 3 }: { rows?: number }) => (
  <div className="p-5 space-y-3" aria-hidden="true">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="h-5 rounded bg-slate-100 animate-pulse" />)}
  </div>
);

const Failed = ({ retry }: { retry: () => void }) => (
  <p className="px-5 py-4 text-sm text-red-700" role="alert">
    Could not load this. <button type="button" onClick={retry} className="underline font-medium">Try again</button>
  </p>
);

const ShowAll = ({ total, all, toggle }: { total: number; all: boolean; toggle: () => void }) =>
  total > SHOW ? (
    <button type="button" onClick={toggle} className="w-full border-t border-slate-100 px-5 py-2.5 text-sm text-indigo-700 hover:bg-slate-50">
      {all ? "Show fewer" : `Show all ${total}`}
    </button>
  ) : null;

/* ── what needs action: one row per school ────────────────── */

type Tone = "red" | "amber" | "grey";
interface Problem { tone: Tone; text: string }
const RANK: Record<Tone, number> = { red: 0, amber: 1, grey: 2 };

function problemsOf(s: SchoolRow, b?: Billing, app?: AppRow): Problem[] {
  const out: Problem[] = [];
  if (s.status === "SUSPENDED") out.push({ tone: "red", text: "Suspended" });
  if (b && b.days_left !== null && b.days_left < 0) out.push({ tone: "red", text: `Plan ended ${plural(-b.days_left, "day")} ago` });
  else if (b?.unpaid) out.push({ tone: "amber", text: "On a plan, not paid yet" });
  else if (b && b.days_left !== null && b.days_left <= 30)
    out.push({ tone: "amber", text: b.days_left === 0 ? "Plan ends today" : `Plan ends in ${plural(b.days_left, "day")}` });
  if (app?.last_job?.status === "errored") out.push({ tone: "amber", text: app.last_job.kind === "update" ? "App update failed" : "App build failed" });
  if (s.classes === 0 || s.students === 0) out.push({ tone: "grey", text: `Setup not finished (no ${s.classes === 0 ? "classes" : "students"})` });
  else if (s.idle_days === null) out.push({ tone: "amber", text: "No activity yet" });
  if (s.idle_days !== null && s.idle_days >= 7) out.push({ tone: "amber", text: `No activity for ${s.idle_days} days` });
  return out.sort((x, y) => RANK[x.tone] - RANK[y.tone]);
}

/* ── page ─────────────────────────────────────────────────── */

export default function DashboardPage() {
  const { data: sections } = useSaSections();
  const known = sections !== undefined;
  const may = (s: string) => known && canOpen(sections, s);
  const mayEdit = (s: string) => known && (sections === null || sections[s] === "edit");
  const owner = sections === null;
  const [allActions, setAllActions] = useState(false);
  const [allSchools, setAllSchools] = useState(false);

  const main = useQuery({
    queryKey: ["god-mode-dashboard"],
    queryFn: () => godModeApi.dashboard().then((r) => r.data as Dashboard),
  });
  const billing = useQuery({
    queryKey: ["platform-billing", "list"],
    queryFn: () => platformApi.billing().then((r) => r.data.schools as Billing[]),
  });
  const money = useQuery({
    queryKey: ["platform-overview", "dashboard"], enabled: may("finance"),
    queryFn: () => platformApi.overview().then((r) => r.data as { received: number; mrr: number }),
  });
  const apps = useQuery({
    queryKey: ["apps", "dashboard"], enabled: may("apps"),
    queryFn: () => appsApi.list().then((r) => r.data.apps as AppRow[]),
  });
  const status = useQuery({
    queryKey: ["gm-status", "dashboard"], enabled: owner,
    queryFn: () => godModeApi.status().then((r) => r.data.cards as ServiceCard[]),
  });
  const live = useQuery({
    queryKey: ["gm-live", "dashboard"], enabled: owner,
    queryFn: () => godModeApi.live().then((r) => r.data as { last_60_min: { c5xx: number } }),
  });
  const crashes = useQuery({
    queryKey: ["gm-crashes", "dashboard"], enabled: owner,
    queryFn: () => godModeApi.appCrashes().then((r) => (r.data.crashes as { times: number }[]).reduce((n, c) => n + c.times, 0)),
  });
  const logs = useQuery({
    queryKey: ["god-mode-audit", "dashboard"], enabled: owner,
    // changes only: sign-ins and members' page views would push them out (the API has no such filter)
    queryFn: () => godModeApi.auditLogs(1, 200, { scope: "platform" })
      .then((r) => (r.data.logs as LogRow[]).filter((l) => !/^(LOGIN|LOGOUT|OWNER_CODE|VIEWED)/.test(l.action)).slice(0, 6)),
  });
  const shown = [main, billing, ...(may("finance") ? [money] : []), ...(may("apps") ? [apps] : []), ...(owner ? [status, live, crashes, logs] : [])];
  const refreshing = shown.some((q) => q.isFetching);

  const d = main.data;
  const billOf = (id: string) => billing.data?.find((b) => b.tenant_id === id);
  const schools = d?.schools ?? [];
  const actions = schools
    .map((s) => ({ s, problems: problemsOf(s, billOf(s.id), apps.data?.find((a) => a.tenant_id === s.id)) }))
    .filter((a) => a.problems.length > 0)
    .sort((a, b) => RANK[a.problems[0].tone] - RANK[b.problems[0].tone]);
  const deleted = (d?.attention ?? []).filter((a) => !a.school_id); // deleted schools waiting for their data to go

  const restore = useMutation({
    mutationFn: (id: string) => api.post(`/tenants/${id}/restore`),
    onSuccess: (r) => { toast.success(r.data.message); shown.forEach((q) => q.refetch()); },
    onError: (e: { response?: { data?: { error?: { message?: string } } } }) => toast.error(e.response?.data?.error?.message || "Could not restore the school"),
  });

  const onPlan = (billing.data ?? []).filter((b) => b.plan_id);
  const unpaid = onPlan.filter((b) => b.unpaid).length;
  const ended = onPlan.filter((b) => b.days_left !== null && b.days_left < 0).length;
  const soon = onPlan.filter((b) => b.days_left !== null && b.days_left >= 0 && b.days_left <= 30).length;

  const services = (status.data ?? []).filter((c) => c.status !== "off"); // off = key not set, not a fault
  const faults = services.filter((c) => c.status !== "ok");
  const jobs = (apps.data ?? []).filter((a) => a.last_job)
    .sort((a, b) => b.last_job!.at.localeCompare(a.last_job!.at)).slice(0, 4);

  const button = (s: SchoolRow) => {
    const b = billOf(s.id);
    const due = !!b && (b.unpaid || (b.days_left !== null && b.days_left <= 30));
    if (due && mayEdit("finance")) return { href: `/finance?pay=${s.id}`, text: "Record payment" };
    if (may("schools")) return { href: `/schools/${s.id}`, text: "Open" };
    return null;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-slate-500 text-sm mt-1">What needs your action and how every school is doing</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => shown.forEach((q) => q.refetch())} disabled={refreshing}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300">
            <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" /> Refresh
          </Button>
          {mayEdit("schools") && (
            <Link href="/schools/new">
              <Button className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm">
                <Plus className="w-4 h-4 mr-2" aria-hidden="true" /> Add School
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Key figures. A failed load shows "—", never a made-up 0. */}
      <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${may("finance") ? "xl:grid-cols-4" : "lg:grid-cols-3"}`}>
        <Tile title="Schools" icon={Building2} href={may("schools") ? "/schools" : undefined}
          value={d ? formatIndianNumber(d.total_tenants) : main.isError ? "—" : "…"}
          sub={d ? `${d.active_tenants} active${d.suspended_tenants ? `, ${d.suspended_tenants} suspended` : ""}` : main.isError ? "Could not load" : "Loading"} />
        <Tile title="Students" icon={GraduationCap}
          value={d ? formatIndianNumber(d.total_students) : main.isError ? "—" : "…"}
          sub={d ? `${formatIndianNumber(d.total_staff)} staff` : main.isError ? "Could not load" : "Loading"} />
        {may("finance") && (
          <Tile title="Received this month" icon={IndianRupee} href="/finance"
            value={money.data ? formatCurrency(money.data.received) : money.isError ? "—" : "…"}
            sub={money.data ? `${formatCurrency(money.data.mrr)} expected per month` : money.isError ? "Could not load" : "Loading"} />
        )}
        <Tile title="Dues and renewals" icon={CalendarClock} href={may("finance") ? "/finance" : undefined}
          value={billing.data ? String(unpaid + ended + soon) : billing.isError ? "—" : "…"}
          sub={billing.data
            ? [unpaid && `${unpaid} not paid`, ended && `${ended} ended`, soon && `${soon} in 30 days`].filter(Boolean).join(", ") || "Nothing due in 30 days"
            : billing.isError ? "Could not load" : "Loading"} />
      </div>

      <div className={`grid gap-6 ${owner || may("apps") ? "xl:grid-cols-3" : ""}`}>
        <div className="xl:col-span-2 min-w-0">
          <Section title={billing.data && actions.length ? `Action needed (${actions.length})` : "Action needed"} icon={AlertTriangle}>
            {main.isPending || billing.isPending ? <Skeleton rows={4} /> : main.isError ? <Failed retry={main.refetch} /> : (
              <>
                {billing.isError && <Failed retry={billing.refetch} />}
                {apps.isError && <p className="px-5 py-3 text-sm text-red-700" role="alert">App update results could not be loaded.</p>}
                {actions.length === 0 && deleted.length === 0 && !billing.isError && (
                  <p className="px-5 py-6 text-sm text-slate-600 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" /> Nothing needs action right now.
                  </p>
                )}
                <ul className="divide-y divide-slate-100">
                  {(allActions ? actions : actions.slice(0, SHOW)).map(({ s, problems }) => {
                    const go = button(s);
                    return (
                      <li key={s.id} className="px-5 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900">{s.school_name}</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {problems.map((p) => <span key={p.text} className={`${pill} ${PILL[p.tone]}`}>{p.text}</span>)}
                          </div>
                        </div>
                        {go && (
                          <Link href={go.href} aria-label={`${go.text}: ${s.school_name}`}
                            className="shrink-0 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                            {go.text}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                  {deleted.map((a) => (
                    <li key={a.deleted_id || a.text} className="px-5 py-3 flex items-center justify-between gap-3 text-sm text-slate-600">
                      {a.text}
                      {a.deleted_id && mayEdit("schools") && (
                        <Button variant="outline" size="sm" className="shrink-0" disabled={restore.isPending}
                          onClick={() => { if (confirm("Restore this school? All its logins and its app work again.")) restore.mutate(a.deleted_id!); }}>Restore</Button>
                      )}
                    </li>
                  ))}
                </ul>
                <ShowAll total={actions.length} all={allActions} toggle={() => setAllActions(!allActions)} />
              </>
            )}
          </Section>
        </div>

        {(owner || may("apps")) && (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-1 content-start min-w-0">
            {owner && (
              <Section title="System" icon={Activity} link={{ href: "/god-mode", text: "God Mode" }}>
                {status.isPending ? <Skeleton /> : status.isError ? <Failed retry={status.refetch} /> : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {faults.map((c) => (
                      <li key={c.key} className="px-5 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-700">{c.name}</span>
                        <span className={`${pill} ${c.status === "down" ? PILL.red : PILL.amber}`}>{c.status === "down" ? "Not working" : "Check"}</span>
                      </li>
                    ))}
                    <li className="px-5 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-700">Services working</span>
                      <span className={`${pill} ${faults.length ? PILL.grey : PILL.green}`}>{services.length - faults.length} of {services.length}</span>
                    </li>
                    {([["Server errors, last hour", live, live.data?.last_60_min.c5xx], ["App crashes, 30 days", crashes, crashes.data]] as const).map(([label, q, n]) => (
                      <li key={label} className="px-5 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-700">{label}</span>
                        <span className={`${pill} ${n ? PILL.amber : PILL.grey}`}>{q.isError ? "Could not load" : n === undefined ? "…" : formatIndianNumber(n)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            )}
            {may("apps") && (
              <Section title="App updates" icon={Smartphone} link={{ href: "/apps", text: "Apps" }}>
                {apps.isPending ? <Skeleton /> : apps.isError ? <Failed retry={apps.refetch} /> : jobs.length === 0 ? (
                  <p className="px-5 py-5 text-sm text-slate-500">No app build or update yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {jobs.map((a) => {
                      const j = a.last_job!;
                      const [tone, word] = j.status === "finished" ? [PILL.green, "Success"] : j.status === "errored" ? [PILL.red, "Failed"] : [PILL.amber, "Processing"];
                      return (
                        <li key={a.tenant_id} className="px-5 py-2.5 flex items-center justify-between gap-3">
                          <Link href={`/apps?school=${a.tenant_id}`} className="min-w-0 hover:underline">
                            <span className="block truncate text-slate-700">{a.school_name}</span>
                            <span className="block text-xs text-slate-500">{j.kind === "update" ? "Update" : "Build"}, {timeAgo(j.at)}</span>
                          </Link>
                          <span className={`${pill} ${tone}`}>{word}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Section>
            )}
          </div>
        )}
      </div>

      <Section title="Schools" icon={School} link={may("schools") ? { href: "/schools", text: "All schools" } : undefined}>
        {main.isPending ? <Skeleton rows={5} /> : main.isError ? <Failed retry={main.refetch} /> : schools.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">No schools yet.</p>
        ) : (
          <>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                <tr>
                  <th scope="col" className="text-left font-medium px-5 py-2">School</th>
                  <th scope="col" className="text-left font-medium px-3 py-2">Paid till</th>
                  <th scope="col" className="text-right font-medium px-3 py-2 hidden sm:table-cell">Students</th>
                  <th scope="col" className="text-left font-medium px-3 py-2 hidden sm:table-cell">Attendance today</th>
                  <th scope="col" className="text-left font-medium px-3 py-2 hidden sm:table-cell">Last active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(allSchools ? schools : schools.slice(0, SHOW)).map((s) => {
                  const b = billOf(s.id);
                  const marked = s.attendance_today > 0 ? "Marked" : "Not marked";
                  const late = b && b.days_left !== null && b.days_left < 0;
                  const near = b && (b.unpaid || (b.days_left !== null && b.days_left <= 30));
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        {may("schools")
                          ? <Link href={`/schools/${s.id}`} className="font-medium text-indigo-700 hover:underline">{s.school_name}</Link>
                          : <span className="font-medium text-slate-900">{s.school_name}</span>}
                        {s.status !== "ACTIVE" && <span className={`${pill} ml-2 ${getStatusColor(s.status)}`}>{s.status}</span>}
                        <p className="sm:hidden text-xs text-slate-500 mt-0.5">
                          {plural(s.students, "student")}, attendance {marked.toLowerCase()}, active {activeText(s.idle_days).toLowerCase()}
                        </p>
                      </td>
                      <td className={`px-3 py-3 sm:whitespace-nowrap ${late ? "text-red-700 font-medium" : near ? "text-amber-700" : "text-slate-700"}`}>
                        {!billing.data ? (billing.isError ? "—" : "…") : !b?.plan_id && !b?.ends_at ? "No plan" : b.ends_at ? day(b.ends_at) : "Not paid yet"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums hidden sm:table-cell">{formatIndianNumber(s.students)}</td>
                      <td className={`px-3 py-3 hidden sm:table-cell ${s.attendance_today > 0 ? "text-emerald-700" : "text-slate-500"}`}>{marked}</td>
                      <td className={`px-3 py-3 whitespace-nowrap hidden sm:table-cell ${s.idle_days === null || s.idle_days >= 7 ? "text-amber-700" : "text-slate-700"}`}>{activeText(s.idle_days)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <ShowAll total={schools.length} all={allSchools} toggle={() => setAllSchools(!allSchools)} />
          </>
        )}
      </Section>

      {owner && (
        <Section title="Recent changes" icon={Activity} link={{ href: "/activity", text: "Activity Log" }}>
          {logs.isPending ? <Skeleton /> : logs.isError ? <Failed retry={logs.refetch} /> : logs.data.length === 0 ? (
            <p className="px-5 py-5 text-sm text-slate-500">No change in the last 200 log entries.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {logs.data.map((l) => (
                <li key={l.id} className="px-5 py-2.5 flex items-start justify-between gap-4">
                  <span className="min-w-0 text-slate-700 break-words">
                    {l.description || l.action}
                    <span className="block text-xs text-slate-500">{[l.user_name, l.school_name].filter(Boolean).join(", ")}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">{timeAgo(l.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </div>
  );
}
