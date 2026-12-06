"use client";

import { authFetch } from "@/lib/api";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Users,
  UserCog,
  GraduationCap,
  Calendar,
  IndianRupee,
  BookOpen,
  TrendingUp,
  ArrowRight,
  Loader2,
  ClipboardList,
  Bell,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1";

function getAuthHeaders(tenantId: string): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : "";
  return {
    "Content-Type": "application/json",
    "X-Tenant-ID": tenantId,
    "Authorization": `Bearer ${token}`,
  };
}

function findTenantId(slug: string): string {
  if (typeof window === "undefined") return "";
  const keys = [
    `tenant_id_${slug}`,
    `tenantId_${slug}`,
    `${slug}_tenant_id`,
    "tenant_id",
    "current_tenant_id",
    "tenantId",
  ];
  for (const k of keys) {
    const v = localStorage.getItem(k);
    if (v && v.length > 10) return v;
  }
  for (const k of Object.keys(localStorage)) {
    if (k.toLowerCase().includes("tenant")) {
      const v = localStorage.getItem(k);
      if (v && v.length > 10 && !v.startsWith("{")) return v;
    }
  }
  return "";
}

function extractCount(data: unknown): number {
  if (!data) return 0;
  const r = data as Record<string, unknown>;
  if (typeof r.total === "number") return r.total;
  if (typeof r.count === "number") return r.count;
  if (Array.isArray(r.items)) return r.items.length;
  if (r.data && typeof r.data === "object") {
    const d = r.data as Record<string, unknown>;
    if (typeof d.total === "number") return d.total;
    if (Array.isArray(d.items)) return d.items.length;
  }
  if (Array.isArray(data)) return data.length;
  return 0;
}

