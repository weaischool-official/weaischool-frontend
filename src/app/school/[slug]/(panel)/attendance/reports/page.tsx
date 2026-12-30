"use client";

import api from "@/lib/api";
import { downloadBlob } from "@/lib/studentHelpers";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  TrendingUp,
  TrendingDown,
  Users,
  Loader2,
  Download,
  Filter,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Figures } from "@/components/shared/Figures";

// Date in India (toISOString gives yesterday before 5:30 am)
const indiaDate = (daysAgo = 0) =>
  new Date(Date.now() - daysAgo * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

interface SectionStat {
  section_id: string;
  class_name: string;
  section_name: string;
  days: number;
  students: number;
  present: number;
  absent: number;
  excused: number;
  percentage: number;
}

interface RangeReport {
  sections: SectionStat[];
  total: {
    students: number;
    present: number;
    absent: number;
    excused: number;
    max_days: number;
    percentage: number;
  };
}

const sectionLabel = (s: SectionStat) =>
  s.section_name ? `${s.class_name} - ${s.section_name}` : s.class_name;

export default function AttendanceReportsPage() {
  const params = useParams();
  const slug = params.slug as string;

  const [dateFrom, setDateFrom] = useState<string>(() => indiaDate(30));
  const [dateTo, setDateTo] = useState<string>(() => indiaDate());

  const { data, isLoading, error } = useQuery({
    queryKey: ["attendance-range-report", slug, dateFrom, dateTo],
    queryFn: () =>
      api
        .get("/attendance/report/range", { params: { from_date: dateFrom, to_date: dateTo } })
        .then((r) => r.data as RangeReport),
    enabled: !!dateFrom && !!dateTo,
    retry: false,
  });
  const sections = data?.sections ?? [];
  const total = data?.total;
  const percent = total?.percentage ?? 0;
  const errData = (
    error as { response?: { data?: { detail?: string; error?: { message?: string } } } } | null
  )?.response?.data;

  const exportCsv = () => {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = [
      "Class,Students,Days Marked,Present,Absent,Excused,Attendance %",
      ...sections.map((s) =>
        [cell(sectionLabel(s)), s.students, s.days, s.present, s.absent, s.excused, s.percentage].join(",")
      ),
    ].join("\n");
    downloadBlob(new Blob(["\ufeff" + csv], { type: "text/csv" }), `attendance-report-${dateFrom}-to-${dateTo}.csv`);
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <Link href={`/school/${slug}/attendance`}>
            <Button variant="outline" size="sm" className="gap-2">
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-indigo-700" />
              Attendance Reports
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Class-wise attendance summary and analytics
            </p>
          </div>
        </div>
        <Button onClick={exportCsv} disabled={sections.length === 0} variant="outline" className="gap-2">
          <Download className="w-4 h-4" />
          Export CSV
        </Button>
      </div>

      {/* DATE FILTERS */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <Filter className="w-4 h-4 text-muted-foreground" />
          <span className="text-sm font-medium">Date Range</span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="rep-2" className="text-sm">From</Label>
            <Input id="rep-2"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rep-1" className="text-sm">To</Label>
            <Input id="rep-1"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* OVERALL STATS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="Students Marked"
          value={total?.students ?? 0}
          icon={Users}
          color="blue"
        />
        <StatCard
          label="Days Tracked"
          value={total?.max_days ?? 0}
          icon={Calendar}
          color="purple"
        />
        <StatCard
          label="Average Attendance"
          value={`${percent}%`}
          icon={percent >= 75 ? TrendingUp : TrendingDown}
          color={percent >= 75 ? "green" : percent >= 50 ? "yellow" : "red"}
        />
        <StatCard
          label="Total Presence"
          value={total?.present ?? 0}
          icon={TrendingUp}
          color="green"
        />
      </div>

      {/* CLASS-WISE TABLE */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <h3 className="font-semibold flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-700" />
            Section-wise Attendance
          </h3>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : error ? (
          <div className="p-12 text-center text-sm text-red-700" role="alert">
            {errData?.detail || errData?.error?.message || "Could not load the report. Try again."}
          </div>
        ) : sections.length === 0 ? (
          <div className="p-12 text-center">
            <BarChart3 className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="font-semibold mb-2">No attendance in these dates</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Pick other dates, or mark daily attendance to see it here
            </p>
            <Link href={`/school/${slug}/attendance`}>
              <Button className="bg-indigo-600 hover:bg-indigo-700">
                Go to Attendance
              </Button>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] whitespace-nowrap">
              <thead className="bg-muted/30 text-sm">
                <tr>
                  <th className="text-left px-6 py-3 font-medium text-muted-foreground">Section</th>
                  <th className="text-center px-4 py-3 font-medium text-muted-foreground">Students</th>
                  <th className="text-center px-4 py-3 font-medium text-muted-foreground">Days</th>
                  <th className="text-center px-4 py-3 font-medium text-green-700">Present</th>
                  <th className="text-center px-4 py-3 font-medium text-red-700">Absent</th>
                  <th className="text-center px-4 py-3 font-medium text-muted-foreground">Excused</th>
                  <th className="text-center px-4 py-3 font-medium text-muted-foreground">Attendance %</th>
                </tr>
              </thead>
              <tbody>
                {sections.map((stat) => (
                  <tr key={stat.section_id} className="border-t border-border hover:bg-muted/20 transition-colors">
                    <td className="px-6 py-3 font-medium">{sectionLabel(stat)}</td>
                    <td className="text-center px-4 py-3">{stat.students}</td>
                    <td className="text-center px-4 py-3">{stat.days}</td>
                    <td className="text-center px-4 py-3 text-green-700">{stat.present}</td>
                    <td className="text-center px-4 py-3 text-red-700">{stat.absent}</td>
                    <td className="text-center px-4 py-3">{stat.excused}</td>
                    <td className="text-center px-4 py-3">
                      <div className="inline-flex items-center gap-2">
                        <span className={`font-bold ${
                          stat.percentage >= 75 ? "text-green-700" :
                          stat.percentage >= 50 ? "text-yellow-700" :
                          "text-red-700"
                        }`}>
                          {stat.percentage}%
                        </span>
                        <div className="w-16 bg-slate-200 rounded-full h-1.5">
                          <div
                            className={`h-1.5 rounded-full ${
                              stat.percentage >= 75 ? "bg-green-500" :
                              stat.percentage >= 50 ? "bg-yellow-500" :
                              "bg-red-500"
                            }`}
                            style={{ width: `${stat.percentage}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-sm text-muted-foreground">
        Present includes late and half day. Holidays are not counted.
      </p>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: number | string;
  icon: React.ElementType;
  color: string;
}) {
  const colors: Record<string, string> = {
    blue: "bg-white border-slate-200 text-indigo-700",
    green: "bg-white border-slate-200 text-green-700",
    yellow: "bg-white border-slate-200 text-yellow-700",
    red: "bg-white border-slate-200 text-red-700",
    purple: "bg-white border-slate-200 text-indigo-700",
  };
  return (
    <div className={`${colors[color]} border rounded-xl p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <Icon className="w-6 h-6 opacity-70" />
        <span className="text-2xl font-bold"><Figures value={value} /></span>
      </div>
      <p className="text-xs font-medium opacity-90">{label}</p>
    </div>
  );
}