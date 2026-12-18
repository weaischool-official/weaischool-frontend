"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api, { API_BASE_URL, studentApi, udiseApi } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  Trash2,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Edit,
  IndianRupee,
  Clock,
} from "lucide-react";
import {
  getUdiseCompliance,
  formatDate,
  formatStatus,
  getInitials,
  getAvatarColor,
} from "@/lib/studentHelpers";
import { getComplianceColors } from "@/lib/udiseConfig";

interface UdiseIssue {
  field: string;
  label: string;
  level: "error" | "warning";
  message: string;
}
import StudentFormTabs from "@/components/school/students/StudentFormTabs";
import StudentDocuments from "@/components/school/students/StudentDocuments";
import { pageOn, useModules } from "@/lib/modules";

export default function StudentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();

  const slug = params?.slug as string;
  const studentId = params?.id as string;

  // ── Fetch student ──
  const {
    data: student,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["student", studentId],
    queryFn: () => studentApi.get(studentId).then((r) => r.data),
    enabled: !!studentId,
  });

  const isAdmin = ["SUPER_ADMIN", "SCHOOL_ADMIN"].includes(useAuthStore((st) => st.user?.role) || "");
  const [editing, setEditing] = useState(false);
  const undoTc = async () => {
    if (!confirm("Undo the TC? The student becomes Active again in the old class and section.")) return;
    try {
      await api.post(`/print/tc-undo/${studentId}`);
      toast.success("TC undone, student is back in the class");
      refetch();
    } catch (e: any) { toast.error(e?.response?.data?.detail || "Could not undo"); }
  };

  // ── UDISE+ check (server): missing / wrong details and documents ──
  const { data: mods } = useModules();
  const udiseOn = pageOn(mods, "udise");
  const feesOn = pageOn(mods, "fees");
  // Fee due for the header button; hidden when the fees page is off or not allowed for this login
  const { data: feeDue, isError: feeErr } = useQuery({
    queryKey: ["student-fee-due", studentId],
    queryFn: () => api.get(`/fees/student/${studentId}`).then((r) => Number(r.data?.data?.total_due ?? 0)),
    enabled: !!studentId && feesOn,
    retry: false,
  });
  const { data: check } = useQuery({
    queryKey: ["udise-check", studentId],
    queryFn: () =>
      udiseApi.studentCheck(studentId).then(
        (r) => r.data as { issues: UdiseIssue[]; error_count: number; warning_count: number }
      ),
    enabled: !!studentId && udiseOn,
  });
  const issueMap: Record<string, UdiseIssue> = {};
  (check?.issues || []).forEach((i) => {
    if (!issueMap[i.field] || i.level === "error") issueMap[i.field] = i;
  });

  // ── Update mutation ──
  const updateMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      studentApi.update(studentId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student", studentId] });
      queryClient.invalidateQueries({ queryKey: ["students"] });
      queryClient.invalidateQueries({ queryKey: ["udise-check", studentId] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update");
      throw err;
    },
  });

  // ── Delete student mutation ──
  const deleteMutation = useMutation({
    mutationFn: () => studentApi.delete(studentId),
    onSuccess: () => {
      toast.success("Student deleted");
      router.push(`/school/${slug}/students`);
    },
    onError: () => toast.error("Failed to delete"),
  });

  // ── Photo upload mutation ──
  const photoMutation = useMutation({
    mutationFn: (file: File) => studentApi.uploadPhoto(studentId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student", studentId] });
      queryClient.invalidateQueries({ queryKey: ["students"] });
      queryClient.invalidateQueries({ queryKey: ["udise-check", studentId] });
      queryClient.invalidateQueries({ queryKey: ["student-docs", studentId] });
      toast.success("Photo uploaded!");
    },
    onError: () => toast.error("Photo upload failed"),
  });

  // ── Delete photo mutation ──
  const deletePhotoMutation = useMutation({
    mutationFn: () => studentApi.deletePhoto(studentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student", studentId] });
      queryClient.invalidateQueries({ queryKey: ["students"] });
      toast.success("Photo removed successfully!");
    },
    onError: () => toast.error("Failed to remove photo"),
  });

  // ── Handlers ──
  async function handleSave(updates: Record<string, unknown>) {
    await updateMutation.mutateAsync(updates);
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Photo too large. Max 2MB limit allowed by school policy.");
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    photoMutation.mutate(file);
  }

  // ── Loading state ──
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <Loader2 className="w-10 h-10 animate-spin text-indigo-600 mx-auto mb-3" />
          <p className="text-slate-500">Loading student details...</p>
        </div>
      </div>
    );
  }

  // ── Error state ──
  if (error || !student) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center bg-red-500/10 border border-red-500/30 rounded-2xl p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-red-700 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-foreground mb-2">
            Student Not Found
          </h3>
          <p className="text-slate-500 mb-4">
            The student you&apos;re looking for doesn&apos;t exist or was deleted.
          </p>
          <Link
            href={`/school/${slug}/students`}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Students
          </Link>
        </div>
      </div>
    );
  }

  const compliance = getUdiseCompliance(student);
  const complianceColors = getComplianceColors(compliance.status);
  const status = formatStatus(student.status);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* ─── BACK LINK ─── */}
      <Link
        href={`/school/${slug}/students`}
        className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-foreground"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Students
      </Link>

      {/* ─── HEADER CARD ─── */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <div>
              {student.photo_url ? (
                <img
                  src={student.photo_url.startsWith("http") ? student.photo_url : `${API_BASE_URL.replace("/api/v1", "")}${student.photo_url}`}
                  alt={student.full_name}
                  className="w-24 h-24 rounded-2xl object-cover border-4 border-slate-200"
                />
              ) : (
                <div
                  className={`w-24 h-24 rounded-2xl flex items-center justify-center text-white font-bold text-3xl border-4 border-slate-200 ${getAvatarColor(
                    student.full_name
                  )}`}
                >
                  {getInitials(student.full_name)}
                </div>
              )}
            </div>

            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {student.full_name}
              </h1>
              <div className="flex items-center gap-3 mt-2 flex-wrap">
                <span className="text-sm text-slate-500 font-mono">
                  {student.admission_number}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${status.color}`}
                >
                  {status.label}
                </span>
                {student.age !== null && student.age !== undefined && (
                  <span className="text-sm text-slate-500">
                    {student.age} years old
                  </span>
                )}
                {student.roll_number && (
                  <span className="text-sm text-slate-500">
                    Roll #{student.roll_number}
                  </span>
                )}
              </div>
              {student.status?.toLowerCase() === "transferred" && student.extras?.tc ? (
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-blue-800">
                  <span>
                    Left on {student.extras.tc.left_on}{student.extras.tc.no ? ` · TC ${student.extras.tc.no}` : ""}
                    {student.extras.tc.class_name ? ` · was in ${student.extras.tc.class_name}` : ""}
                    {student.extras.tc.reason ? ` · ${student.extras.tc.reason}` : ""}
                  </span>
                  {isAdmin ? <button type="button" onClick={undoTc} className="text-indigo-700 font-medium hover:underline">Undo TC</button> : null}
                </div>
              ) : null}
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => refetch()}
              className="flex items-center gap-2 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            {isAdmin && (
              <button
                onClick={() => {
                  setEditing((v) => !v);
                  if (!editing) setTimeout(() => document.getElementById("student-edit")?.scrollIntoView({ behavior: "smooth" }), 50);
                }}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition-colors ${editing ? "bg-indigo-600 hover:bg-indigo-700 text-white" : "bg-white border border-slate-300 hover:bg-slate-50 text-slate-700"}`}
              >
                <Edit className="w-4 h-4" />
                {editing ? "Done editing" : "Edit"}
              </button>
            )}
            {feesOn && !feeErr && feeDue !== undefined && (
              <Link
                href={`/school/${slug}/fees?student=${studentId}&q=${encodeURIComponent(student.admission_number || "")}`}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${feeDue > 0 ? "bg-red-50 hover:bg-red-100 text-red-700 border border-red-200" : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"}`}
                title="Open Fees to collect this student's fee"
              >
                <IndianRupee className="w-4 h-4" />
                {feeDue > 0 ? `Fee due ₹${feeDue.toLocaleString("en-IN")} · Pay now` : "Fees clear"}
              </Link>
            )}
          </div>
        </div>

        {/* ─── UDISE COMPLIANCE BAR ─── */}
        <div
          className={`mt-6 p-4 rounded-xl border ${complianceColors.bg} ${complianceColors.border}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-3">
              {compliance.status === "complete" ? (
                <CheckCircle2 className={`w-6 h-6 ${complianceColors.text}`} />
              ) : (
                <AlertCircle className={`w-6 h-6 ${complianceColors.text}`} />
              )}
              <div>
                <h3 className={`text-lg font-bold ${complianceColors.text}`}>
                  UDISE Compliance: {check && check.error_count > 0 ? "Needs fixing" : complianceColors.label}
                </h3>
                <p className="text-xs text-slate-500">
                  {compliance.filledFields} of {compliance.totalFields}{" "}
                  important fields filled
                </p>
              </div>
            </div>
            <span className={`text-3xl font-bold ${complianceColors.text}`}>
              {compliance.percentage}%
            </span>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all ${complianceColors.bar}`}
              style={{ width: `${compliance.percentage}%` }}
            />
          </div>

          {/* Validation errors */}
          {compliance.validationErrors.length > 0 && (
            <div className="mt-4 pt-4 border-t border-red-500/30">
              <p className="text-sm font-semibold text-red-700 mb-2 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Validation Issues ({compliance.validationErrors.length}):
              </p>
              <ul className="text-xs text-red-700 space-y-0.5 list-disc list-inside">
                {compliance.validationErrors.map((err, i) => (
                  <li key={i}>
                    <strong>{err.label}:</strong> {err.error}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* UDISE+ check from the server (same rules as the UDISE report) */}
          {check && check.issues.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-200">
              <p className="text-sm font-semibold mb-2 flex flex-wrap items-center gap-2">
                <span className="text-red-700">{check.error_count} to fix</span>
                {check.warning_count > 0 && <span className="text-amber-700">{check.warning_count} to check</span>}
                <span className="text-slate-500 font-normal">for UDISE+ (red fields and documents below)</span>
              </p>
              <ul className="text-xs space-y-0.5">
                {check.issues.map((i, n) => (
                  <li key={n} className={i.level === "error" ? "text-red-700" : "text-amber-700"}>
                    • {i.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {check && check.issues.length === 0 && (
            <p className="mt-4 pt-4 border-t border-slate-200 text-sm font-semibold text-green-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> Ready for UDISE+: no problems found
            </p>
          )}

          {/* Category-wise quick preview */}
          <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-2 md:grid-cols-5 gap-2">
            {compliance.categoryResults.map((cat) => (
              <div
                key={cat.categoryId}
                className="bg-white rounded-lg p-2 text-center"
              >
                <p className="text-xs text-slate-500 mb-1">
                  {cat.icon} {cat.categoryName.split(" ")[0]}
                </p>
                <p
                  className={`text-lg font-bold ${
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
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── EDIT: photo (students can also upload their own from the app) ─── */}
      {isAdmin && editing && (
        <div id="student-edit" className="bg-white border border-indigo-200 rounded-2xl p-5 flex flex-wrap items-center gap-3">
          <Camera className="w-5 h-5 text-indigo-600" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-800 mr-auto">Photo</p>
          <label className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-sm cursor-pointer">
            {photoMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            {student.photo_url ? "Change photo" : "Add photo"}
            <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
          </label>
          {student.photo_url && (
            <button
              onClick={() => confirm("Remove this student's photo?") && deletePhotoMutation.mutate()}
              disabled={deletePhotoMutation.isPending}
              className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-sm disabled:opacity-40"
            >
              <Trash2 className="w-4 h-4" />
              Remove photo
            </button>
          )}
          <button
            onClick={() => confirm(`Delete ${student.full_name}? This will remove all data.`) && deleteMutation.mutate()}
            disabled={deleteMutation.isPending}
            className="flex items-center gap-2 px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-700 rounded-xl text-sm disabled:opacity-40"
          >
            <Trash2 className="w-4 h-4" />
            Delete student
          </button>
        </div>
      )}

      {/* ─── TABBED FORM (Main UDISE Sections) ─── */}
      <StudentFormTabs
        student={student}
        onSave={handleSave}
        isSaving={updateMutation.isPending}
        readOnly={!isAdmin || !editing}
        issues={issueMap}
      />

      {/* ─── DOCUMENTS ─── */}
      {isAdmin && <StudentDocuments studentId={studentId} />}

      {/* ─── ADMISSION & TIMELINE INFO ─── */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5">
        <h3 className="text-lg font-bold text-foreground flex items-center gap-2 mb-4">
          <Clock className="w-5 h-5 text-slate-500" />
          Admission & Timeline
        </h3>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-slate-500 text-xs uppercase mb-1">Admission #</p>
            <p className="text-foreground font-mono">{student.admission_number}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs uppercase mb-1">
              Admission Date
            </p>
            <p className="text-foreground">{formatDate(student.admission_date)}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs uppercase mb-1">Created</p>
            <p className="text-foreground">{formatDate(student.created_at)}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs uppercase mb-1">Last Updated</p>
            <p className="text-foreground">{formatDate(student.updated_at)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}