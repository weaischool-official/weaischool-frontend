"use client";

import { PasswordInput } from "@/components/ui/password-input";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { platformApi, tenantApi } from "@/lib/api";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  MapPin,
  Phone,
  Mail,
  Users,
  GraduationCap,
  Calendar,
  ExternalLink,
  Copy,
  Edit,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  Loader2,
  Crown,
  KeyRound,
} from "lucide-react";
import Link from "next/link";
import { schoolLoginUrl } from "@/lib/utils";
import AdminEmailForm from "@/components/superadmin/AdminEmailForm";
import { BranchLimit } from "@/components/superadmin/BranchLimit";
import { SchoolModules } from "@/components/superadmin/SchoolModules";
import { LoadError } from "@/components/shared/LoadError";
import { Figures } from "@/components/shared/Figures";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const errText = (e: any, fallback: string): string => e?.response?.data?.detail || e?.response?.data?.error?.message || fallback;

export default function SchoolDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const schoolId = params.id as string;

  const { data: school, isLoading, error, refetch } = useQuery({
    queryKey: ["school", schoolId],
    queryFn: () => tenantApi.get(schoolId).then((r) => r.data),
    enabled: !!schoolId,
  });
  // Plan from Finance (school_billing); the old tenants.plan column is no longer shown
  const { data: billing } = useQuery({
    queryKey: ["platform-billing", "list"],
    queryFn: () => platformApi.billing().then((r) => r.data.schools as { tenant_id: string; plan_name: string | null; students: number; staff: number; unpaid: boolean }[]),
    select: (rows) => rows.find((r) => r.tenant_id === schoolId),
  });

  // Only sets a new password for the school's admin login (logged in the Activity Log); the school panel still needs that login
  const [newPw, setNewPw] = useState<string | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const resetPwMutation = useMutation({
    mutationFn: (password: string) => tenantApi.resetAdminPassword(schoolId, password).then((r) => r.data),
    onSuccess: (d: { admin_email: string }) => {
      setNewPw(null);
      toast.success(`New password set for ${d.admin_email}`);
    },
    onError: (e) => toast.error(errText(e, "Could not set the password")),
  });

  // Suspend mutation
  const suspendMutation = useMutation({
    mutationFn: (reason: string) => tenantApi.suspend(schoolId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries(); // every page that counts or lists schools
      toast.success("School suspended! ⛔");
    },
    onError: (e) => toast.error(errText(e, "Could not suspend the school")),
  });

  // Activate mutation
  const activateMutation = useMutation({
    mutationFn: () => tenantApi.activate(schoolId),
    onSuccess: () => {
      queryClient.invalidateQueries(); // every page that counts or lists schools
      toast.success("School activated! ✅");
    },
    onError: (e) => toast.error(errText(e, "Could not activate the school")),
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: () => tenantApi.delete(schoolId),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries(); // every page that counts or lists schools
      toast.success(res?.data?.message || "School deleted.");
      router.push("/schools");
    },
    onError: (e) => toast.error(errText(e, "Could not delete the school")),
  });

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => toast.success("Copied! 📋"), () => toast.error("Could not copy. Select the link and copy it by hand."));
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <Loader2 className="w-10 h-10 animate-spin text-indigo-600" />
        <p className="mt-4 text-slate-500">Loading school details...</p>
      </div>
    );
  }

  if (!school && (error as { response?: { status?: number } } | null)?.response?.status !== 404) return <LoadError onRetry={refetch} />;
  if (!school) {
    return (
      <div className="max-w-2xl mx-auto mt-20 text-center">
        <div className="p-8 bg-red-500/10 border border-red-500/30 rounded-2xl">
          <p className="text-red-700 text-lg font-semibold mb-4">
            School not found!
          </p>
          <Link
            href="/schools"
            className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-xl"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Schools
          </Link>
        </div>
      </div>
    );
  }

  const status = (school.status || "active").toUpperCase();
  const schoolUrl = schoolLoginUrl(school.slug);
  // ✅ FIXED: /dashboard added — will open school admin panel directly!
  // Opens the school's own sign-in page in a new tab; the school panel never uses the Super Admin login
  const adminPanelUrl = `/school/${school.slug}/login`;

  const statusColors: Record<string, string> = {
    ACTIVE: "bg-green-500/10 text-green-700 border-green-500/30",
    TRIAL: "bg-yellow-500/10 text-yellow-700 border-yellow-500/30",
    SUSPENDED: "bg-red-500/10 text-red-700 border-red-500/30",
    EXPIRED: "bg-gray-500/10 text-slate-500 border-gray-500/30",
  };

  const plan = billing?.plan_name || "No plan";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Back */}
      <Link
        href="/schools"
        className="inline-flex items-center gap-2 text-slate-500 hover:text-foreground transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Schools
      </Link>

      {/* Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          {/* Left */}
          <div className="flex items-start gap-4 md:max-w-[45%] md:shrink-0">
            <div className="p-4 bg-indigo-500/10 rounded-2xl">
              <Building2 className="w-8 h-8 text-indigo-700" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {school.school_name}
              </h1>
              <p className="text-slate-500 text-sm mt-1">
                {school.school_code} • {school.slug}
              </p>
              {school.parent_tenant_id && (
                <p className="text-sm mt-1 text-slate-600">
                  Branch of <Link href={`/schools/${school.parent_tenant_id}`} className="font-medium text-indigo-700 hover:underline">{school.parent_name}</Link>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 mt-3">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                    statusColors[status] || statusColors.ACTIVE
                  }`}
                >
                  {status}
                </span>
                <Link href="/finance"
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${billing?.plan_name ? "bg-indigo-500/10 text-indigo-700" : "bg-amber-500/10 text-amber-700"}`}>
                  <Crown className="w-3 h-3 inline mr-1" />
                  {plan}{billing?.unpaid ? " · not paid yet" : ""}
                </Link>
              </div>
            </div>
          </div>

          {/* Right — ACTION BUTTONS */}
          <div className="flex flex-wrap gap-3">
            {/* ⭐ VISIT SCHOOL — Main Action */}
            <Link
              href={adminPanelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-all shadow-sm"
            >
              <ExternalLink className="w-4 h-4" />
              Visit School Panel
            </Link>

            {/* Edit */}
            <Link
              href={`/schools/${schoolId}/edit`}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-foreground rounded-xl transition-all"
            >
              <Edit className="w-4 h-4" />
              Edit
            </Link>

            <button
              onClick={() => setNewPw(newPw === null ? "" : null)}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-foreground rounded-xl transition-all"
            >
              <KeyRound className="w-4 h-4" />
              Reset admin password
            </button>

            <button
              onClick={() => setEmailOpen(!emailOpen)}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-foreground rounded-xl transition-all"
            >
              <Mail className="w-4 h-4" />
              Change admin email
            </button>

            {/* Suspend / Activate */}
            {status === "ACTIVE" || status === "TRIAL" ? (
              <button
                onClick={() => {
                  const reason = window.prompt("Why suspend this school? Its users will be logged out and cannot log in. (at least 10 letters)");
                  if (reason === null) return;
                  if (reason.trim().length < 10) {
                    toast.error("Write a reason of at least 10 letters.");
                    return;
                  }
                  suspendMutation.mutate(reason.trim());
                }}
                disabled={suspendMutation.isPending}
                className="flex items-center gap-2 px-4 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-700 rounded-xl transition-all"
              >
                <ShieldAlert className="w-4 h-4" />
                Suspend
              </button>
            ) : (
              <button
                onClick={() => activateMutation.mutate()}
                disabled={activateMutation.isPending}
                className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 shadow-xs text-slate-700 rounded-xl transition-all"
              >
                <ShieldCheck className="w-4 h-4" />
                Activate
              </button>
            )}
          </div>
        </div>
        {emailOpen && <AdminEmailForm schoolId={schoolId} onDone={() => setEmailOpen(false)} />}
        {newPw !== null && (
          <form
            className="mt-4 flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (newPw.length < 8) return toast.error("Password must be at least 8 characters.");
              resetPwMutation.mutate(newPw);
            }}
          >
            <label htmlFor="new-admin-pw" className="text-sm text-slate-600">New password for the school admin login</label>
            <PasswordInput
              id="new-admin-pw"
              autoComplete="new-password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="At least 8 characters"
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
            <button
              type="submit"
              disabled={resetPwMutation.isPending}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm disabled:opacity-60"
            >
              {resetPwMutation.isPending ? "Saving…" : "Set password"}
            </button>
          </form>
        )}
      </div>

      {!school.parent_tenant_id && <BranchLimit key={school.branch_limit} school={school} />}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/10 rounded-lg">
              <GraduationCap className="w-5 h-5 text-indigo-700" />
            </div>
            <div>
              <p className="text-2xl font-semibold tracking-tight text-slate-900"><Figures value={billing ? billing.students : "…"} /></p>
              <p className="text-xs text-slate-500">Active students</p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-500/10 rounded-lg">
              <Users className="w-5 h-5 text-green-700" />
            </div>
            <div>
              <p className="text-2xl font-semibold tracking-tight text-slate-900"><Figures value={billing ? billing.staff : "…"} /></p>
              <p className="text-xs text-slate-500">Active staff</p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/10 rounded-lg">
              <Crown className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <p className="text-2xl font-semibold tracking-tight text-slate-900">{plan}</p>
              <p className="text-xs text-slate-500">Plan</p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-orange-500/10 rounded-lg">
              <Calendar className="w-5 h-5 text-orange-700" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">
                {school.created_at
                  ? new Date(school.created_at).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })
                  : "N/A"}
              </p>
              <p className="text-xs text-slate-500">Registered</p>
            </div>
          </div>
        </div>
      </div>

      {/* Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Contact Info */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">
            📞 Contact Info
          </h3>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-slate-500" />
              <span className="text-slate-700">{school.email || "N/A"}</span>
            </div>
            <div className="flex items-center gap-3">
              <Phone className="w-4 h-4 text-slate-500" />
              <span className="text-slate-700">{school.phone || "N/A"}</span>
            </div>
            <div className="flex items-center gap-3">
              <MapPin className="w-4 h-4 text-slate-500" />
              <span className="text-slate-700">
                {[school.city, school.state].filter(Boolean).join(", ") ||
                  "N/A"}
              </span>
            </div>
            {school.address && (
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-slate-500 mt-1" />
                <span className="text-slate-700">{school.address}</span>
              </div>
            )}
          </div>
        </div>

        {/* URLs */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">🔗 URLs</h3>
          <div className="space-y-4">
            <div>
              <p className="text-xs text-slate-500 mb-1">School login link (give this to the school)</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 break-all px-3 py-2 bg-slate-100 rounded-lg text-indigo-700 text-sm">
                  {schoolUrl}
                </code>
                <button
                  onClick={() => copyToClipboard(schoolUrl)}
                  aria-label="Copy the school login link"
                  className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <Copy className="w-4 h-4 text-slate-500" />
                </button>
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Admin login email (sign in with this, not the contact email)</p>
              <p className="text-slate-700 font-semibold break-all">{school.admin_login_email || "No admin login"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Board Type</p>
              <p className="text-slate-700 font-semibold">
                {school.board_type || "CBSE"}
              </p>
            </div>
            {school.pincode && (
              <div>
                <p className="text-xs text-slate-500 mb-1">Pincode</p>
                <p className="text-slate-700 font-semibold">{school.pincode}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <SchoolModules schoolId={schoolId} />

      {/* Visit School — Big CTA, with the Management Panel beside it */}
      <div className="grid gap-6 md:grid-cols-2">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
        <h3 className="text-xl font-bold text-foreground mb-2">
          🏫 School Admin Panel
        </h3>
        <p className="text-slate-500 mb-6">
          Manage students, staff, fees and attendance from here
        </p>
        <Link
          href={adminPanelUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-8 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-all shadow-sm text-lg"
        >
          <ExternalLink className="w-5 h-5" />
          Open School Admin Panel
        </Link>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
        <h3 className="text-xl font-bold text-foreground mb-2">
          🛡️ Management Panel
        </h3>
        <p className="text-slate-500 mb-6">
          Choose which pages each office staff member can open
        </p>
        <Link
          href={adminPanelUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-8 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-all shadow-sm text-lg"
        >
          <ExternalLink className="w-5 h-5" />
          Open Management Panel
        </Link>
      </div>
      </div>

      {/* Danger Zone */}
      <div className="bg-red-500/5 border border-red-500/20 rounded-2xl p-6">
        <h3 className="text-lg font-semibold text-red-700 mb-4">
          ⚠️ Danger Zone
        </h3>
        <p className="text-slate-500 text-sm mb-4">
          Deleting stops everything for this school at once: website, app, notifications, card reader and GPS. All its
          users are logged out and cannot log in. Its data is kept for 30 days, then removed for good.
        </p>
        <button
          onClick={() => {
            if (
              confirm(
                "⚠️ FINAL WARNING: Delete this school? Everything stops now, and all its data is removed for good after 30 days."
              )
            ) {
              deleteMutation.mutate();
            }
          }}
          disabled={deleteMutation.isPending}
          className="flex items-center gap-2 px-6 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-700 border border-red-500/30 rounded-xl transition-all"
        >
          <Trash2 className="w-4 h-4" />
          {deleteMutation.isPending ? "Deleting..." : "Delete School"}
        </button>
      </div>
    </div>
  );
}