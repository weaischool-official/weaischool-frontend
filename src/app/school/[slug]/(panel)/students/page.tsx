"use client";

import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { studentApi } from "@/lib/api";
import { toast } from "sonner";
import Link from "next/link";
import { useAuthStore } from "@/store/authStore";
import { StudentQuickSearch } from "@/components/school/StudentQuickSearch";

// Office staff only view students; adding, importing, exporting and deleting are for admins
const useIsAdmin = () => ["SUPER_ADMIN", "SCHOOL_ADMIN"].includes(useAuthStore((st) => st.user?.role) || "");
import {
  Users,
  Search,
  Filter,
  Upload,
  Download,
  Eye,
  Edit,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  UserPlus,
  X,
  Plus,
  Key,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import ClassSectionSelector from "@/components/school/students/ClassSectionSelector";
import ComplianceBadge from "@/components/school/students/ComplianceBadge";
import {
  getUdiseCompliance,
  formatDate,
  formatGender,
  formatStatus,
  getInitials,
  getAvatarColor,
  downloadBlob,
  type StudentData,
} from "@/lib/studentHelpers";

interface StudentBrief {
  id: string;
  admission_number: string;
  roll_number: string | null;
  first_name: string;
  last_name: string | null;
  full_name: string;
  date_of_birth: string;
  age: number | null;
  gender: string;
  current_section_id: string | null;
  status: string;
  photo_url: string | null;
  created_at: string;
  [key: string]: unknown;
}

type ComplianceFilter = "all" | "complete" | "good" | "partial" | "pending";

export default function StudentsPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const slug = params?.slug as string;
  const isAdmin = useIsAdmin();

  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedClassName, setSelectedClassName] = useState("");
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [selectedSectionName, setSelectedSectionName] = useState("");
  const [search, setSearch] = useState("");
  const [complianceFilter, setComplianceFilter] = useState<ComplianceFilter>("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [page, setPage] = useState(1);
  const perPage = 50;

  // Credential Modal State
  const [credStudent, setCredStudent] = useState<StudentBrief | null>(null);
  const [copied, setCopied] = useState(false);

  const {
    data: studentsData,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: [
      "students",
      selectedClassId,
      selectedSectionId,
      statusFilter,
      search,
      page,
    ],
    queryFn: () =>
      studentApi
        .list({
          page,
          per_page: perPage,
          class_id: selectedClassId || undefined,
          section_id: selectedSectionId || undefined,
          status: statusFilter || undefined,
          search: search || undefined,
        })
        .then((r) => r.data),
    enabled: !!selectedClassId,
  });

  const students: StudentBrief[] = studentsData?.items || [];
  const totalStudents = studentsData?.total || 0;
  const totalPages = studentsData?.total_pages || 1;

  // Filter by UDISE compliance
  const filteredStudents = students.filter((s) => {
    if (complianceFilter === "all") return true;
    const compliance = getUdiseCompliance(s as StudentData);
    return compliance.status === complianceFilter;
  });

  // Stats from the server UDISE+ check (the list itself has no Aadhaar/parent details)
  const errorsOf = (s: StudentBrief) => Number((s as Record<string, unknown>).error_count ?? 0);
  const warningsOf = (s: StudentBrief) => Number((s as Record<string, unknown>).warning_count ?? 0);
  const stats = {
    total: totalStudents,
    complete: students.filter((s) => errorsOf(s) === 0 && warningsOf(s) === 0).length,
    partial: students.filter((s) => errorsOf(s) === 0 && warningsOf(s) > 0).length,
    pending: students.filter((s) => errorsOf(s) > 0).length,
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => studentApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["students"] });
      toast.success("Student deleted successfully");
    },
    onError: () => toast.error("Failed to delete student"),
  });

  async function handleExport() {
    try {
      toast.loading("Preparing export...", { id: "export" });
      const response = await studentApi.exportCsv({
        class_id: selectedClassId || undefined,
        section_id: selectedSectionId || undefined,
        status: statusFilter || undefined,
      });
      const filename = `students_${selectedClassName || "all"}_${
        selectedSectionName || "all"
      }_${new Date().toISOString().split("T")[0]}.csv`;
      downloadBlob(response.data, filename);
      toast.success("Exported successfully!", { id: "export" });
    } catch {
      toast.error("Export failed", { id: "export" });
    }
  }

  function handleClassChange(id: string, name: string) {
    setSelectedClassId(id);
    setSelectedClassName(name);
    setSelectedSectionId("");
    setSelectedSectionName("");
    setSearch("");
    setPage(1);
  }

  function handleSectionChange(id: string, name: string) {
    setSelectedSectionId(id);
    setSelectedSectionName(name);
    setPage(1);
  }

  function getStudentEmail(admNumber: string) {
    const clean = admNumber.replace(/\//g, ".").replace(/\s/g, "").toLowerCase();
    return `${clean}@school.com`;
  }

  function copyCredentials(student: StudentBrief) {
    const email = getStudentEmail(student.admission_number);
    const textToCopy = `Student Mobile App Login:\nEmail: ${email}\nPassword: School@123`;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    toast.success("Login credentials copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
            <Users className="w-7 h-7 text-indigo-700" />
            Students Management
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Manage students section-wise. Auto-generated mobile login active.
          </p>
        </div>

        <div className="flex gap-2 flex-wrap items-center">
          <StudentQuickSearch slug={slug} />
          <button
            onClick={() => refetch()}
            disabled={!selectedClassId}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 rounded-xl text-sm"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {isAdmin && <>
          <button
            onClick={handleExport}
            disabled={!selectedClassId || students.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 shadow-xs disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 rounded-xl text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>

          <Link
            href={`/school/${slug}/students/import${
              selectedClassId
                ? `?class_id=${selectedClassId}&section_id=${selectedSectionId}`
                : ""
            }`}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 shadow-xs text-slate-700 rounded-xl text-sm font-medium"
          >
            <Upload className="w-4 h-4" />
            Bulk Import
          </Link>

          <Link
            href={`/school/${slug}/students/new${
              selectedClassId
                ? `?class_id=${selectedClassId}&section_id=${selectedSectionId}`
                : ""
            }`}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Add Student
          </Link>
          </>}
        </div>
      </div>

      <ClassSectionSelector
        selectedClassId={selectedClassId}
        selectedSectionId={selectedSectionId}
        onClassChange={handleClassChange}
        onSectionChange={handleSectionChange}
        showStudentCount={true}
      />

      {!selectedClassId && (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <Users className="w-16 h-16 text-gray-700 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-foreground mb-2">
            Select a Class to View Students
          </h3>
          <p className="text-slate-500">
            Choose a class and section from above to see students.
          </p>
        </div>
      )}

      {selectedClassId && (
        <>
          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard
              icon={Users}
              label="Total Students"
              value={stats.total}
              color="blue"
            />
            <StatCard
              icon={CheckCircle2}
              label="UDISE Ready"
              value={stats.complete}
              color="green"
            />
            <StatCard
              icon={AlertCircle}
              label="Only checks left"
              value={stats.partial}
              color="yellow"
            />
            <StatCard
              icon={UserPlus}
              label="Need fixing"
              value={stats.pending}
              color="red"
            />
          </div>

          {/* Filters */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap gap-3 items-center">
              <div className="flex-1 min-w-[200px] relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by name or admission number..."
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                />
                {search && (
                  <button
                    onClick={() => setSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-foreground"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="transferred">Transferred</option>
                <option value="graduated">Graduated</option>
              </select>
            </div>
          </div>

          {/* Table */}
          {isLoading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center">
              <Loader2 className="w-10 h-10 animate-spin text-indigo-600 mx-auto mb-3" />
              <p className="text-slate-500">Loading students...</p>
            </div>
          ) : filteredStudents.length === 0 ? (
            <EmptyState
              slug={slug}
              hasStudents={students.length > 0}
              complianceFilter={complianceFilter}
              selectedClassId={selectedClassId}
              selectedSectionId={selectedSectionId}
            />
          ) : (
            <>
              <StudentsTable
                students={filteredStudents}
                slug={slug}
                onShowCreds={(s) => setCredStudent(s)}
                onDelete={(id, name) => {
                  if (
                    confirm(
                      `Delete student "${name}"? This will remove all their data.`
                    )
                  ) {
                    deleteMutation.mutate(id);
                  }
                }}
                deletingId={deleteMutation.variables}
              />
            </>
          )}

          {/* Pagination: a class can fill more than one page (50 a page) */}
          {!isLoading && totalPages > 1 && (
            <div className="flex items-center justify-between flex-wrap gap-3">
              <p className="text-slate-500 text-sm">
                Showing {(page - 1) * perPage + 1}–{Math.min(page * perPage, totalStudents)} of {totalStudents} students
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage(page - 1)}
                  disabled={page <= 1 || isFetching}
                  className="flex items-center px-3 py-1.5 text-sm rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4 mr-1" />
                  Prev
                </button>
                <span className="text-sm text-slate-600">
                  Page {page} of {totalPages}
                </span>
                <button
                  onClick={() => setPage(page + 1)}
                  disabled={page >= totalPages || isFetching}
                  className="flex items-center px-3 py-1.5 text-sm rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-4 h-4 ml-1" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* CREDENTIAL MODAL */}
      {credStudent && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Key className="w-5 h-5 text-yellow-700" />
                <h3 className="font-bold text-foreground text-lg">Student Login Key</h3>
              </div>
              <button
                onClick={() => setCredStudent(null)}
                className="text-slate-500 hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Parent or student can use these auto-generated credentials to log in to the Mobile App.
            </p>

            <div className="bg-slate-100 rounded-xl p-4 space-y-3 font-mono text-sm">
              <div>
                <span className="text-xs text-slate-500 block uppercase">Student Name</span>
                <span className="text-foreground font-semibold">{credStudent.full_name}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block uppercase">Admission #</span>
                <span className="text-indigo-700">{credStudent.admission_number}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block uppercase">Mobile App Email / Login</span>
                <span className="text-green-700 select-all">{getStudentEmail(credStudent.admission_number)}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block uppercase">Default Password</span>
                <span className="text-yellow-700 font-bold select-all">School@123</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => copyCredentials(credStudent)}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? "Copied!" : "Copy Login Info"}
              </button>
              <button
                onClick={() => setCredStudent(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }: any) {
  const colorMap = {
    blue: "bg-indigo-500/10 text-indigo-700",
    green: "bg-green-500/10 text-green-700",
    yellow: "bg-yellow-500/10 text-yellow-700",
    red: "bg-red-500/10 text-red-700",
  };
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${colorMap[color as keyof typeof colorMap]}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
        <p className="text-xs text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function StudentsTable({
  students,
  slug,
  onShowCreds,
  onDelete,
  deletingId,
}: {
  students: StudentBrief[];
  slug: string;
  onShowCreds: (student: StudentBrief) => void;
  onDelete: (id: string, name: string) => void;
  deletingId: string | undefined;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] whitespace-nowrap">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-100">
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Student
              </th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Admission #
              </th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Roll
              </th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Age
              </th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Gender
              </th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Status
              </th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                UDISE
              </th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((student) => (
              <StudentRow
                key={student.id}
                student={student}
                slug={slug}
                onShowCreds={onShowCreds}
                onDelete={onDelete}
                isDeleting={deletingId === student.id}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StudentRow({
  student,
  slug,
  onShowCreds,
  onDelete,
  isDeleting,
}: {
  student: StudentBrief;
  slug: string;
  onShowCreds: (student: StudentBrief) => void;
  onDelete: (id: string, name: string) => void;
  isDeleting: boolean;
}) {
  const isAdmin = useIsAdmin();
  const compliance = getUdiseCompliance(student as StudentData);
  const status = formatStatus(student.status);

  return (
    <tr
      className={`border-b border-slate-200 hover:bg-slate-100 transition-colors ${
        isDeleting ? "opacity-40" : ""
      }`}
    >
      <td className="px-4 py-3">
        <Link
          href={`/school/${slug}/students/${student.id}`}
          className="flex items-center gap-3 group"
        >
          {student.photo_url ? (
            <img
              src={student.photo_url}
              alt={student.full_name}
              className="w-10 h-10 rounded-full object-cover"
            />
          ) : (
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm ${getAvatarColor(
                student.full_name
              )}`}
            >
              {getInitials(student.full_name)}
            </div>
          )}
          <div>
            <p className="font-semibold text-foreground text-sm group-hover:text-indigo-700">
              {student.full_name}
            </p>
            <p className="text-xs text-slate-500">
              DOB: {formatDate(student.date_of_birth)}
            </p>
          </div>
        </Link>
      </td>

      <td className="px-4 py-3">
        <span className="text-sm text-slate-700 font-mono">
          {student.admission_number}
        </span>
      </td>

      <td className="px-4 py-3">
        <span className="text-sm text-slate-700">
          {student.roll_number || <span className="text-slate-500">—</span>}
        </span>
      </td>

      <td className="px-4 py-3">
        <span className="text-sm text-slate-700">
          {student.age ? `${student.age} yrs` : "—"}
        </span>
      </td>

      <td className="px-4 py-3">
        <span className="text-sm text-slate-700">
          {formatGender(student.gender)}
        </span>
      </td>

      <td className="px-4 py-3">
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${status.color}`}
        >
          {status.label}
        </span>
      </td>

      <td className="px-4 py-3">
        {Number(student.error_count) > 0 ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700">
            {String(student.error_count)} to fix
          </span>
        ) : Number(student.warning_count) > 0 ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
            {String(student.warning_count)} to check
          </span>
        ) : student.error_count === 0 ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
            Ready
          </span>
        ) : (
          <ComplianceBadge percentage={compliance.percentage} size="sm" />
        )}
      </td>

      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => onShowCreds(student)}
            className="p-2 text-yellow-700 hover:bg-yellow-400/10 rounded-lg"
            title="View Mobile App Login Credentials"
          >
            <Key className="w-4 h-4" />
          </button>

          <Link
            href={`/school/${slug}/students/${student.id}`}
            className="p-2 text-slate-500 hover:text-indigo-700 hover:bg-slate-100 rounded-lg"
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </Link>

          {isAdmin && <button
            onClick={() => onDelete(student.id, student.full_name)}
            disabled={isDeleting}
            className="p-2 text-slate-500 hover:text-red-700 hover:bg-slate-100 rounded-lg disabled:opacity-40"
            title="Delete"
          >
            {isDeleting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
          </button>}
        </div>
      </td>
    </tr>
  );
}

function EmptyState({ slug, hasStudents, complianceFilter, selectedClassId, selectedSectionId }: any) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
      <Users className="w-16 h-16 text-gray-700 mx-auto mb-4" />
      <h3 className="text-xl font-bold text-foreground mb-2">No Students Found</h3>
      <p className="text-slate-500 mb-6">Add or import students to this class.</p>
    </div>
  );
}