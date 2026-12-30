"use client";

import { useState, useMemo } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { udiseApi } from "@/lib/api";
import { toast } from "sonner";
import Link from "next/link";
import {
  Landmark,
  Users,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Clock,
  Download,
  RefreshCw,
  Loader2,
  Search,
  TrendingUp,
  FileText,
  Filter,
  X,
} from "lucide-react";
import ClassSectionSelector from "@/components/school/students/ClassSectionSelector";
import UdiseStudentGrid from "@/components/school/udise/UdiseStudentGrid";
import UdiseSheetPanel from "@/components/school/udise/UdiseSheetPanel";
import UdiseSchoolProfile from "@/components/school/udise/UdiseSchoolProfile";
import {
  getUdiseCompliance,
  downloadBlob,
  type StudentData,
} from "@/lib/studentHelpers";
import { UDISE_CATEGORIES } from "@/lib/udiseConfig";
import { Figures } from "@/components/shared/Figures";

type ComplianceFilter = "all" | "complete" | "good" | "partial" | "pending" | "problems";

interface StudentBrief {
  id: string;
  admission_number: string;
  first_name: string;
  last_name: string | null;
  full_name: string;
  photo_url: string | null;
  [key: string]: unknown;
}

export default function UdiseDashboardPage() {
  const params = useParams();
  const slug = params?.slug as string;

  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedClassName, setSelectedClassName] = useState("");
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [selectedSectionName, setSelectedSectionName] = useState("");
  const [search, setSearch] = useState("");
  const [complianceFilter, setComplianceFilter] = useState<ComplianceFilter>("all");
  const [showProfile, setShowProfile] = useState(false);

  const {
    data: studentsData,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["udise-students", selectedClassId, selectedSectionId, search],
    // all UDISE fields of the class (the plain student list has no extras/Aadhaar/etc.)
    queryFn: () =>
      udiseApi
        .students({
          class_id: selectedClassId || undefined,
          section_id: selectedSectionId || undefined,
          search: search || undefined,
        })
        .then((r) => r.data),
    enabled: !!selectedClassId,
  });

  const allStudents: StudentBrief[] = studentsData?.items || [];

  const problemCount = allStudents.filter((s) => Number(s.error_count) > 0).length;
  const filteredStudents = allStudents.filter((s) => {
    if (complianceFilter === "all") return true;
    if (complianceFilter === "problems") return Number(s.error_count) > 0;
    const compliance = getUdiseCompliance(s as StudentData);
    return compliance.status === complianceFilter;
  });

  const stats = useMemo(() => {
    let complete = 0;
    let good = 0;
    let partial = 0;
    let pending = 0;

    const categoryTotals: Record<string, { total: number; filled: number }> = {};
    UDISE_CATEGORIES.filter((c) => c.id !== "documents").forEach((cat) => {
      categoryTotals[cat.id] = { total: 0, filled: 0 };
    });

    allStudents.forEach((s) => {
      const compliance = getUdiseCompliance(s as StudentData);
      if (compliance.status === "complete") complete++;
      else if (compliance.status === "good") good++;
      else if (compliance.status === "partial") partial++;
      else pending++;

      compliance.categoryResults.forEach((cat) => {
        if (categoryTotals[cat.categoryId]) {
          categoryTotals[cat.categoryId].total += cat.totalFields;
          categoryTotals[cat.categoryId].filled += cat.filledFields;
        }
      });
    });

    const categoryStats = UDISE_CATEGORIES.filter((c) => c.id !== "documents").map(
      (cat) => {
        const totals = categoryTotals[cat.id] || { total: 1, filled: 0 };
        const percentage =
          totals.total > 0 ? Math.round((totals.filled / totals.total) * 100) : 0;
        return {
          id: cat.id,
          name: cat.name,
          icon: cat.icon,
          percentage,
        };
      }
    );

    return {
      total: allStudents.length,
      complete,
      good,
      partial,
      pending,
      categoryStats,
      overallCompliance:
        allStudents.length > 0
          ? Math.round(
              ((complete + good * 0.7 + partial * 0.4) / allStudents.length) * 100
            )
          : 0,
    };
  }, [allStudents]);

  // Whole school: Students, Problems, Enrolment, Progression and Teachers sheets; one class: no Teachers sheet
  async function handleExport(wholeSchool = false) {
    try {
      toast.loading("Preparing UDISE report...", { id: "udise-export" });
      const response = await udiseApi.downloadReport(wholeSchool ? {} : {
        class_id: selectedClassId || undefined,
        section_id: selectedSectionId || undefined,
      });
      const filename = wholeSchool ? `UDISE_Report_Whole_School_${new Date().toISOString().split("T")[0]}.xlsx` : `UDISE_Report_${selectedClassName || "All"}_${
        selectedSectionName || "All"
      }_${new Date().toISOString().split("T")[0]}.xlsx`;
      downloadBlob(response.data, filename);
      toast.success("UDISE report exported!", { id: "udise-export" });
    } catch {
      toast.error("Export failed", { id: "udise-export" });
    }
  }

  function handleClassChange(id: string, name: string) {
    setSelectedClassId(id);
    setSelectedClassName(name);
    setSelectedSectionId("");
    setSelectedSectionName("");
    setSearch("");
  }

  function handleSectionChange(id: string, name: string) {
    setSelectedSectionId(id);
    setSelectedSectionName(name);
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
            <div className="p-2 bg-indigo-500/10 rounded-xl">
              <Landmark className="w-7 h-7 text-indigo-600" />
            </div>
            UDISE+ Compliance Manager
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Government-standard student data management & reporting
          </p>
        </div>

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setShowProfile((v) => !v)}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm"
          >
            <Landmark className="w-4 h-4" />
            School profile
          </button>
          <button
            onClick={() => refetch()}
            disabled={!selectedClassId}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 rounded-xl text-sm"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={() => handleExport(true)}
            title="Excel for the UDISE+ portal: Students, Problems, Enrolment summary, Progression (year-end results) and Teachers"
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm"
          >
            <Download className="w-4 h-4" />
            Whole-school report
          </button>
          <button
            onClick={() => handleExport()}
            disabled={!selectedClassId || allStudents.length === 0}
            title="Excel for the chosen class: Students, Problems, Enrolment summary and Progression"
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            Export UDISE Report
          </button>
        </div>
      </div>

      <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-2xl p-4">
        <div className="flex items-start gap-3">
          <Landmark className="w-5 h-5 text-indigo-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-indigo-700">What is UDISE+?</p>
            <p className="text-xs text-indigo-800/80 mt-1">
              UDISE+ (Unified District Information System for Education Plus) is
              India&apos;s official student database. All schools must maintain
              student records as per UDISE+ standards.
            </p>
          </div>
        </div>
      </div>

      {showProfile && <UdiseSchoolProfile onClose={() => setShowProfile(false)} />}

      <ClassSectionSelector
        selectedClassId={selectedClassId}
        selectedSectionId={selectedSectionId}
        onClassChange={handleClassChange}
        onSectionChange={handleSectionChange}
        showStudentCount={true}
      />

      {!selectedClassId && (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <Landmark className="w-16 h-16 text-gray-700 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-foreground mb-2">
            Select a Class to View UDISE Compliance
          </h3>
          <p className="text-slate-500 mb-6">
            Choose a class and section to see student-wise UDISE compliance data.
          </p>
          <Link
            href={`/school/${slug}/students`}
            className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium"
          >
            <Users className="w-4 h-4" />
            Go to Students Module
          </Link>
        </div>
      )}

      {selectedClassId && (
        <>
          <UdiseSheetPanel
            classId={selectedClassId}
            sectionId={selectedSectionId}
            label={`${selectedClassName}${selectedSectionName ? ` ${selectedSectionName}` : ""}`}
            onApplied={() => refetch()}
          />
          {isLoading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center">
              <Loader2 className="w-10 h-10 animate-spin text-indigo-600 mx-auto mb-3" />
              <p className="text-slate-500">Loading UDISE data...</p>
            </div>
          ) : allStudents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
              <Users className="w-16 h-16 text-gray-700 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-foreground mb-2">No Students Found</h3>
              <p className="text-slate-500 mb-6">
                This class/section has no active students.
              </p>
              <Link
                href={`/school/${slug}/students`}
                className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium"
              >
                <Users className="w-4 h-4" />
                Manage Students
              </Link>
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div>
                    <p className="text-sm text-indigo-700 font-semibold uppercase mb-1">
                      Overall compliance
                    </p>
                    <h2 className="text-5xl font-bold text-foreground">
                      {stats.overallCompliance}%
                    </h2>
                    <p className="text-sm text-slate-500 mt-2">
                      Based on {stats.total} active students in {selectedClassName}
                      {selectedSectionName ? ` - Section ${selectedSectionName}` : ""}
                    </p>
                  </div>
                  <TrendingUp className="w-16 h-16 text-indigo-600 opacity-50" />
                </div>
                <div className="w-full bg-indigo-50 rounded-full h-3 mt-4">
                  <div
                    className="h-3 rounded-full bg-indigo-600 transition-all"
                    style={{ width: `${stats.overallCompliance}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <StatCard icon={Users} label="Total Students" value={stats.total} color="blue" />
                <StatCard
                  icon={CheckCircle2}
                  label="UDISE Ready"
                  value={stats.total - problemCount}
                  color="green"
                  subtitle={`${Math.round(((stats.total - problemCount) / stats.total) * 100) || 0}% · nothing to fix`}
                />
                <StatCard
                  icon={CheckCircle2}
                  label="Details filled"
                  value={stats.complete}
                  color="green"
                  subtitle={`${Math.round((stats.complete / stats.total) * 100) || 0}%`}
                />
                <StatCard
                  icon={Clock}
                  label="Good"
                  value={stats.good}
                  color="blue-light"
                  subtitle={`${Math.round((stats.good / stats.total) * 100) || 0}%`}
                />
                <StatCard
                  icon={AlertCircle}
                  label="Partial"
                  value={stats.partial}
                  color="yellow"
                  subtitle={`${Math.round((stats.partial / stats.total) * 100) || 0}%`}
                />
                <StatCard
                  icon={XCircle}
                  label="Pending"
                  value={stats.pending}
                  color="red"
                  subtitle={`${Math.round((stats.pending / stats.total) * 100) || 0}%`}
                />
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-600" />
                  Category-wise Compliance
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                  {stats.categoryStats.map((cat) => (
                    <div key={cat.id} className="bg-slate-100 rounded-xl p-4 text-center">
                      <p className="text-2xl mb-1">{cat.icon}</p>
                      <p className="text-xs text-slate-500 mb-2 font-medium">{cat.name}</p>
                      <p
                        className={`text-2xl font-bold ${
                          cat.percentage >= 90
                            ? "text-green-700"
                            : cat.percentage >= 70
                            ? "text-indigo-700"
                            : cat.percentage >= 40
                            ? "text-yellow-700"
                            : "text-red-700"
                        }`}
                      >
                        {cat.percentage}%
                      </p>
                      <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2">
                        <div
                          className={`h-1.5 rounded-full ${
                            cat.percentage >= 90
                              ? "bg-green-500"
                              : cat.percentage >= 70
                              ? "bg-indigo-500"
                              : cat.percentage >= 40
                              ? "bg-yellow-500"
                              : "bg-red-500"
                          }`}
                          style={{ width: `${cat.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap gap-3 items-center">
                  <div className="flex-1 min-w-[200px] relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search students..."
                      aria-label="Search students"
                      className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    {search && (
                      <button
                        aria-label="Clear search"
                        onClick={() => setSearch("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-foreground"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 items-center">
                  <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                    <Filter className="w-3 h-3" />
                    Compliance Filter:
                  </span>
                  {(
                    [
                      { key: "all", label: `All (${stats.total})` },
                      { key: "problems", label: `Need fixing (${problemCount})` },
                      { key: "complete", label: `🟢 Details filled (${stats.complete})` },
                      { key: "good", label: `🔵 Good (${stats.good})` },
                      { key: "partial", label: `🟡 Partial (${stats.partial})` },
                      { key: "pending", label: `🔴 Pending (${stats.pending})` },
                    ] as const
                  ).map((filter) => (
                    <button
                      key={filter.key}
                      onClick={() => setComplianceFilter(filter.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        complianceFilter === filter.key
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredStudents.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
                  <CheckCircle2 className="w-16 h-16 text-green-600 mx-auto mb-4" />
                  <h3 className="text-xl font-bold text-foreground mb-2">
                    No Students Match Filter
                  </h3>
                  <p className="text-slate-500">Try a different compliance filter.</p>
                </div>
              ) : (
                <UdiseStudentGrid students={filteredStudents} slug={slug} />
              )}

              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-indigo-600" />
                  Quick Actions
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Link
                    href={`/school/${slug}/students`}
                    className="flex items-center gap-3 p-4 bg-slate-100 hover:bg-slate-200 rounded-xl"
                  >
                    <div className="w-10 h-10 bg-indigo-500/10 rounded-lg flex items-center justify-center">
                      <Users className="w-5 h-5 text-indigo-700" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">Manage Students</p>
                      <p className="text-xs text-slate-500">Add/edit student data</p>
                    </div>
                  </Link>

                  <button
                    onClick={() => handleExport()}
                    className="flex items-center gap-3 p-4 bg-slate-100 hover:bg-slate-200 rounded-xl text-left"
                  >
                    <div className="w-10 h-10 bg-indigo-500/10 rounded-lg flex items-center justify-center">
                      <Download className="w-5 h-5 text-indigo-600" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">Export UDISE CSV</p>
                      <p className="text-xs text-slate-500">Download compliance report</p>
                    </div>
                  </button>

                  <Link
                    href={`/school/${slug}/students/import`}
                    className="flex items-center gap-3 p-4 bg-slate-100 hover:bg-slate-200 rounded-xl"
                  >
                    <div className="w-10 h-10 bg-green-500/10 rounded-lg flex items-center justify-center">
                      <FileText className="w-5 h-5 text-green-700" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">Bulk Import</p>
                      <p className="text-xs text-slate-500">Import students via CSV</p>
                    </div>
                  </Link>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
  subtitle,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  color: "blue" | "green" | "yellow" | "red" | "blue-light";
  subtitle?: string;
}) {
  const colorMap = {
    blue: "bg-indigo-500/10 text-indigo-700",
    green: "bg-green-500/10 text-green-700",
    "blue-light": "bg-cyan-500/10 text-cyan-700",
    yellow: "bg-yellow-500/10 text-yellow-700",
    red: "bg-red-500/10 text-red-700",
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${colorMap[color]}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <p className="text-2xl font-semibold tracking-tight text-slate-900"><Figures value={value} /></p>
          <p className="text-xs text-slate-500">{label}</p>
          {subtitle && (
            <p className={`text-xs font-semibold ${colorMap[color].split(" ")[1]}`}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}