"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { classApi, sectionApi, academicYearApi } from "@/lib/api";
import { BookOpen, Users, Loader2, AlertCircle, ChevronDown } from "lucide-react";

// ─── TYPES ────────────────────────────────────────────────────────────────────

interface ClassItem {
  id: string;
  name: string;
  numeric_level?: number;
  class_level?: number;
  total_sections?: number;
  total_students?: number;
}

interface SectionItem {
  id: string;
  name: string;
  max_students: number;
  current_strength: number;
}

interface AcademicYear {
  id: string;
  name: string;
  is_current?: boolean;
  is_active?: boolean;
}

// ─── PROPS ────────────────────────────────────────────────────────────────────

interface ClassSectionSelectorProps {
  selectedClassId: string;
  selectedSectionId: string;
  onClassChange: (classId: string, className: string) => void;
  onSectionChange: (sectionId: string, sectionName: string) => void;
  showStudentCount?: boolean;
}

// ─── COMPONENT ────────────────────────────────────────────────────────────────

export default function ClassSectionSelector({
  selectedClassId,
  selectedSectionId,
  onClassChange,
  onSectionChange,
  showStudentCount = true,
}: ClassSectionSelectorProps) {
  const [selectedClass, setSelectedClass] = useState<ClassItem | null>(null);

  // ── Fetch academic years ──
  const { data: yearsData, isLoading: yearsLoading } = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => academicYearApi.list().then((r) => r.data),
  });

  const academicYears: AcademicYear[] = Array.isArray(yearsData)
    ? yearsData
    : yearsData?.items || [];

  const currentYear =
    academicYears.find((y) => y.is_current || y.is_active) ||
    academicYears[0];

  // ── Fetch classes ──
  const { data: classesData, isPending: classesPending } = useQuery({
    queryKey: ["classes", currentYear?.id],
    queryFn: () => classApi.list(currentYear?.id).then((r) => r.data),
    enabled: !!currentYear?.id,
  });
  // v5: a query waiting on `enabled` is not isLoading, so "No classes" showed before the year arrived
  const classesLoading = yearsLoading || (!!currentYear?.id && classesPending);

  const classes: ClassItem[] = Array.isArray(classesData)
    ? classesData
    : classesData?.items || [];

  const sortedClasses = [...classes].sort((a, b) => {
    const aL = a.numeric_level ?? a.class_level ?? 0;
    const bL = b.numeric_level ?? b.class_level ?? 0;
    return aL - bL;
  });

  // ── Fetch sections for selected class ──
  const { data: sectionsData, isLoading: sectionsLoading } = useQuery({
    queryKey: ["sections", selectedClassId],
    queryFn: () =>
      sectionApi.listByClass(selectedClassId).then((r) => r.data),
    enabled: !!selectedClassId,
  });

  const sections: SectionItem[] = Array.isArray(sectionsData)
    ? sectionsData
    : sectionsData?.items || [];

  // ── Update selectedClass when classes load or ID changes ──
  useEffect(() => {
    if (selectedClassId && sortedClasses.length > 0) {
      const cls = sortedClasses.find((c) => c.id === selectedClassId);
      if (cls) setSelectedClass(cls);
    }
  }, [selectedClassId, sortedClasses]);

  // ── Auto-clear section if class changes ──
  useEffect(() => {
    if (
      selectedSectionId &&
      selectedClassId &&
      sections.length > 0 &&
      !sections.find((s) => s.id === selectedSectionId)
    ) {
      onSectionChange("", "");
    }
  }, [selectedClassId, sections, selectedSectionId, onSectionChange]);

  const hasSections = sections.length > 0;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* ── CLASS DROPDOWN ── */}
        <div>
          <label className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-600" />
            Select Class <span className="text-red-700">*</span>
          </label>
          {classesLoading ? (
            <div className="w-full px-4 py-3 bg-slate-100 border border-slate-300 rounded-xl flex items-center gap-2 text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading classes...
            </div>
          ) : sortedClasses.length === 0 ? (
            <div className="w-full px-4 py-3 bg-yellow-500/10 border border-yellow-500/30 rounded-xl text-yellow-700 text-sm">
              No classes found. Create classes first.
            </div>
          ) : (
            <div className="relative">
              <select
                aria-label="Class"
                value={selectedClassId}
                onChange={(e) => {
                  const cls = sortedClasses.find((c) => c.id === e.target.value);
                  onClassChange(e.target.value, cls?.name || "");
                }}
                className="w-full px-4 py-3 pr-10 bg-white border border-slate-300 rounded-xl text-foreground appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                <option value="">-- Choose Class --</option>
                {sortedClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                    {showStudentCount && cls.total_students !== undefined
                      ? ` (${cls.total_students} students)`
                      : ""}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 pointer-events-none" />
            </div>
          )}
        </div>

        {/* ── SECTION DROPDOWN ── */}
        <div>
          <label className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-700" />
            Select Section
            {selectedClassId && hasSections && (
              <span className="text-xs text-slate-500 font-normal">
                (Optional)
              </span>
            )}
          </label>

          {!selectedClassId ? (
            <div className="w-full px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 text-sm italic">
              Select a class first
            </div>
          ) : sectionsLoading ? (
            <div className="w-full px-4 py-3 bg-slate-100 border border-slate-300 rounded-xl flex items-center gap-2 text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading sections...
            </div>
          ) : !hasSections ? (
            <div className="w-full px-4 py-3 bg-indigo-500/10 border border-indigo-500/30 rounded-xl text-indigo-700 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>No sections — showing all students of this class</span>
            </div>
          ) : (
            <div className="relative">
              <select
                aria-label="Section"
                value={selectedSectionId}
                onChange={(e) => {
                  const sec = sections.find((s) => s.id === e.target.value);
                  onSectionChange(e.target.value, sec?.name || "");
                }}
                className="w-full px-4 py-3 pr-10 bg-white border border-slate-300 rounded-xl text-foreground appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All Sections</option>
                {sections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    Section {sec.name} ({sec.current_strength}/{sec.max_students})
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 pointer-events-none" />
            </div>
          )}
        </div>
      </div>

      {/* ── STATUS BAR ── */}
      {selectedClassId && selectedClass && (
        <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between text-sm">
          <div className="flex items-center gap-4 text-slate-500">
            <span>
              📚 <span className="text-foreground font-semibold">{selectedClass.name}</span>
            </span>
            {hasSections && selectedSectionId && (
              <span>
                📖 Section{" "}
                <span className="text-foreground font-semibold">
                  {sections.find((s) => s.id === selectedSectionId)?.name}
                </span>
              </span>
            )}
            {hasSections && !selectedSectionId && (
              <span className="text-indigo-700">All sections</span>
            )}
            {!hasSections && (
              <span className="text-yellow-700">Direct class (no sections)</span>
            )}
          </div>
          <div className="text-xs text-slate-500">
            {sections.length > 0
              ? `${sections.length} sections available`
              : "No sections in this class"}
          </div>
        </div>
      )}
    </div>
  );
}