export default function SchoolDashboardPage() {
  const params = useParams();
  const slug = params.slug as string;
  const [tenantId, setTenantId] = useState("");

  useEffect(() => {
    setTenantId(findTenantId(slug));
  }, [slug]);

  const { data: studentsData, isLoading: loadingStudents } = useQuery({
    queryKey: ["dash-students", tenantId],
    queryFn: async () => {
      const res = await authFetch(`${API_BASE}/students/?per_page=1`, {
        headers: getAuthHeaders(tenantId),
      });
      if (!res.ok) return { total: 0 };
      return await res.json();
    },
    enabled: !!tenantId,
  });

  const { data: staffData, isLoading: loadingStaff } = useQuery({
    queryKey: ["dash-staff", tenantId],
    queryFn: async () => {
      const res = await authFetch(`${API_BASE}/staff/?per_page=1`, {
        headers: getAuthHeaders(tenantId),
      });
      if (!res.ok) return { total: 0 };
      return await res.json();
    },
    enabled: !!tenantId,
  });

  const { data: classesData, isLoading: loadingClasses } = useQuery({
    queryKey: ["dash-classes", tenantId],
    queryFn: async () => {
      const res = await authFetch(`${API_BASE}/classes/`, {
        headers: getAuthHeaders(tenantId),
      });
      if (!res.ok) return { items: [] };
      return await res.json();
    },
    enabled: !!tenantId,
  });

  // Year-end reminder for admins (others get 403 → no banner)
  const { data: sessionData } = useQuery({
    queryKey: ["dash-session", tenantId],
    queryFn: async () => {
      const res = await authFetch(`${API_BASE}/session-change`, { headers: getAuthHeaders(tenantId) });
      return res.ok ? (await res.json()).data : null;
    },
    enabled: !!tenantId,
  });
  const yearEnd = sessionData?.current_year?.end_date;
  const daysLeft = yearEnd ? Math.ceil((new Date(yearEnd).getTime() - Date.now()) / 86400000) : null;

  const stats = useMemo(() => {
    return {
      students: extractCount(studentsData),
      staff: extractCount(staffData),
      classes: extractCount(classesData),
    };
  }, [studentsData, staffData, classesData]);

  const isLoading = loadingStudents || loadingStaff || loadingClasses;

  const quickLinks = [
    {
      title: "Students",
      description: "Manage student records",
      href: `/school/${slug}/students`,
      icon: Users,
    },
    {
      title: "Staff",
      description: "Teachers & support staff",
      href: `/school/${slug}/staff`,
      icon: UserCog,
    },
    {
      title: "Classes",
      description: "Classes & sections",
      href: `/school/${slug}/classes`,
      icon: GraduationCap,
    },
    {
      title: "Attendance",
      description: "Mark daily attendance",
      href: `/school/${slug}/attendance`,
      icon: Calendar,
    },
    {
      title: "Fees",
      description: "Fee collection",
      href: `/school/${slug}/fees`,
      icon: IndianRupee,
    },
    {
      title: "UDISE+",
      description: "Government compliance",
      href: `/school/${slug}/udise`,
      icon: ClipboardList,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            Today at a glance
          </p>
        </div>
        <div className="text-sm text-muted-foreground">
          {new Date().toLocaleDateString("en-IN", {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </div>
      </div>

      {daysLeft !== null && daysLeft <= 30 && (
        <Link href={`/school/${slug}/settings/session-change`}
          className="block rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100">
          Session {sessionData.current_year.name} {daysLeft >= 0 ? `ends in ${daysLeft} days` : "has ended"}. <b>Start the new session →</b>
        </Link>
      )}

      {/* Stats */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          <span className="ml-3 text-muted-foreground">Loading dashboard...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard
            label="Total Students"
            value={stats.students}
            icon={Users}
            color="blue"
            href={`/school/${slug}/students`}
          />
          <StatCard
            label="Total Staff"
            value={stats.staff}
            icon={UserCog}
            color="purple"
            href={`/school/${slug}/staff`}
          />
          <StatCard
            label="Total Classes"
            value={stats.classes}
            icon={GraduationCap}
            color="green"
            href={`/school/${slug}/classes`}
          />
        </div>
      )}

      {/* Quick Links */}
      <div>
        <h2 className="text-base font-semibold text-slate-900 mb-3">Quick access</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="group flex items-center gap-4 bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:border-indigo-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <div className="w-10 h-10 rounded-lg grid place-items-center flex-shrink-0 bg-indigo-50 text-indigo-600">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-medium text-slate-900">{link.title}</h3>
                  <p className="text-sm text-slate-500 truncate">{link.description}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 transition-colors" aria-hidden="true" />
              </Link>
            );
          })}
        </div>
      </div>

      {/* Setup Progress */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-indigo-600" aria-hidden="true" />
          Setup progress
        </h2>
        <div className="space-y-3">
          <ProgressItem label="Classes Created" done={stats.classes > 0} />
          <ProgressItem label="Students Added" done={stats.students > 0} />
          <ProgressItem label="Staff Added" done={stats.staff > 0} />
          <ProgressItem label="Attendance Started" done={false} />
          <ProgressItem label="Fees Configured" done={false} />
        </div>
      </div>

      {/* Tip */}
      <div className="bg-indigo-50 border border-indigo-100 rounded-lg p-4 text-sm">
        <p className="text-indigo-900">
          <strong>Tip:</strong> Start by creating Classes → Add Students → Add Staff → Mark Attendance.
          Use the sidebar to navigate between modules.
        </p>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  color,
  href,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
  color: string;
  href: string;
}) {
  void color; // all tiles share the indigo accent
  return (
    <Link
      href={href}
      className="group block bg-white border border-slate-200 rounded-xl p-5 shadow-sm hover:border-indigo-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="text-3xl font-semibold text-slate-900 mt-2">{value}</p>
        </div>
        <div className="w-10 h-10 rounded-lg grid place-items-center bg-indigo-50 text-indigo-600">
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
      </div>
      <p className="text-xs font-medium text-indigo-600 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">View all →</p>
    </Link>
  );
}

function ProgressItem({ label, done }: { label: string; done: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${done ? "bg-emerald-600 text-white" : "border-2 border-slate-300"}`}>
        {done ? "✓" : ""}
      </div>
      <span className={`text-sm ${done ? "text-slate-900" : "text-slate-500"}`}>
        {label}
      </span>
      {done && <span className="text-xs font-medium text-emerald-700 ml-auto">Done</span>}
    </div>
  );
}