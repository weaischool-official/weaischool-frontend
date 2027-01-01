"use client";

import { API_BASE_URL, authFetch } from "@/lib/api";
import { authStorage } from "@/lib/authStorage";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import {
  Calendar,
  Users,
  Check,
  X,
  Clock,
  UserCheck,
  Loader2,
  Save,
  BarChart3,
  Search,
  Sparkles,
  Settings,
  GraduationCap,
  Briefcase,
  CreditCard,
  Hand,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import TodaySections from "./TodaySections";
import { useAuthStore } from "@/store/authStore";
import { Figures } from "@/components/shared/Figures";

const API_BASE = API_BASE_URL;

// "leave" is excused (students) / on_leave (staff) in the database; other saved values (e.g. half_day) pass through
type AttendanceStatus = string;
type RoleType = "students" | "teachers" | "staff";
type Meta = { remarks?: string | null; check_in_time?: string | null; check_out_time?: string | null; by_card?: boolean; on_leave?: boolean };

const fromDb = (s: string) => {
  const v = String(s || "").toLowerCase().replace(/^.*\./, "");
  return v === "excused" || v === "on_leave" ? "leave" : v;
};
const toDb = (s: string, role: RoleType) => (s === "leave" ? (role === "students" ? "excused" : "on_leave") : s);

// School day = India date, whatever the viewer's computer clock zone is
function localToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

// Helpers
function getAuthHeaders(tenantId: string): Record<string, string> {
  const token = typeof window !== "undefined" ? authStorage.getItem("access_token") : "";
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

function extractArray(data: unknown): Array<Record<string, unknown>> {
  if (!data) return [];
  if (Array.isArray(data)) return data as Array<Record<string, unknown>>;
  const r = data as Record<string, unknown>;
  for (const key of ["items", "classes", "sections", "students", "staff", "results", "data"]) {
    const val = r[key];
    if (Array.isArray(val)) return val as Array<Record<string, unknown>>;
  }
  if (r.data && typeof r.data === "object") {
    const d = r.data as Record<string, unknown>;
    for (const key of ["items", "classes", "sections", "students", "staff"]) {
      const val = d[key];
      if (Array.isArray(val)) return val as Array<Record<string, unknown>>;
    }
  }
  return [];
}

export default function AttendancePage() {
  const params = useParams();
  const slug = params.slug as string;

  // The server gives today's list to the school admin only, like the reports
  const isAdmin = useAuthStore((s) => s.user?.role) !== "NON_TEACHING_STAFF";
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState("");
  const [activeRole, setActiveRole] = useState<RoleType>("students");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [selectedDate, setSelectedDate] = useState(localToday());
  const [search, setSearch] = useState("");
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>({});
  const [meta, setMeta] = useState<Record<string, Meta>>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTenantId(findTenantId(slug));
  }, [slug]);

  // Manual / card-reader mode (Attendance Settings)
  const { data: modeSettings } = useQuery({
    queryKey: ["attendance-mode", tenantId],
    queryFn: async () => {
      const res = await authFetch(`${API_BASE}/devices/settings`, { headers: getAuthHeaders(tenantId) });
      return res.ok ? await res.json() : null;
    },
    enabled: !!tenantId,
  });
  const cardOn = activeRole === "students" ? modeSettings?.student_mode === "device" : modeSettings?.staff_mode === "device";

  // Fetch classes (only for students)
  const { data: classesData } = useQuery({
    queryKey: ["classes", tenantId],
    queryFn: async () => {
      const res = await authFetch(`${API_BASE}/classes/`, { headers: getAuthHeaders(tenantId) });
      if (!res.ok) return { items: [] };
      return await res.json();
    },
    enabled: !!tenantId && activeRole === "students",
  });

  const classes = useMemo(() => extractArray(classesData), [classesData]);

  // Fetch sections
  const { data: sectionsData } = useQuery({
    queryKey: ["sections", tenantId, selectedClassId],
    queryFn: async () => {
      const res = await authFetch(`${API_BASE}/classes/${selectedClassId}/sections`, {
        headers: getAuthHeaders(tenantId),
      });
      if (!res.ok) return { sections: [] };
      return await res.json();
    },
    enabled: !!tenantId && !!selectedClassId,
  });

  const sections = useMemo(() => extractArray(sectionsData), [sectionsData]);

  // Fetch people based on active role
  const { data: peopleData, isLoading: peopleLoading } = useQuery({
    queryKey: ["attendance-people", tenantId, activeRole, selectedSectionId],
    queryFn: async () => {
      let url = "";
      if (activeRole === "students") {
        if (!selectedSectionId) return { items: [] };
        url = `${API_BASE}/students/?per_page=100&section_id=${selectedSectionId}`; // API max 100 per page; a section is smaller
      } else {
        // Teachers or Staff
        url = `${API_BASE}/staff/?per_page=200`;
      }
      const res = await authFetch(url, { headers: getAuthHeaders(tenantId) });
      if (!res.ok) return { items: [] };
      return await res.json();
    },
    enabled: !!tenantId && (activeRole === "students" ? !!selectedSectionId : true),
  });

  const allPeople = useMemo(() => {
    const arr = extractArray(peopleData);
    if (activeRole === "teachers") {
      return arr.filter((p: any) => {
        const category = p?.extras?.category;
        return category === "teaching" || (!category && p.staff_type === "teaching") || p.role === "teacher" || p.role === "principal";
      });
    } else if (activeRole === "staff") {
      return arr.filter((p: any) => {
        const category = p?.extras?.category;
        return category === "support" || category === "administrative" || (!category && !!p.staff_type && p.staff_type !== "teaching");
      });
    }
    return arr;
  }, [peopleData, activeRole]);

  // Filter by search
  const filteredPeople = useMemo(() => {
    if (!search.trim()) return allPeople;
    const q = search.toLowerCase();
    return allPeople.filter((s: any) => {
      const name = `${s.first_name || ""} ${s.last_name || ""}`.toLowerCase();
      const id = (s.employee_id || s.admission_number || "").toLowerCase();
      return name.includes(q) || id.includes(q);
    });
  }, [allPeople, search]);

  // Stats
  const stats = useMemo(() => {
    const total = allPeople.length;
    let present = 0, absent = 0, late = 0, leave = 0;
    allPeople.forEach((s: any) => {
      const status = attendance[s.id];
      if (status === "present") present++;
      else if (status === "absent") absent++;
      else if (status === "late") late++;
      else if (status === "leave") leave++;
    });
    const marked = present + absent + late + leave;
    return { total, present, absent, late, leave, marked, percentage: total > 0 ? Math.round((present / total) * 100) : 0 };
  }, [allPeople, attendance]);

  const markAttendance = useCallback((id: string, status: AttendanceStatus) => {
    setAttendance((prev) => ({ ...prev, [id]: status }));
    setHasChanges(true);
  }, []);

  const markAllPresent = () => {
    const newAtt: Record<string, AttendanceStatus> = {};
    allPeople.forEach((p: any) => { newAtt[p.id] = meta[p.id]?.on_leave ? "leave" : "present"; });
    setAttendance(newAtt);
    setHasChanges(true);
    const away = Object.values(newAtt).filter((s) => s === "leave").length;
    toast.success(`Marked ${allPeople.length - away} as Present${away ? `, ${away} on leave` : ""}`);
  };

  // Saved attendance for this class/date (or all staff for this date)
  const savedKey = ["attendance-saved", tenantId, activeRole, selectedSectionId, selectedDate];
  const { data: saved } = useQuery({
    queryKey: savedKey,
    queryFn: async () => {
      if (activeRole === "students") {
        const res = await authFetch(
          `${API_BASE}/attendance/section/${selectedSectionId}?attendance_date=${selectedDate}`,
          { headers: getAuthHeaders(tenantId) }
        );
        const body = res.ok ? await res.json() : {};
        const away = new Set<string>((body.on_leave || []).map(String)); // approved leave on this day
        const rows = (body.records || []).map((r: any) => ({
          id: String(r.student_id), status: r.status, remarks: r.remarks, on_leave: away.has(String(r.student_id)),
          by_card: String(r.marked_by_mode || "").toLowerCase().includes("device"),
        }));
        const marked = new Set(rows.map((r: any) => r.id));
        return [...rows, ...[...away].filter((id) => !marked.has(id)).map((id) => ({ id, status: "excused", on_leave: true }))];
      }
      const res = await authFetch(`${API_BASE}/staff-attendance/?attendance_date=${selectedDate}&per_page=200`, {
        headers: getAuthHeaders(tenantId),
      });
      const body = res.ok ? await res.json() : {};
      return (body.items || []).map((r: any) => ({
        id: String(r.staff_id), status: r.status, remarks: r.remarks,
        check_in_time: r.check_in_time, check_out_time: r.check_out_time,
        by_card: /^(Card tap|Auto:)/.test(String(r.remarks || "")),
      }));
    },
    enabled: !!tenantId && (activeRole === "students" ? !!selectedSectionId : true),
  });

  useEffect(() => {
    const att: Record<string, AttendanceStatus> = {};
    const m: Record<string, Meta> = {};
    (saved || []).forEach((r: any) => {
      att[r.id] = fromDb(r.status);
      m[r.id] = { remarks: r.remarks, check_in_time: r.check_in_time, check_out_time: r.check_out_time, by_card: r.by_card, on_leave: r.on_leave };
    });
    setAttendance(att);
    setMeta(m);
    setHasChanges(false);
  }, [saved]);

  const mayLeave = () => !hasChanges || confirm("Leave without saving the marks?");

  const saveAttendance = async () => {
    const ids = allPeople.map((p: any) => String(p.id)).filter((id) => attendance[id] && attendance[id] !== "unmarked");
    if (ids.length === 0) {
      toast.error("Mark at least one person first");
      return;
    }
    // Sunday is a day off; the admin can still say the school was open
    const open_sunday = new Date(`${selectedDate}T00:00:00`).getDay() === 0;
    if (open_sunday && !confirm("This is a Sunday. Was the school open on this day?")) return;
    setSaving(true);
    try {
      const url = activeRole === "students" ? `${API_BASE}/attendance/bulk-mark` : `${API_BASE}/staff-attendance/bulk-mark`;
      const body = activeRole === "students"
        ? {
            section_id: selectedSectionId,
            attendance_date: selectedDate,
            open_sunday,
            records: ids.map((id) => ({ student_id: id, status: toDb(attendance[id], activeRole), remarks: meta[id]?.remarks || null })),
          }
        : {
            attendance_date: selectedDate,
            open_sunday,
            records: ids.map((id) => ({
              staff_id: id, status: toDb(attendance[id], activeRole), remarks: meta[id]?.remarks || null,
              check_in_time: meta[id]?.check_in_time || null, check_out_time: meta[id]?.check_out_time || null,
            })),
          };
      const res = await authFetch(url, { method: "POST", headers: getAuthHeaders(tenantId), body: JSON.stringify(body) });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = Array.isArray(err?.detail) ? err.detail[0]?.msg : err?.detail || err?.error?.message;
        throw new Error(msg || "Could not save attendance");
      }
      toast.success(`Attendance saved for ${ids.length} ${activeRole === "students" ? "students" : "people"}`);
      setHasChanges(false);
      queryClient.invalidateQueries({ queryKey: savedKey });
    } catch (e: any) {
      toast.error(e?.message || "Could not save attendance");
    } finally {
      setSaving(false);
    }
  };

  const enabledRoles: RoleType[] = ["students", "teachers", "staff"];

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Calendar className="w-6 h-6 text-indigo-700" />
            Attendance
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Mark daily attendance for students, teachers and staff
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/school/${slug}/attendance/reports`}>
            <Button variant="outline" className="gap-2">
              <BarChart3 className="w-4 h-4" />
              Reports
            </Button>
          </Link>
          {isAdmin && <Link href={`/school/${slug}/attendance/settings`}>
            <Button variant="outline" className="gap-2">
              <Settings className="w-4 h-4" />
              Settings
            </Button>
          </Link>}
        </div>
      </div>

      {/* ROLE TABS */}
      <div className="border-b border-border">
        <div className="flex gap-0 overflow-x-auto">
          {enabledRoles.map((role) => {
            const isActive = activeRole === role;
            const icons: Record<RoleType, React.ElementType> = {
              students: GraduationCap,
              teachers: Users,
              staff: Briefcase,
            };
            const Icon = icons[role];
            const labels: Record<RoleType, string> = {
              students: "Students",
              teachers: "Teachers",
              staff: "Staff",
            };
            return (
              <button
                key={role}
                onClick={() => {
                  if (isActive || !mayLeave()) return;
                  setActiveRole(role);
                  setSelectedClassId("");
                  setSelectedSectionId("");
                  setAttendance({});
                  setMeta({});
                }}
                className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-all
                  ${isActive ? "border-indigo-500 text-indigo-700" : "border-transparent text-muted-foreground hover:text-foreground hover:border-slate-300"}`}
              >
                <Icon className="w-4 h-4" />
                {labels[role]}
              </button>
            );
          })}
        </div>
      </div>

      {/* MODE */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {cardOn ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 border border-indigo-200 rounded-full text-xs text-indigo-700">
            <CreditCard className="w-3 h-3" /> Card reader ON · manual marking also works
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-50 border border-slate-200 rounded-full text-xs text-slate-700">
            <Hand className="w-3 h-3" /> Manual marking
          </span>
        )}
        {isAdmin && <Link href={`/school/${slug}/attendance/settings`} className="text-xs text-indigo-700 hover:underline">
          Change in Settings
        </Link>}
      </div>

      {/* SELECTORS */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {activeRole === "students" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="att-3">Class</Label>
                <select id="att-3"
                  value={selectedClassId}
                  onChange={(e) => {
                    if (!mayLeave()) return;
                    setSelectedClassId(e.target.value);
                    setSelectedSectionId("");
                  }}
                  className="flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">-- Select Class --</option>
                  {classes.map((c: any) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="att-2">Section</Label>
                <select id="att-2"
                  value={selectedSectionId}
                  onChange={(e) => { if (mayLeave()) setSelectedSectionId(e.target.value); }}
                  disabled={!selectedClassId}
                  className="flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
                >
                  <option value="">
                    {!selectedClassId ? "Select class first" : "-- Select Section --"}
                  </option>
                  {sections.map((s: any) => (
                    <option key={s.id} value={s.id}>{s.name ? `Section ${s.name}` : "Whole class"}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div className={`space-y-1.5 ${activeRole !== "students" ? "md:col-span-3" : ""}`}>
            <Label htmlFor="att-1">Date</Label>
            <Input id="att-1"
              type="date"
              value={selectedDate}
              max={localToday()}
              onChange={(e) => { if (e.target.value && mayLeave()) setSelectedDate(e.target.value); }}
            />
          </div>
        </div>
      </div>

      {isAdmin && activeRole === "students" && selectedClassId && selectedDate === localToday() && (
        <button type="button" className="text-sm text-indigo-700 hover:underline"
          onClick={() => {
            if (!mayLeave()) return;
            setSelectedClassId("");
            setSelectedSectionId("");
          }}>
          ← All sections today
        </button>
      )}

      {/* If students but no section selected */}
      {isAdmin && activeRole === "students" && !selectedClassId && selectedDate === localToday() ? (
        <TodaySections tenantId={tenantId} onOpen={(classId, sectionId) => { setSelectedClassId(classId); setSelectedSectionId(sectionId); }} />
      ) : activeRole === "students" && !selectedSectionId ? (
        <div className="border border-dashed border-border rounded-xl p-12 text-center">
          <Calendar className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">Select Class & Section</h3>
          <p className="text-sm text-muted-foreground">Choose a class and section above to load students</p>
        </div>
      ) : peopleLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      ) : allPeople.length === 0 ? (
        <div className="border border-dashed border-border rounded-xl p-12 text-center">
          <Users className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">
            No {activeRole === "students" ? "Students" : activeRole === "teachers" ? "Teachers" : "Staff"} Found
          </h3>
        </div>
      ) : (
        <>
          {/* STATS */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <StatBox label="Total" value={stats.total} color="blue" />
            <StatBox label="Present" value={stats.present} color="green" />
            <StatBox label="Absent" value={stats.absent} color="red" />
            <StatBox label="Late" value={stats.late} color="yellow" />
            <StatBox label="Leave" value={stats.leave} color="blue" />
          </div>

          {/* ACTIONS */}
          <div className="bg-card border border-border rounded-xl p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, ID..."
                aria-label="Search by name or ID"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button onClick={markAllPresent} variant="outline" className="gap-2 text-green-700 border-green-500/30 hover:bg-green-500/10">
              <Sparkles className="w-4 h-4" />
              Mark All Present
            </Button>
            <Button onClick={saveAttendance} disabled={!hasChanges || saving} className="gap-2 bg-indigo-600 hover:bg-indigo-700">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save
            </Button>
          </div>

          {/* PEOPLE LIST */}
          <div className="space-y-2">
            {filteredPeople.length === 0 && <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No one matches this search.</p>}
            {filteredPeople.map((person: any) => (
              <PersonRow
                key={person.id}
                person={person}
                status={attendance[person.id] || "unmarked"}
                meta={meta[person.id]}
                onMark={(s) => markAttendance(person.id, s)}
                role={activeRole}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function StatBox({ label, value, color }: { label: string; value: number; color: string }) {
  const colors: Record<string, string> = {
    blue: "bg-white border-slate-200 text-indigo-700",
    green: "bg-white border-slate-200 text-green-700",
    red: "bg-white border-slate-200 text-red-700",
    yellow: "bg-white border-slate-200 text-yellow-700",
  };
  return (
    <div className={`${colors[color]} border rounded-xl p-4`}>
      <p className="text-xs opacity-80">{label}</p>
      <p className="text-2xl font-bold mt-0.5"><Figures value={value} /></p>
    </div>
  );
}

function PersonRow({
  person,
  status,
  onMark,
  role,
  meta,
}: {
  person: any;
  status: AttendanceStatus;
  meta?: Meta;
  onMark: (s: AttendanceStatus) => void;
  role: RoleType;
}) {
  const fullName = `${person.first_name || ""} ${person.last_name || ""}`.trim();
  const initials = fullName.split(" ").map((n) => n[0]).join("").substring(0, 2).toUpperCase();
  const idField = role === "students" ? person.admission_number : person.employee_id;

  return (
    <div className="bg-card border border-border rounded-xl p-3 flex items-center gap-4">
      <div className="w-11 h-11 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
        {initials}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold truncate">{fullName}</p>
        <p className="text-xs text-muted-foreground truncate">
          {idField || "No ID"}
          {person.designation && ` · ${person.designation}`}
        </p>
        {meta?.on_leave && <p className="text-xs text-indigo-700 mt-0.5">Approved leave on this day</p>}
        {meta?.by_card && (
          <p className="text-xs text-indigo-700 inline-flex items-center gap-1 mt-0.5">
            <CreditCard className="w-3 h-3" />
            {meta.check_in_time ? `In ${meta.check_in_time}${meta.check_out_time ? ` · Out ${meta.check_out_time}` : ""}` : meta.remarks}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        {[
          { s: "present" as const, label: "Present", icon: Check, color: "green" },
          { s: "absent" as const, label: "Absent", icon: X, color: "red" },
          { s: "late" as const, label: "Late", icon: Clock, color: "yellow" },
          { s: "leave" as const, label: "On leave", icon: UserCheck, color: "blue" },
        ].map(({ s, label, icon: Icon, color }) => {
          const activeColors: Record<string, string> = {
            green: "bg-green-500 border-green-400 text-white",
            red: "bg-red-500 border-red-400 text-white",
            yellow: "bg-yellow-500 border-yellow-400 text-white",
            blue: "bg-indigo-500 border-indigo-400 text-white",
          };
          const hoverColors: Record<string, string> = {
            green: "hover:bg-green-500/10 hover:border-green-500/40 hover:text-green-700",
            red: "hover:bg-red-500/10 hover:border-red-500/40 hover:text-red-700",
            yellow: "hover:bg-yellow-500/10 hover:border-yellow-500/40 hover:text-yellow-700",
            blue: "hover:bg-indigo-500/10 hover:border-indigo-500/40 hover:text-indigo-700",
          };
          return (
            <button
              key={s}
              type="button"
              aria-label={`${label}: ${fullName}`}
              title={label}
              aria-pressed={status === s}
              onClick={() => onMark(s)}
              className={`w-10 h-10 rounded-lg border transition-all flex items-center justify-center
                ${status === s ? activeColors[color] + " shadow-lg scale-105" : "border-border text-muted-foreground " + hoverColors[color]}`}
            >
              <Icon className="w-5 h-5" />
            </button>
          );
        })}
      </div>
    </div>
  );
}