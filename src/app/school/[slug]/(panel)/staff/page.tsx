"use client";

import { useState, useMemo, useEffect } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  Users,
  Plus,
  Search,
  Loader2,
  Briefcase,
  Phone,
  Mail,
  ChevronRight,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import api from "@/lib/api";
import { useAuthStore } from "@/store/authStore";

// ═══════════════════════════════════════════════════════════════════════════
// TYPES & HELPERS
// ═══════════════════════════════════════════════════════════════════════════

interface Staff {
  id: string;
  employee_id?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  designation?: string;
  email?: string;
  phone?: string;
  profile_photo_url?: string;
  extras?: Record<string, unknown>;
  [key: string]: unknown;
}

const hasLeft = (s: Staff) => !["active", "on_leave"].includes(String(s.status || "active"));

function extractArray(data: unknown): Array<Record<string, unknown>> {
  if (!data) return [];
  if (Array.isArray(data)) return data as Array<Record<string, unknown>>;
  const r = data as Record<string, unknown>;
  for (const key of ["items", "staff", "users", "results", "data"]) {
    const val = r[key];
    if (Array.isArray(val)) return val as Array<Record<string, unknown>>;
  }
  return [];
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

export default function StaffListPage() {
  const params = useParams();
  const slug = params.slug as string;

  const isAdmin = ["SUPER_ADMIN", "SCHOOL_ADMIN"].includes(useAuthStore((st) => st.user?.role) || "");

  const [search, setSearch] = useState("");

  const { data: staffRaw, isLoading } = useQuery({
    queryKey: ["staff-list", slug],
    queryFn: async () => {
      // At most 200 per page: load every page so big schools see all staff
      const all: any[] = [];
      for (let page = 1; page <= 50; page++) {
        const { data } = await api.get("/staff", { params: { per_page: 200, page } });
        all.push(...extractArray(data));
        if (page >= (data?.total_pages || 1)) break;
      }
      return all;
    },
  });

  const [showLeft, setShowLeft] = useState(false);
  const everyone = useMemo(() => extractArray(staffRaw) as Staff[], [staffRaw]);
  const leftCount = everyone.filter(hasLeft).length;
  const allStaff = useMemo(() => everyone.filter((s) => hasLeft(s) === showLeft), [everyone, showLeft]);

  // Filtering Logic
  const filteredStaff = useMemo(() => {
    return allStaff.filter((s) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        const name = `${s.first_name || ""} ${s.last_name || ""}`.toLowerCase();
        const empId = String(s.employee_id || "").toLowerCase();
        const email = String(s.email || "").toLowerCase();
        const phone = String(s.phone || "").toLowerCase();
        
        // extras me designation ya subject ho sakta hai
        const extras = (s.extras as Record<string, unknown>) || {};
        const desig = String(s.designation || extras.designation || "").toLowerCase();
        
        if (!name.includes(q) && !empId.includes(q) && !email.includes(q) && !phone.includes(q) && !desig.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allStaff, search]);

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground">
            <Users className="w-6 h-6 text-indigo-600" />
            Staff Management
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {showLeft ? "Staff who left" : "Total Staff Members"}: {allStaff.length}
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <Link href={`/school/${slug}/staff/import`} className="flex-1 sm:flex-none">
              <Button variant="outline" className="w-full">Add from a file</Button>
            </Link>
            <Link href={`/school/${slug}/staff/new`} className="flex-1 sm:flex-none">
              <Button className="bg-indigo-600 hover:bg-indigo-700 w-full">
                <Plus className="w-4 h-4 mr-2" /> Add Teacher / Staff
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* SEARCH BAR */}
      <div className="bg-card border border-border rounded-xl p-4 flex items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            aria-label="Search staff"
            placeholder="Search by name, phone, or designation..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 bg-white border-slate-200"
          />
        </div>
        {(leftCount > 0 || showLeft) && (
          <Button variant="outline" className="ml-3" onClick={() => setShowLeft(!showLeft)}>
            {showLeft ? "Working staff" : `Staff who left (${leftCount})`}
          </Button>
        )}
      </div>

      {/* LIST */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          <span className="mt-3 text-muted-foreground text-sm">Loading staff list...</span>
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="border border-dashed border-slate-200 rounded-xl p-12 text-center bg-card">
          <Users className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">
            {everyone.length === 0 ? "No Staff Yet" : "No Results Found"}
          </h3>
          <p className="text-sm text-muted-foreground mb-6">
            {everyone.length === 0
              ? "Start by adding your first teacher or staff member."
              : "Try adjusting your search query."}
          </p>
          {everyone.length === 0 && isAdmin && (
            <Link href={`/school/${slug}/staff/new`}>
              <Button className="gap-2 bg-indigo-600 hover:bg-indigo-700">
                <Plus className="w-4 h-4" />
                Add First Teacher
              </Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredStaff.map((staff) => (
            <StaffCard
              key={staff.id}
              staff={staff}
              href={`/school/${slug}/staff/${staff.id}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

function StaffCard({
  staff,
  href,
}: {
  staff: Staff;
  href: string;
}) {
  // Extracting data safely
  const extras = (staff.extras as Record<string, unknown>) || {};
  const firstName = staff.first_name || "";
  const lastName = staff.last_name && staff.last_name !== "." ? staff.last_name : "";
  const fullName = `${firstName} ${lastName}`.trim() || "Unknown";
  
  const initials = fullName.substring(0, 2).toUpperCase();
  const designation = String(staff.designation || extras.designation || (staff.staff_type === "teaching" ? "Teacher" : "Staff"));
  const subject = String(extras.subjects || "");

  return (
    <Link
      href={href}
      className="block bg-card border border-border rounded-xl p-5 focus-visible:outline-2 focus-visible:outline-indigo-500 hover:border-indigo-500/50 hover:shadow-lg transition-all group"
    >
      {/* Header */}
      <div className="flex items-start gap-4 mb-4">
        {staff.profile_photo_url ? (
          <img
            src={staff.profile_photo_url}
            alt={fullName}
            loading="lazy"
            className="w-14 h-14 rounded-full object-cover border-2 border-indigo-500/30"
          />
        ) : (
          <div className="w-14 h-14 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-lg shrink-0">
            {initials}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <h4 className="font-semibold text-foreground text-base truncate group-hover:text-indigo-700 transition-colors">
            {fullName}
          </h4>
          {staff.employee_id && (
            <p className="text-xs text-muted-foreground mt-0.5 break-all">
              ID: {String(staff.employee_id)}
            </p>
          )}
          <div className="mt-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-700 border border-indigo-500/20">
              <Briefcase className="w-3 h-3" />
              {designation}
            </span>
          </div>
        </div>
      </div>

      {/* Details */}
      <div className="space-y-2 pt-3 border-t border-border">
        {subject && (
          <div className="flex items-center gap-2 text-sm">
            <BookOpen className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-xs">
              <span className="text-muted-foreground">Subject:</span>{" "}
              <span className="text-foreground font-medium">{subject}</span>
            </span>
          </div>
        )}

        {staff.phone && (
          <div className="flex items-center gap-2 text-sm">
            <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-slate-700 text-xs">{String(staff.phone)}</span>
          </div>
        )}
        
        {staff.email && (
          <div className="flex items-center gap-2 text-sm">
            <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-slate-700 text-xs truncate">{String(staff.email)}</span>
          </div>
        )}
      </div>

      {/* View arrow */}
      <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
        <span className="text-xs text-muted-foreground group-hover:text-indigo-700 transition-colors">View Profile</span>
        <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-indigo-700 transition-colors" />
      </div>
    </Link>
  );
}