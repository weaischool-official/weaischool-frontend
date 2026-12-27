"use client";

import api, { API_BASE_URL, authFetch } from "@/lib/api";
import { useState, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft, User, Briefcase, GraduationCap, FileText, Users,
  Loader2, Edit, Save, X, Trash2, Phone, Mail, Calendar,
  Wrench, BookOpen, Star, MapPin, Plus, CheckCircle2, Search,
  Landmark, RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import StaffLoginCard from "@/components/school/staff/StaffLoginCard";
import StudentDocuments from "@/components/school/students/StudentDocuments";
import { useAuthStore } from "@/store/authStore";

const API_BASE = API_BASE_URL;

const QUICK_SUBJECTS = [
  "English", "Hindi", "Mathematics", "Science", "Social Science", 
  "Computer", "Computer Science", "EVS", "General Knowledge", "Physical Education", 
  "Art", "Physics", "Chemistry", "Biology", "History", "Geography", 
  "Political Science", "Economics", "Music", "Sanskrit", "Accountancy", 
  "Business Studies", "Psychology", "Philosophy", "Punjabi", "Painting", 
  "Entrepreneurship"
];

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
  const keys = [`tenant_id_${slug}`, "tenant_id", "current_tenant_id", "tenantId"];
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

// Add Staff saves "Not provided" when the address is left empty.
const staffAddress = (s: Record<string, unknown>) => {
  const a = String(s.address_line1 || "");
  return a === "Not provided" ? "" : a;
};

// UDISE+ teacher fields, kept in staff.extras. shortcut: options are the common UDISE+ ones; match to the official DCF when Yash gets it.
const UDISE_FIELDS: { key: string; label: string; options?: string[]; type?: string }[] = [
  { key: "udise_teacher_code", label: "UDISE+ teacher code" },
  { key: "social_category", label: "Social category", options: ["General", "SC", "ST", "OBC"] },
  { key: "professional_qualification", label: "Professional qualification", options: ["None", "Diploma / D.El.Ed", "B.El.Ed", "B.Ed", "M.Ed", "Other"] },
  { key: "service_join_date", label: "First appointment (service) date", type: "date" },
  { key: "trained_cwsn", label: "Trained to teach CWSN", options: ["Yes", "No"] },
  { key: "trained_computer", label: "Trained in computer use", options: ["Yes", "No"] },
  { key: "disability", label: "Disability", options: ["None", "Locomotor", "Visual", "Hearing", "Other"] },
];

const LEFT: Record<string, string> = { resigned: "Resigned", retired: "Retired", terminated: "Removed from the job", inactive: "Left the school" };

export default function StaffDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const slug = params.slug as string;
  const staffId = params.id as string;
  const isAdmin = ["SUPER_ADMIN", "SCHOOL_ADMIN"].includes(useAuthStore((st) => st.user?.role) || "");

  const [tenantId, setTenantId] = useState("");
  const [activeTab, setActiveTab] = useState("basic");
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, unknown>>({});
  
  const [subjectInput, setSubjectInput] = useState("");
  const [apiSuggestions, setApiSuggestions] = useState<any[]>([]);

  useEffect(() => setTenantId(findTenantId(slug)), [slug]);

  // 1. Fetch Staff Data
  const { data: staffData, isLoading, refetch } = useQuery({
    queryKey: ["staff-detail", staffId, tenantId],
    queryFn: async () => {
      const res = await authFetch(`${API_BASE}/staff/${staffId}`, { headers: getAuthHeaders(tenantId) });
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      return await res.json();
    },
    enabled: !!tenantId && !!staffId,
  });

  // 2. Fetch All Classes & Sections
  const { data: classesData } = useQuery({
    queryKey: ["classes", tenantId],
    queryFn: async () => {
      const res = await authFetch(`${API_BASE}/classes`, { headers: getAuthHeaders(tenantId) });
      if (!res.ok) return [];
      return await res.json();
    },
    enabled: !!tenantId && isEditing,
  });

  // 3. Fetch API Suggestions as user types
  useEffect(() => {
    if (subjectInput.trim() === "" || !tenantId) {
      setApiSuggestions([]);
      return;
    }
    const fetchSuggestions = async () => {
      try {
        const res = await authFetch(`${API_BASE}/class-subjects/suggestions?query=${subjectInput}`, {
          headers: getAuthHeaders(tenantId)
        });
        const data = await res.json();
        setApiSuggestions(data.suggestions || []);
      } catch (error) {
        setApiSuggestions([]);
      }
    };
    const debounce = setTimeout(fetchSuggestions, 300);
    return () => clearTimeout(debounce);
  }, [subjectInput, tenantId]);

  const staff = useMemo(() => {
    if (!staffData) return null;
    const d = staffData as Record<string, unknown>;
    return (d?.data || d) as Record<string, unknown>;
  }, [staffData]);

  const extras = (staff?.extras as Record<string, unknown>) || {};
  const category = String(editForm.category || extras.category || staff?.category || "administrative");
  const isTeaching = category === "teaching" || String(editForm.role || staff?.role || "").toLowerCase() === "teacher";
  const isSupport = category === "support";

  const startEditing = () => {
    if (!staff) return;
    const ex = (staff.extras as Record<string, unknown>) || {};
    setEditForm({
      first_name: staff.first_name || "",
      last_name: staff.last_name || "",
      phone: staff.phone || "",
      email: staff.email || "",
      date_of_birth: staff.date_of_birth || "",
      gender: staff.gender || "",
      blood_group: staff.blood_group || "",
      aadhaar_number: staff.aadhaar_number || "",
      religion: ex.religion || staff.religion || "",
      category: ex.category || staff.category || "teaching",
      designation: ex.designation || staff.designation || "",
      department: ex.department || staff.department || "",
      employee_id: staff.employee_id || "",
      address: staffAddress(staff),
      city: staff.city || "",
      state: staff.state || "",
      pincode: staff.pincode || "",
      qualification: ex.qualification || "",
      specialization: ex.specialization || "",
      experience_years: ex.experience_years || "",
      previous_school: ex.previous_school || "",
      join_date: ex.join_date || staff.joining_date || "",
      employment_type: ex.employment_type || "",
      salary: staff.gross_salary ?? "",
      pan_number: ex.pan_number || "",
      subjects: ex.subjects || "",
      classes_taught: ex.classes_taught || "",
      is_class_teacher: ex.is_class_teacher || false,
      assigned_class: ex.assigned_class || "",
      shift: ex.shift || "",
      duty_area: ex.duty_area || "",
      reports_to: ex.reports_to || "",
      ...Object.fromEntries(UDISE_FIELDS.map((u) => [u.key, ex[u.key] || ""])),
    });
    setIsEditing(true);
  };

  const setField = (key: string, value: unknown) => {
    setEditForm((prev) => ({ ...prev, [key]: value }));
  };

  const subjectsList: string[] = useMemo(() => {
    const raw = String(editForm.subjects || "");
    return raw.split(",").map((s) => s.trim()).filter(Boolean);
  }, [editForm.subjects]);

  const addSubject = (name: string) => {
    const clean = name.trim();
    if (!clean) return;

    if (subjectsList.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      toast.error("Subject already added");
      return;
    }

    const next = [...subjectsList, clean].join(", ");
    setField("subjects", next);
    setSubjectInput("");
  };

  const removeSubject = (name: string) => {
    const next = subjectsList.filter((s) => s !== name).join(", ");
    setField("subjects", next);
  };

  const getDisplayedChips = () => {
    let chips: string[] = [];
    if (subjectInput.trim().length > 0) {
      const apiNames = apiSuggestions.map(s => s.name);
      const quickNames = QUICK_SUBJECTS.filter(s => s.toLowerCase().includes(subjectInput.toLowerCase()));
      chips = Array.from(new Set([...apiNames, ...quickNames]));
    }
    return chips.filter(c => !subjectsList.some(s => s.toLowerCase() === c.toLowerCase())).slice(0, 8);
  };

  const displayedSubjectChips = getDisplayedChips();
  const exactMatchExists = displayedSubjectChips.some(c => c.toLowerCase() === subjectInput.toLowerCase().trim());

  // ✅ MUTATION NOW USES PATCH INSTEAD OF PUT (Fixes 405 Method Not Allowed)
  const updateMutation = useMutation({
    mutationFn: async (form: Record<string, unknown>) => {
      const payload: Record<string, unknown> = {
        first_name: form.first_name || null,
        last_name: form.last_name || null,
        phone: form.phone || null,
        email: form.email || null,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender || null,
        blood_group: form.blood_group || null,
        aadhaar_number: form.aadhaar_number || null,
        employee_id: form.employee_id || null,
        ...(form.join_date ? { joining_date: form.join_date } : {}),
        address_line1: form.address || null,
        city: form.city || null,
        state: form.state || null,
        pincode: form.pincode || null,
        gross_salary: form.salary === "" || form.salary == null ? null : Number(form.salary),
        extras: {
          category: form.category || "teaching",
          designation: form.designation || null,
          department: form.department || null,
          religion: form.religion || null,
          qualification: form.qualification || null,
          specialization: form.specialization || null,
          experience_years: form.experience_years ? Number(form.experience_years) : null,
          previous_school: form.previous_school || null,
          join_date: form.join_date || null,
          employment_type: form.employment_type || null,
          pan_number: form.pan_number || null,
          subjects: form.subjects || "",
          classes_taught: form.classes_taught || "", 
          is_class_teacher: Boolean(form.is_class_teacher),
          assigned_class: form.assigned_class || null,
          shift: form.shift || null,
          duty_area: form.duty_area || null,
          reports_to: form.reports_to || null,
          ...Object.fromEntries(UDISE_FIELDS.map((u) => [u.key, form[u.key] || null])),
        },
      };

      // Try PATCH first
      let res = await authFetch(`${API_BASE}/staff/${staffId}`, {
        method: "PATCH",
        headers: getAuthHeaders(tenantId),
        body: JSON.stringify(payload),
      });

      // If PATCH is not allowed for some reason, fallback to PUT
      if (res.status === 405) {
        res = await authFetch(`${API_BASE}/staff/${staffId}`, {
          method: "PUT",
          headers: getAuthHeaders(tenantId),
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const detail = (data as any)?.detail || (data as any)?.error?.message;
        const msg = typeof detail === "string" ? detail : Array.isArray(detail) ? detail.map((d: any) => d.msg || d).join(", ") : "Update failed";
        throw new Error(msg);
      }
      return data;
    },
    onSuccess: async () => {
      toast.success("Staff updated successfully! ✅");
      setIsEditing(false);
      await queryClient.invalidateQueries({ queryKey: ["staff-detail", staffId] });
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
      refetch();
    },
    onError: (err: Error) => toast.error(err.message || "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await authFetch(`${API_BASE}/staff/${staffId}`, {
        method: "DELETE",
        headers: getAuthHeaders(tenantId),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as any)?.detail || (data as any)?.error?.message || "Delete failed");
      }
      return true;
    },
    onSuccess: () => {
      toast.success("Staff removed");
      router.push(`/school/${slug}/staff`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const [leaving, setLeaving] = useState<{ status: string; day: string } | null>(null);
  const statusMutation = useMutation({
    mutationFn: (body: { status: string; resignation_date?: string }) => api.patch(`/staff/${staffId}`, body),
    onSuccess: (_, body) => {
      toast.success(body.status === "active" ? "Working here again. Turn on the login below." : "Saved. The login is off.");
      setLeaving(null);
      setIsEditing(false);
      queryClient.invalidateQueries();
    },
    onError: (e: any) => toast.error(e.response?.data?.error?.message || "Could not save. Try again."),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-700" />
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Staff member not found</p>
        <Link href={`/school/${slug}/staff`} className="text-indigo-700 text-sm mt-2 inline-block hover:underline">
          ← Back to Staff
        </Link>
      </div>
    );
  }

  const status = String(staff.status || "active");
  const hasLeft = !["active", "on_leave"].includes(status);
  const fullName = `${staff.first_name || ""} ${staff.last_name || ""}`.trim() || "Staff";
  const initials = fullName.split(" ").map((n) => n[0]).join("").substring(0, 2).toUpperCase() || "ST";
  const viewExtras = (staff.extras as Record<string, unknown>) || {};
  const designation = String(viewExtras.designation || staff.designation || "Staff");
  const viewCategory = String(viewExtras.category || staff.category || "administrative");
  const viewIsSupport = viewCategory === "support";

  const tabs = [
    { id: "basic", label: "Basic Info", icon: User },
    { id: "professional", label: "Professional", icon: GraduationCap },
    { id: "employment", label: "Employment", icon: Briefcase },
    { id: "teaching", label: "Teaching", icon: BookOpen },
    ...(viewIsSupport || isSupport ? [{ id: "duty", label: "Duty", icon: Wrench }] : []),
    { id: "address", label: "Address", icon: MapPin },
    { id: "udise", label: "UDISE+", icon: Landmark },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-4 text-slate-800">
      <Link href={`/school/${slug}/staff`} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="w-4 h-4" />
        Back to Staff
      </Link>

      {/* HEADER */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-semibold text-xl shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 truncate">{fullName}</h1>
              <div className="flex items-center gap-x-3 gap-y-1 mt-1 flex-wrap text-sm">
                <span className="text-indigo-700 font-medium">{designation}</span>
                {staff.employee_id ? <span className="text-slate-500 font-mono">ID {String(staff.employee_id)}</span> : null}
                {viewExtras.is_class_teacher ? (
                  <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                    Class Teacher
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            {isEditing ? (
              <>
                <Button variant="outline" onClick={() => { setIsEditing(false); setSubjectInput(""); }}
                  disabled={updateMutation.isPending} className="border-slate-300 text-slate-700 hover:bg-slate-100">
                  <X className="w-4 h-4 mr-2" />
                  Cancel
                </Button>
                <Button onClick={() => updateMutation.mutate(editForm)} disabled={updateMutation.isPending}
                  className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white">
                  {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Save
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => refetch()} className="gap-2 border-slate-300 text-slate-700 hover:bg-slate-100">
                  <RefreshCw className="w-4 h-4" />
                  Refresh
                </Button>
                {isAdmin && (
                  <Button variant="outline" onClick={startEditing} className="gap-2 border-slate-300 text-slate-700 hover:bg-slate-100">
                    <Edit className="w-4 h-4" />
                    Edit
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Contact and work at a glance */}
        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {staff.phone ? <InfoItem icon={Phone} label="Phone" value={String(staff.phone)} /> : null}
          {staff.email ? <InfoItem icon={Mail} label="Email" value={String(staff.email)} /> : null}
          {viewExtras.department ? <InfoItem icon={Briefcase} label="Department" value={String(viewExtras.department)} /> : null}
          {viewExtras.experience_years ? <InfoItem icon={Calendar} label="Experience" value={`${viewExtras.experience_years} years`} /> : null}
          {viewExtras.employment_type ? <InfoItem icon={FileText} label="Type" value={String(viewExtras.employment_type)} /> : null}
          {viewExtras.subjects ? <InfoItem icon={BookOpen} label="Subjects" value={String(viewExtras.subjects)} /> : null}
        </div>

        {hasLeft && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
            <span>{LEFT[status] || "Left the school"}{staff.resignation_date ? `, last day ${new Date(`${staff.resignation_date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}. The login is off.</span>
            {isAdmin && (
              <Button variant="outline" disabled={statusMutation.isPending} className="border-amber-300 text-amber-900 hover:bg-amber-100"
                onClick={() => { if (confirm(`Is ${fullName} working here again?`)) statusMutation.mutate({ status: "active" }); }}>
                Working here again
              </Button>
            )}
          </div>
        )}
        {leaving && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-sm">
            <p className="text-slate-700">After this {fullName} cannot log in and is no longer a class teacher. The periods stay in the timetable, and show in Substitutes, until you give them to someone else. Salary, attendance and other records are kept.</p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-1"><span className="block text-slate-500">Reason</span>
                <select value={leaving.status} onChange={(e) => setLeaving({ ...leaving, status: e.target.value })} className="h-9 rounded-md border border-slate-300 bg-white px-3">
                  {Object.entries(LEFT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label className="space-y-1"><span className="block text-slate-500">Last working day</span>
                <input type="date" value={leaving.day} max={new Date().toLocaleDateString("en-CA")} onChange={(e) => setLeaving({ ...leaving, day: e.target.value })} className="h-9 rounded-md border border-slate-300 bg-white px-3" />
              </label>
              <Button disabled={!leaving.day || leaving.day > new Date().toLocaleDateString("en-CA") || statusMutation.isPending} className="bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => statusMutation.mutate({ status: leaving.status, resignation_date: leaving.day })}>Mark as left</Button>
              <Button variant="outline" onClick={() => setLeaving(null)}>Cancel</Button>
            </div>
          </div>
        )}
        {isEditing && isAdmin && !leaving && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap justify-end gap-2">
            {!hasLeft && (
              <Button variant="outline" onClick={() => setLeaving({ status: "resigned", day: new Date().toLocaleDateString("en-CA") })}>Has left the school</Button>
            )}
            <Button variant="outline" onClick={() => { if (confirm("Remove this staff member? This is for an entry added by mistake. Somebody who stopped working here: use Has left the school.")) deleteMutation.mutate(); }}
              disabled={deleteMutation.isPending} className="gap-2 text-red-700 hover:text-red-700 border-red-200 hover:bg-red-50">
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Remove staff member
            </Button>
          </div>
        )}
      </div>

      {/* DETAILS: tabs fit the width and wrap, never scroll sideways */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="flex flex-wrap gap-1 p-2 border-b border-slate-200 bg-slate-50" role="tablist">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-auto flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  active ? "bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
      <div className="p-5 md:p-6">
        {/* ===== BASIC INFO ===== */}
        {activeTab === "basic" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-4">
            <EditField label="First Name" value={isEditing ? String(editForm.first_name || "") : String(staff.first_name || "-")} editing={isEditing} onChange={(v) => setField("first_name", v)} />
            <EditField label="Last Name" value={isEditing ? String(editForm.last_name || "") : String(staff.last_name || "-")} editing={isEditing} onChange={(v) => setField("last_name", v)} />
            <EditField label="Date of Birth" value={isEditing ? String(editForm.date_of_birth || "") : String(staff.date_of_birth || "-")} editing={isEditing} onChange={(v) => setField("date_of_birth", v)} type="date" />
            <EditField label="Gender" value={isEditing ? String(editForm.gender || "") : String(staff.gender || "-")} editing={isEditing} onChange={(v) => setField("gender", v)} options={["male", "female", "other"]} />
            <EditField label="Mobile" value={isEditing ? String(editForm.phone || "") : String(staff.phone || "-")} editing={isEditing} onChange={(v) => setField("phone", v)} />
            <EditField label="Email" value={isEditing ? String(editForm.email || "") : String(staff.email || "-")} editing={isEditing} onChange={(v) => setField("email", v)} type="email" />
            <EditField label="Blood Group" value={isEditing ? String(editForm.blood_group || "") : String(staff.blood_group || "-")} editing={isEditing} onChange={(v) => setField("blood_group", v)} options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "unknown"]} />
            <EditField label="Aadhaar" value={isEditing ? String(editForm.aadhaar_number || "") : String(staff.aadhaar_number || "-")} editing={isEditing} onChange={(v) => setField("aadhaar_number", v)} />
            <EditField label="Category" value={isEditing ? String(editForm.category || "") : String(viewCategory || "-")} editing={isEditing} onChange={(v) => setField("category", v)} options={["teaching", "administrative", "support"]} />
            <EditField label="Religion" value={isEditing ? String(editForm.religion || "") : String(viewExtras.religion || "-")} editing={isEditing} onChange={(v) => setField("religion", v)} />
          </div>
        )}

        {/* ===== PROFESSIONAL ===== */}
        {activeTab === "professional" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-4">
            <EditField label="Designation" value={isEditing ? String(editForm.designation || "") : designation} editing={isEditing} onChange={(v) => setField("designation", v)} />
            <EditField label="Qualification" value={isEditing ? String(editForm.qualification || "") : String(viewExtras.qualification || "-")} editing={isEditing} onChange={(v) => setField("qualification", v)} />
            <EditField label="Specialization" value={isEditing ? String(editForm.specialization || "") : String(viewExtras.specialization || "-")} editing={isEditing} onChange={(v) => setField("specialization", v)} />
            <EditField label="Experience (years)" value={isEditing ? String(editForm.experience_years || "") : String(viewExtras.experience_years || "-")} editing={isEditing} onChange={(v) => setField("experience_years", v)} type="number" />
            <EditField label="Previous School/Employer" value={isEditing ? String(editForm.previous_school || "") : String(viewExtras.previous_school || "-")} editing={isEditing} onChange={(v) => setField("previous_school", v)} />
          </div>
        )}

        {/* ===== EMPLOYMENT ===== */}
        {activeTab === "employment" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-4">
            <EditField label="Employee ID" value={isEditing ? String(editForm.employee_id || "") : String(staff.employee_id || "-")} editing={isEditing} onChange={(v) => setField("employee_id", v)} />
            <EditField label="Joining Date" value={isEditing ? String(editForm.join_date || "") : String(viewExtras.join_date || staff.joining_date || "-")} editing={isEditing} onChange={(v) => setField("join_date", v)} type="date" />
            <EditField label="Employment Type" value={isEditing ? String(editForm.employment_type || "") : String(viewExtras.employment_type || "-")} editing={isEditing} onChange={(v) => setField("employment_type", v)} options={["Permanent", "Contract", "Part-time", "Guest"]} />
            <EditField label="Department" value={isEditing ? String(editForm.department || "") : String(viewExtras.department || "-")} editing={isEditing} onChange={(v) => setField("department", v)} />
            <EditField label="Monthly salary" value={isEditing ? String(editForm.salary ?? "") : staff.gross_salary != null ? `₹${Number(staff.gross_salary).toLocaleString("en-IN")}` : "-"} editing={isEditing} onChange={(v) => setField("salary", v)} type="number" />
            <EditField label="PAN Number" value={isEditing ? String(editForm.pan_number || "") : String(viewExtras.pan_number || "-")} editing={isEditing} onChange={(v) => setField("pan_number", v)} />
          </div>
        )}

        {/* ===== TEACHING ===== */}
        {activeTab === "teaching" && (
          <div className="space-y-5">
            {/* 1. MASTER SUBJECTS ADDER */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
              <p className="text-sm font-bold mb-4 flex items-center gap-2 text-emerald-700">
                <BookOpen className="w-4 h-4" /> Subjects Configured for Teacher
              </p>

              {isEditing ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2 min-h-[32px]">
                    {subjectsList.length === 0 && (
                      <p className="text-xs text-slate-500 italic">No subjects added yet.</p>
                    )}
                    {subjectsList.map((s) => (
                      <span key={s} className="inline-flex items-center gap-1.5 text-sm bg-emerald-50 border border-emerald-700/50 text-emerald-700 pl-3 pr-1.5 py-1.5 rounded-lg shadow-sm">
                        {s}
                        <button type="button" onClick={() => removeSubject(s)} className="w-5 h-5 rounded-md hover:bg-red-50 flex items-center justify-center text-emerald-700 hover:text-red-700 transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>

                  <div className="relative max-w-md">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                        <Input
                          value={subjectInput}
                          onChange={(e) => setSubjectInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && subjectInput.trim()) {
                              e.preventDefault();
                              addSubject(subjectInput);
                            }
                          }}
                          placeholder="Search any subject to assign..."
                          className="bg-white border-slate-300 text-foreground pl-9 w-full"
                        />
                      </div>
                      <Button
                        type="button"
                        onClick={() => addSubject(subjectInput)}
                        disabled={!subjectInput.trim()}
                        className="gap-1 bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
                      >
                        <Plus className="w-4 h-4" /> Add
                      </Button>
                    </div>

                    {/* Suggestions Box */}
                    {subjectInput.trim() && displayedSubjectChips.length > 0 && (
                      <div className="absolute z-20 mt-2 w-full bg-white border border-slate-300 rounded-xl shadow-2xl overflow-hidden p-2">
                        <p className="text-[10px] uppercase font-bold text-slate-500 mb-2 px-2 tracking-wider">Suggestions</p>
                        <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                          {displayedSubjectChips.map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => addSubject(s)}
                              className="text-left px-3 py-2 text-sm text-slate-700 hover:bg-indigo-600/20 hover:text-indigo-700 rounded-lg transition-colors flex items-center justify-between group"
                            >
                              {s}
                              <Plus className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {subjectInput.trim() && displayedSubjectChips.length === 0 && !exactMatchExists && (
                      <div className="absolute z-20 mt-2 w-full bg-white border border-slate-300 rounded-xl shadow-2xl p-3 flex justify-between items-center">
                        <span className="text-sm text-slate-700">"{subjectInput}"</span>
                        <Button type="button" size="sm" onClick={() => addSubject(subjectInput)} className="bg-slate-200 hover:bg-slate-300 text-slate-800 h-7 text-xs">
                          Add Custom
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {String(viewExtras.subjects || "")
                    .split(",").map((s) => s.trim()).filter(Boolean)
                    .map((s, i) => (
                      <span key={i} className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-1.5 rounded-lg shadow-sm">
                        {s}
                      </span>
                    ))}
                  {!viewExtras.subjects && <p className="text-sm text-slate-500 italic">No subjects assigned.</p>}
                </div>
              )}
            </div>

            {/* 2. AUTO-SYNC CLASSES TAUGHT */}
            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-5">
              <p className="text-sm font-bold mb-1 flex items-center gap-2 text-indigo-700">
                <Users className="w-4 h-4" /> Classes Currently Teaching
              </p>
              <p className="text-xs text-slate-500 mb-4">
                <CheckCircle2 className="w-3.5 h-3.5 inline mr-1 text-indigo-600" />
                This is automatically updated when you assign this teacher in the Timetable Grid.
              </p>
              
              <div className="flex flex-wrap gap-2">
                {String(viewExtras.classes_taught || "")
                  .split(",").map((c) => c.trim()).filter(Boolean)
                  .map((c, i) => (
                    <span key={i} className="text-sm bg-indigo-50 border border-indigo-200 text-indigo-700 px-3 py-1.5 rounded-lg shadow-sm">
                      {c}
                    </span>
                  ))}
                {!viewExtras.classes_taught && (
                  <p className="text-sm text-slate-500 border border-dashed border-slate-300 px-4 py-2 rounded-lg bg-slate-100">
                    Not assigned to any classes yet
                  </p>
                )}
              </div>
            </div>

            {/* 3. CLASS TEACHER SETUP */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-5">
              <p className="text-sm font-bold mb-4 flex items-center gap-2 text-yellow-700">
                <Star className="w-4 h-4 fill-yellow-500" /> Class Teacher Setup
              </p>
              
              {isEditing ? (
                <div className="space-y-5 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="is_class_teacher"
                      checked={Boolean(editForm.is_class_teacher)}
                      onChange={(e) => {
                        setField("is_class_teacher", e.target.checked);
                        if (!e.target.checked) setField("assigned_class", "");
                      }}
                      className="w-5 h-5 rounded border-slate-300 bg-white text-yellow-600 focus:ring-yellow-500"
                    />
                    <Label htmlFor="is_class_teacher" className="text-sm font-semibold text-slate-800 cursor-pointer">
                      Make this staff member a Class Teacher
                    </Label>
                  </div>
                  
                  {Boolean(editForm.is_class_teacher) && (
                    <div className="max-w-sm ml-8">
                      <Label className="text-xs text-slate-500 uppercase tracking-wider mb-2 block">Assign to Class & Section</Label>
                      
                      <select
                        value={String(editForm.assigned_class || "")}
                        onChange={(e) => setField("assigned_class", e.target.value)}
                        className="w-full bg-white border border-slate-300 text-foreground rounded-lg px-3 py-2.5 outline-none focus:border-yellow-500 shadow-inner"
                      >
                        <option value="">-- Choose Class & Section --</option>
                        {classesData?.map((cls: any) => {
                          if (cls.sections && cls.sections.length > 0) {
                            return (
                              <optgroup key={cls.id} label={`📂 ${cls.name}`} className="bg-slate-100 text-slate-700 font-bold">
                                {cls.sections.map((sec: any) => (
                                  <option key={sec.id} value={sec.name ? `${cls.name} - ${sec.name}` : cls.name} className="text-foreground font-normal bg-white">
                                    ↳ {cls.name} ({sec.name ? `Section ${sec.name}` : "Whole class"})
                                  </option>
                                ))}
                              </optgroup>
                            );
                          } else {
                            return (
                              <option key={cls.id} value={cls.name} className="text-foreground bg-white">
                                {cls.name} (No Sections)
                              </option>
                            );
                          }
                        })}
                      </select>
                      <p className="text-[11px] text-slate-500 mt-2">Pick the exact class and section from the dropdown above.</p>
                    </div>
                  )}
                </div>
              ) : viewExtras.is_class_teacher ? (
                <div className="flex flex-col bg-slate-50 p-4 rounded-xl border border-slate-200 w-max">
                  <span className="text-xs text-slate-500 uppercase tracking-wider mb-1">Assigned To</span>
                  <p className="text-lg font-bold text-yellow-700">
                    {String(viewExtras.assigned_class || "Class not specified")}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-500 italic">Not assigned as a class teacher.</p>
              )}
            </div>
          </div>
        )}

        {/* ===== DUTY (support) ===== */}
        {activeTab === "duty" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-4">
            <EditField label="Shift" value={isEditing ? String(editForm.shift || "") : String(viewExtras.shift || "-")} editing={isEditing} onChange={(v) => setField("shift", v)} options={["Morning", "Afternoon", "Full Day", "Night"]} />
            <EditField label="Duty Area" value={isEditing ? String(editForm.duty_area || "") : String(viewExtras.duty_area || "-")} editing={isEditing} onChange={(v) => setField("duty_area", v)} />
            <div className="sm:col-span-2">
              <EditField label="Reports To" value={isEditing ? String(editForm.reports_to || "") : String(viewExtras.reports_to || "-")} editing={isEditing} onChange={(v) => setField("reports_to", v)} />
            </div>
          </div>
        )}

        {/* ===== UDISE+ ===== */}
        {activeTab === "udise" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-4">
            {UDISE_FIELDS.map((u) => (
              <EditField key={u.key} label={u.label} type={u.type} options={u.options}
                value={isEditing ? String(editForm[u.key] || "") : String(viewExtras[u.key] || "-")}
                editing={isEditing} onChange={(v) => setField(u.key, v)} />
            ))}
            <p className="sm:col-span-2 text-xs text-slate-500">Gender, date of birth, Aadhaar, qualification, joining date and employment type are on the other tabs.</p>
          </div>
        )}

        {/* ===== ADDRESS ===== */}
        {activeTab === "address" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-4">
            <div className="sm:col-span-2">
              <EditField label="Full Address" value={isEditing ? String(editForm.address || "") : String(staffAddress(staff) || "-")} editing={isEditing} onChange={(v) => setField("address", v)} />
            </div>
            <EditField label="City" value={isEditing ? String(editForm.city || "") : String(staff.city || "-")} editing={isEditing} onChange={(v) => setField("city", v)} />
            <EditField label="State" value={isEditing ? String(editForm.state || "") : String(staff.state || "-")} editing={isEditing} onChange={(v) => setField("state", v)} />
            <EditField label="Pincode" value={isEditing ? String(editForm.pincode || "") : String(staff.pincode || "-")} editing={isEditing} onChange={(v) => setField("pincode", v)} />
          </div>
        )}
      </div>
      </div>

      {isAdmin && <StudentDocuments studentId={staffId} base="staff" />}

      {isAdmin && <StaffLoginCard staffId={staffId} defaultEmail={staff.email ? String(staff.email) : ""} />}
    </div>
  );
}

/* ========== SMALL COMPONENTS ========== */

function InfoItem({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">{label}</p>
        <p className="text-sm font-medium text-slate-800 truncate">{value}</p>
      </div>
    </div>
  );
}

function EditField({
  label,
  value,
  editing,
  onChange,
  type = "text",
  options,
  placeholder,
}: {
  label: string;
  value: string;
  editing: boolean;
  onChange: (v: string) => void;
  type?: string;
  options?: string[];
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      {label ? (
        <Label className="text-sm font-medium text-slate-600">{label}</Label>
      ) : null}
      {editing ? (
        options ? (
          <select
            value={value === "-" ? "" : value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-foreground outline-none focus:border-indigo-500"
          >
            <option value="">-- Select --</option>
            {options.map((o) => (
              <option key={o} value={o}>
                {o.charAt(0).toUpperCase() + o.slice(1)}
              </option>
            ))}
          </select>
        ) : (
          <Input
            type={type}
            value={value === "-" ? "" : value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder || `Enter ${label.toLowerCase()}`}
            className="bg-white border-slate-300 text-foreground focus:border-indigo-500"
          />
        )
      ) : (
        <div className="min-h-10 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm break-words">
          {!value || value === "-" ? (
            <span className="text-slate-400">Not added</span>
          ) : (
            // choice fields are stored lower-case ("female", "teaching"): show them capitalised
            <span className="font-medium text-slate-900">{options ? value.charAt(0).toUpperCase() + value.slice(1) : value}</span>
          )}
        </div>
      )}
    </div>
  );
}