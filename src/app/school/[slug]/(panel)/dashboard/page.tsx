"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle, ArrowRight, BarChart3, Bell, BookOpen, Boxes, Calendar, CalendarDays, ClipboardList, FileText, GraduationCap,
  IndianRupee, KeyRound, Loader2, MessageSquareWarning, Printer, Receipt, RefreshCw, ShoppingBag, UserCog, UserPlus, Users, Wallet, Clock, CheckCircle2,
} from "lucide-react";
import api from "@/lib/api";
import { pageOn, useModules } from "@/lib/modules";
import { Figures } from "@/components/shared/Figures";

// Shape of GET /dashboard (backend routers/dashboard.py); money is null for office staff
interface Dash {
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

const rupees = (n: number) => (n < 0 ? "-₹" : "₹") + Math.abs(Math.round(n || 0)).toLocaleString("en-IN");
const day = (d: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", opts);
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";

export default function SchoolDashboardPage() {
  const { slug } = useParams() as { slug: string };
  const base = `/school/${slug}`;
  const [d, setD] = useState<Dash | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [yearEnd, setYearEnd] = useState<{ name: string; days: number } | null>(null);
  // Cards and links of modules switched off for this school are hidden
  const { data: mods } = useModules();
  const on = (page: string) => pageOn(mods, page);

  const fetchDash = () =>
    api.get("/dashboard").then((r) => { setD(r.data.data); setFailed(false); }).catch(() => setFailed(true)).finally(() => setBusy(false));
  const load = () => { setBusy(true); fetchDash(); };
  useEffect(() => {
    fetchDash();
    // Year-end reminder for admins (others get 403 → no banner)
    api.get("/session-change").then((r) => {
      const y = r.data.data?.current_year;
      if (y?.end_date) setYearEnd({ name: y.name, days: Math.ceil((new Date(y.end_date).getTime() - Date.now()) / 86400000) });
    }).catch(() => {});
  }, []);

  const attention = d ? [
    d.fees.overdue_students > 0 && { href: `${base}/fees`, text: `${d.fees.overdue_students} student${d.fees.overdue_students > 1 ? "s" : ""} with overdue fees (${rupees(d.fees.overdue)})`, icon: IndianRupee },
    d.stock.out > 0 && { href: `${base}/inventory`, text: `${d.stock.out} item${d.stock.out > 1 ? "s" : ""} out of stock`, icon: Boxes },
    d.stock.low > 0 && { href: `${base}/inventory`, text: `${d.stock.low} item${d.stock.low > 1 ? "s" : ""} running low`, icon: Boxes },
    d.alerts.leaves_pending > 0 && { href: `${base}/leaves`, text: `${d.alerts.leaves_pending} staff leave request${d.alerts.leaves_pending > 1 ? "s" : ""} to approve`, icon: CalendarDays },
    d.alerts.complaints_open > 0 && { href: `${base}/complaints`, text: `${d.alerts.complaints_open} open complaint${d.alerts.complaints_open > 1 ? "s" : ""}`, icon: MessageSquareWarning },
    (d.alerts.password_requests ?? 0) > 0 && { href: `${base}/students/logins`, text: `${d.alerts.password_requests} parent${d.alerts.password_requests! > 1 ? "s" : ""} asked for a new app password`, icon: KeyRound },
    (d.alerts.salary_requests ?? 0) > 0 && { href: `${base}/salaries`, text: `${d.alerts.salary_requests} salary request${d.alerts.salary_requests! > 1 ? "s" : ""} from staff`, icon: Wallet },
    (d.alerts.new_enquiries ?? 0) > 0 && { href: `${base}/admissions`, text: `${d.alerts.new_enquiries} new admission enquir${d.alerts.new_enquiries! > 1 ? "ies" : "y"} to call`, icon: UserPlus },
    d.school.sections_with_students > 0 && d.attendance.sections_marked < d.school.sections_with_students && {
      href: `${base}/attendance`, text: `Attendance not marked in ${d.school.sections_with_students - d.attendance.sections_marked} of ${d.school.sections_with_students} sections today`, icon: Calendar },
  ].filter(Boolean).filter((a) => on((a as { href: string }).href.split("/").pop() || "")) as { href: string; text: string; icon: React.ElementType }[] : [];

  const quickLinks: [string, string, string, React.ElementType][] = [
    ["students", "Students", "Student records", Users], ["staff", "Staff", "Teachers & support staff", UserCog],
    ["classes", "Classes", "Classes & sections", GraduationCap], ["attendance", "Attendance", "Mark daily attendance", Calendar],
    ["fees", "Fees", "Collect fees, dues", IndianRupee], ["sales", "Item Sales", "Books, uniform bills", ShoppingBag],
    ["inventory", "Inventory", "Stock of items", Boxes], ["expenses", "Expenses", "Money spent", Wallet],
    ["salaries", "Salary", "Staff salary", Receipt], ["finance-reports", "Finance Reports", "Money in / out, Excel", BarChart3],
    ["exams", "Exams & Results", "Date sheet, marks", BookOpen], ["timetable", "Timetable", "Periods", Clock],
    ["notices", "Notices", "Send to parents / staff", Bell], ["print", "Print & Certificates", "Receipts, TC", Printer],
    ["udise", "UDISE+", "Government compliance", ClipboardList], ["leaves", "Leaves", "Approve leave", CalendarDays],
  ];

  const present = d && d.attendance.students_marked ? Math.round((d.attendance.present / d.attendance.students_marked) * 100) : null;
  const maxDay = d ? Math.max(1, ...d.trend.map((t) => (on("fees") ? t.fees : 0) + (on("sales") ? t.sales : 0))) : 1;
  const setupDone = d && d.school.classes > 0 && d.school.students > 0 && d.school.staff > 0 && (!on("attendance") || d.setup.attendance_started) && (!on("fees") || d.setup.fees_configured);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
        </div>
        <button type="button" onClick={load} disabled={busy}
          className="inline-flex items-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50">
          <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} aria-hidden="true" /> Refresh
        </button>
      </div>

      {yearEnd && yearEnd.days <= 30 && (
        <Link href={`${base}/settings/session-change`} className="block rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100">
          Session {yearEnd.name} {yearEnd.days >= 0 ? `ends in ${yearEnd.days} days` : "has ended"}. <b>Start the new session →</b>
        </Link>
      )}

      {!d ? (
        <div className={`${card} p-10 flex items-center justify-center text-sm text-slate-500`}>
          {failed ? <span>Could not load the dashboard. <button type="button" className="text-indigo-700 font-medium hover:underline" onClick={load}>Try again</button></span>
            : <><Loader2 className="w-5 h-5 animate-spin text-indigo-600 mr-3" />Loading today&apos;s numbers…</>}
        </div>
      ) : (
        <>
          {/* Money first: what came in today and this month */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {on("fees") && <Kpi href={`${base}/fees`} icon={IndianRupee} label="Fees collected today" value={rupees(d.fees.today)}
              lines={[`This month ${rupees(d.fees.this_month)}`, `${d.fees.receipts_today} receipt${d.fees.receipts_today === 1 ? "" : "s"} today`]} />}
            {on("sales") && <Kpi href={`${base}/sales`} icon={ShoppingBag} label="Item sales today" value={rupees(d.sales.today)}
              lines={[`This month ${rupees(d.sales.this_month)}`, `${d.sales.bills_today} bill${d.sales.bills_today === 1 ? "" : "s"} today`]} />}
            {(on("fees") || on("sales")) && (() => {
              // Only the parts this school has: fees, item sales, or both
              const feesIn = on("fees") ? d.fees.this_month : 0, itemsIn = on("sales") ? d.sales.this_month : 0;
              const parts = [on("fees") && `Fees ${rupees(feesIn)}`, on("sales") && `${on("fees") ? "items" : "Items"} ${rupees(itemsIn)}`].filter(Boolean).join(" + ");
              return <Kpi href={on("finance-reports") ? `${base}/finance-reports` : on("fees") ? `${base}/fees` : `${base}/sales`}
                icon={BarChart3} label="Money in this month" value={rupees(feesIn + itemsIn)}
                lines={[parts, on("fees") ? `This year (from 1 Apr) fees ${rupees(d.fees.this_year)}` : ""].filter(Boolean)} />;
            })()}
            {d.money && (on("expenses") || on("salaries")) ? (
              <Kpi href={`${base}/expenses`} icon={Wallet} label="Money out this month" value={rupees(d.money.out_month)}
                lines={[`Salary ${rupees(d.money.salary_month)} · expenses ${rupees(d.money.expenses_month)}`,
                  `Left this month ${rupees(d.money.left_month)}`]} warn={d.money.left_month < 0} />
            ) : on("fees") && (
              <Kpi href={`${base}/fees`} icon={AlertTriangle} label="Fee dues till this month" value={rupees(d.fees.outstanding)}
                lines={[`Overdue ${rupees(d.fees.overdue)}`, `${d.fees.overdue_students} students overdue`]} />
            )}
          </div>

          {attention.length > 0 && (
            <div className={`${card} p-4`}>
              <h2 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />Needs attention</h2>
              <div className="flex flex-wrap gap-2">
                {attention.map((a) => (
                  <Link key={a.text} href={a.href} className="inline-flex items-center gap-2 rounded-lg bg-amber-50 ring-1 ring-amber-200 px-3 py-2 text-sm text-amber-900 hover:bg-amber-100">
                    <a.icon className="w-4 h-4" aria-hidden="true" />{a.text}
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Last 7 days of money in */}
            {(on("fees") || on("sales")) && <section className={`${card} p-5 lg:col-span-2`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                <h2 className="text-base font-semibold text-slate-900">Money in, last 7 days</h2>
                <p className="text-xs text-slate-500 flex items-center gap-3">
                  {on("fees") && <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-indigo-600" />Fees</span>}
                  {on("sales") && <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />Item sales</span>}
                </p>
              </div>
              <div className="grid grid-cols-7 gap-2 items-end h-44" role="img" aria-label="Money in each of the last 7 days">
                {d.trend.map((raw) => {
                  const t = { ...raw, fees: on("fees") ? raw.fees : 0, sales: on("sales") ? raw.sales : 0 };
                  const total = t.fees + t.sales;
                  return (
                    <div key={t.date} className="flex flex-col items-center justify-end h-full min-w-0" title={`${day(t.date)}: ${[on("fees") && `fees ${rupees(t.fees)}`, on("sales") && `items ${rupees(t.sales)}`].filter(Boolean).join(", ")}`}>
                      <span className="text-[11px] text-slate-600 mb-1 whitespace-nowrap">{total ? rupees(total) : ""}</span>
                      <div className="w-full max-w-10 flex flex-col justify-end rounded-t-md overflow-hidden bg-slate-100" style={{ height: `${Math.max(4, (total / maxDay) * 100)}%` }}>
                        <div className="bg-sky-400" style={{ height: total ? `${(t.sales / total) * 100}%` : 0 }} />
                        <div className="bg-indigo-600" style={{ height: total ? `${(t.fees / total) * 100}%` : 0 }} />
                      </div>
                      <span className={`text-[11px] mt-1 ${t.date === d.today ? "font-semibold text-slate-900" : "text-slate-500"}`}>{t.date === d.today ? "Today" : day(t.date, { weekday: "short" })}</span>
                    </div>
                  );
                })}
              </div>
            </section>}

            {/* Fee dues */}
            {on("fees") && <section className={`${card} p-5`}>
              <h2 className="text-base font-semibold text-slate-900 mb-3">Fee dues</h2>
              <Row label="Still to collect" value={rupees(d.fees.outstanding)} strong />
              <Row label="Overdue" value={rupees(d.fees.overdue)} warn={d.fees.overdue > 0} />
              <Row label="Students overdue" value={String(d.fees.overdue_students)} />
              <Row label="Due later this month" value={rupees(d.fees.due_this_month)} />
              <Row label="Item bills put into fees (month)" value={rupees(d.sales.to_fees_month)} />
              <Link href={`${base}/fees`} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:underline">Open Fees <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
            </section>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Attendance today */}
            {on("attendance") && <section className={`${card} p-5`}>
              <h2 className="text-base font-semibold text-slate-900 mb-3">Attendance today</h2>
              <div className="flex items-end gap-3 mb-3">
                <p className="text-3xl font-semibold text-slate-900"><Figures value={present === null ? "—" : `${present}%`} /></p>
                <p className="text-sm text-slate-500 pb-1">students present</p>
              </div>
              <Row label="Sections marked" value={`${d.attendance.sections_marked} / ${d.school.sections_with_students}`} warn={d.attendance.sections_marked < d.school.sections_with_students} />
              <Row label="Present / absent" value={`${d.attendance.present} / ${d.attendance.absent}`} />
              <Row label="Staff present / absent" value={`${d.attendance.staff_present} / ${d.attendance.staff_absent}`} />
              <Row label="Staff on leave" value={String(d.attendance.staff_on_leave)} />
              <Link href={`${base}/attendance`} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:underline">Open Attendance <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
            </section>}

            {/* Inventory */}
            {on("inventory") && <section className={`${card} p-5`}>
              <h2 className="text-base font-semibold text-slate-900 mb-3">Inventory</h2>
              <Row label="Items" value={String(d.stock.items)} />
              <Row label="Stock value (selling price)" value={rupees(d.stock.value)} strong />
              <Row label="Out of stock / low" value={`${d.stock.out} / ${d.stock.low}`} warn={d.stock.out + d.stock.low > 0} />
              <Row label="Bills this month" value={String(d.sales.bills_month)} />
              {d.stock.short.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm">
                  {d.stock.short.map((s) => (
                    <li key={s.name} className="flex justify-between gap-3"><span className="truncate text-slate-700">{s.name}</span><span className={s.stock <= 0 ? "text-red-700 font-medium" : "text-amber-700"}>{s.stock <= 0 ? "Out" : `${s.stock} left`}</span></li>
                  ))}
                </ul>
              )}
              <Link href={`${base}/inventory`} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:underline">Open Inventory <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
            </section>}

            {/* School */}
            <section className={`${card} p-5`}>
              <h2 className="text-base font-semibold text-slate-900 mb-3">School</h2>
              <Row label="Students (active)" value={String(d.school.students)} strong />
              <Row label="New admissions this month" value={String(d.school.new_this_month)} />
              <Row label="Left (TC) this month" value={String(d.school.left_this_month)} />
              <Row label="Staff (active)" value={String(d.school.staff)} />
              <Row label="Classes" value={String(d.school.classes)} />
              <Row label="Open complaints" value={`${d.alerts.complaints_open + d.alerts.complaints_in_progress}`} warn={d.alerts.complaints_open > 0} />
              {d.money && (d.money.advance_month > 0 || d.money.out_today > 0) && (
                <p className="mt-2 text-xs text-slate-500">Spent today {rupees(d.money.out_today)} · advances this month {rupees(d.money.advance_month)}</p>
              )}
            </section>

            {/* Coming up */}
            <section className={`${card} p-5`}>
              <h2 className="text-base font-semibold text-slate-900 mb-3">Coming up</h2>
              {d.exams.length === 0 && d.holidays.length === 0 ? (
                <p className="text-sm text-slate-500">No exams in the next 14 days and no holidays in the next 30 days.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {d.exams.map((e, i) => (
                    <li key={`e${i}`} className="flex items-center gap-3 py-2 text-sm">
                        <span className="w-16 shrink-0 font-medium text-slate-900">{day(e.date)}</span>
                        <FileText className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 truncate text-slate-700">{e.exam} · {e.class_name}{e.subject ? ` · ${e.subject}` : ""}</span>
                    </li>
                  ))}
                  {d.holidays.map((h, i) => (
                    <li key={`h${i}`} className="flex items-center gap-3 py-2 text-sm">
                        <span className="w-16 shrink-0 font-medium text-slate-900">{day(h.from)}</span>
                        <CalendarDays className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 truncate text-slate-700">{h.name}{h.to !== h.from ? ` (till ${day(h.to)})` : ""}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {!setupDone && (
            <section className={`${card} p-5`}>
              <h2 className="text-base font-semibold text-slate-900 mb-3">Setup progress</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <Step label="Classes created" done={d.school.classes > 0} href={`${base}/classes`} />
                <Step label="Students added" done={d.school.students > 0} href={`${base}/students`} />
                <Step label="Staff added" done={d.school.staff > 0} href={`${base}/staff`} />
                {on("attendance") && <Step label="Attendance started" done={d.setup.attendance_started} href={`${base}/attendance`} />}
                {on("fees") && <Step label="Fees set up" done={d.setup.fees_configured} href={`${base}/fees`} />}
              </div>
            </section>
          )}
        </>
      )}

      <div>
        <h2 className="text-base font-semibold text-slate-900 mb-3">Quick access</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
          {quickLinks.filter(([href]) => on(href)).map(([href, title, desc, Icon]) => (
            <Link key={href} href={`${base}/${href}`}
              className="group flex items-center gap-3 bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm hover:border-indigo-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
              <div className="w-9 h-9 rounded-lg grid place-items-center shrink-0 bg-indigo-50 text-indigo-600"><Icon className="w-5 h-5" aria-hidden="true" /></div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-medium text-slate-900">{title}</h3>
                <p className="text-xs text-slate-500 truncate">{desc}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 transition-colors" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function Kpi({ href, icon: Icon, label, value, lines, warn }: { href: string; icon: React.ElementType; label: string; value: string; lines: string[]; warn?: boolean }) {
  return (
    <Link href={href} className={`${card} p-5 hover:border-indigo-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-slate-500">{label}</p>
        <div className="w-9 h-9 rounded-lg grid place-items-center bg-indigo-50 text-indigo-600 shrink-0"><Icon className="w-5 h-5" aria-hidden="true" /></div>
      </div>
      <p className="text-3xl font-semibold text-slate-900 mt-1 tabular-nums"><Figures value={value} /></p>
      {lines.map((l, i) => <p key={i} className={`text-xs mt-1 ${warn && i === lines.length - 1 ? "text-red-700 font-medium" : "text-slate-500"}`}>{l}</p>)}
    </Link>
  );
}

function Row({ label, value, strong, warn }: { label: string; value: string; strong?: boolean; warn?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-sm border-b border-slate-100 last:border-0">
      <span className="text-slate-600">{label}</span>
      <span className={`tabular-nums whitespace-nowrap ${warn ? "text-red-700 font-semibold" : strong ? "text-slate-900 font-semibold" : "text-slate-900"}`}>{value}</span>
    </div>
  );
}

function Step({ label, done, href }: { label: string; done: boolean; href: string }) {
  return (
    <Link href={href} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ${done ? "bg-emerald-50 ring-emerald-200 text-emerald-800" : "bg-slate-50 ring-slate-200 text-slate-600 hover:bg-slate-100"}`}>
      {done ? <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> : <span className="w-4 h-4 rounded-full border-2 border-slate-300" aria-hidden="true" />}{label}
    </Link>
  );
}
