"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useParams } from "next/navigation";
import {
  Calendar,
  Clock,
  Users,
  BookOpen,
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
  Save,
  X,
  AlertCircle,
  GripVertical,
  Check,
  Settings,
  Copy,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import {
  classApi,
  academicYearApi,
  sectionApi,
} from "@/lib/api";
import api from "@/lib/api";

// ═══════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════

interface ClassItem {
  id: string;
  name: string;
  numeric_level?: number;
  class_level?: number;
  academic_year_id: string;
  total_sections?: number;
}

interface AcademicYear {
  id: string;
  name: string;
  is_current?: boolean;
  is_active?: boolean;
}

interface SectionItem {
  id: string;
  name: string;
  max_students: number;
  current_strength: number;
}

const hasLeft = (s: StaffMember) => !["active", "on_leave"].includes(String(s.status || "active"));

interface StaffMember {
  id: string;
  first_name?: string;
  last_name?: string;
  designation?: string;
  employee_id?: string;
  email?: string;
  phone?: string;
  extras?: Record<string, unknown>;
  [key: string]: unknown;
}

interface SubjectConfig {
  name: string;
  periodsPerWeek: number;
  color: string;
  colorIndex: number;
  teacherId: string;
  teacherName: string;
}

interface GridCell {
  subject: string;
  teacherId: string;
  teacherName: string;
  color: string;
}

interface TimetableEntry {
  day_of_week: number;
  period_number: number;
  subject_name: string;
  teacher_id?: string | null;
  teacher_name?: string | null;
  start_time?: string | null;
  end_time?: string | null;
}

interface PeriodConfig {
  startTime: string;
  endTime: string;
  isBreak: boolean;
  label: string;
}

// ═══════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MAX_PERIODS = 12; // a day, as in the automatic timetable
const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Pre-defined common subjects for suggestions
const COMMON_SUBJECTS = [
  "Mathematics", "English", "Hindi", "Science", "Physics", "Chemistry", 
  "Biology", "Social Science", "History", "Geography", "Civics", "Economics", 
  "Computer Science", "Information Technology", "Physical Education", 
  "Art", "Music", "Sanskrit", "Marathi", "Gujarati", "Accountancy", 
  "Business Studies", "Environmental Studies", "General Knowledge"
];

// Darker premium colors for subject chips
const SUBJECT_COLORS = [
  { bg: "bg-blue-600", text: "text-foreground", light: "bg-blue-50", border: "border-blue-500" },
  { bg: "bg-purple-600", text: "text-foreground", light: "bg-purple-50", border: "border-purple-500" },
  { bg: "bg-green-600", text: "text-foreground", light: "bg-green-50", border: "border-green-500" },
  { bg: "bg-yellow-600", text: "text-foreground", light: "bg-yellow-50", border: "border-yellow-500" },
  { bg: "bg-red-600", text: "text-foreground", light: "bg-red-50", border: "border-red-500" },
  { bg: "bg-pink-600", text: "text-foreground", light: "bg-pink-50", border: "border-pink-500" },
  { bg: "bg-indigo-600", text: "text-foreground", light: "bg-indigo-50", border: "border-indigo-500" },
  { bg: "bg-teal-600", text: "text-foreground", light: "bg-teal-50", border: "border-teal-500" },
  { bg: "bg-orange-600", text: "text-foreground", light: "bg-orange-50", border: "border-orange-500" },
  { bg: "bg-cyan-600", text: "text-foreground", light: "bg-cyan-50", border: "border-cyan-500" },
  { bg: "bg-emerald-600", text: "text-foreground", light: "bg-emerald-50", border: "emerald-500" },
  { bg: "bg-rose-600", text: "text-foreground", light: "bg-rose-50", border: "border-rose-500" },
];

// ═══════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════

function asItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && "items" in data) {
    const items = (data as { items?: T[] }).items;
    if (Array.isArray(items)) return items;
  }
  return [];
}

function extractArray(data: unknown): Array<Record<string, unknown>> {
  if (!data) return [];
  if (Array.isArray(data)) return data as Array<Record<string, unknown>>;
  const r = data as Record<string, unknown>;
  for (const key of ["items", "staff", "users", "results", "data", "entries", "slots", "timetable", "schedule"]) {
    const val = r[key];
    if (Array.isArray(val)) return val as Array<Record<string, unknown>>;
  }
  return [];
}

function getStaffName(s: StaffMember): string {
  const first = s.first_name || "";
  const last = s.last_name && s.last_name !== "." ? s.last_name : "";
  return `${first} ${last}`.trim() || "Unknown";
}

function getStaffSubjects(s: StaffMember): string {
  const extras = (s.extras as Record<string, unknown>) || {};
  const sub = extras.subjects;
  if (Array.isArray(sub)) return sub.join(", ");
  if (typeof sub === "string") return sub;
  return "";
}

function emptyGrid(periodsCount: number): (GridCell | null)[][] {
  return Array.from({ length: DAYS.length }, () =>
    Array.from({ length: periodsCount }, () => null)
  );
}

// ═══════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════

export default function TimetablePage() {
  const queryClient = useQueryClient();
  const params = useParams();
  const slug = (params?.slug as string) || "school";
  const BASE_STORAGE_KEY = `timetable_periods_${slug}`;

  // ── Core State ──
  const [activeTab, setActiveTab] = useState(1);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedSectionId, setSelectedSectionId] = useState("");

  // ── Dynamic Grid & Periods Configuration ──
  const [numPeriods, setNumPeriods] = useState(8);
  const activePeriods = useMemo(() => Array.from({ length: numPeriods }, (_, i) => i + 1), [numPeriods]);
  const totalSlots = DAYS.length * numPeriods;

  const [showPeriodConfig, setShowPeriodConfig] = useState(false);
  const [periodConfigs, setPeriodConfigs] = useState<Record<number, PeriodConfig>>({});
  
  // States for Copying Timings to other Classes
  const [isCopyingTimings, setIsCopyingTimings] = useState(false);
  const [targetClasses, setTargetClasses] = useState<string[]>([]);

  // ── Tab 1: Subjects ──
  const [subjects, setSubjects] = useState<SubjectConfig[]>([]);
  const [newSubjName, setNewSubjName] = useState("");
  const [newSubjPeriods, setNewSubjPeriods] = useState(6);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // ── Tab 3: Grid ──
  const [grid, setGrid] = useState<(GridCell | null)[][]>(emptyGrid(8));
  const [activeCellPicker, setActiveCellPicker] = useState<string | null>(null);
  const [draggedSubject, setDraggedSubject] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const mayLeave = () => !dirty || window.confirm("Leave without saving this timetable?");

  // ═══════════════════════════════════════════════════════
  // DATA FETCHING 
  // ═══════════════════════════════════════════════════════

  // Load period configs dynamically based on selected class
  useEffect(() => {
    if (!selectedClassId) {
      setPeriodConfigs({});
      return;
    }
    const saved = localStorage.getItem(`${BASE_STORAGE_KEY}_${selectedClassId}`);
    if (saved) {
      try {
        setPeriodConfigs(JSON.parse(saved));
      } catch (e) {
        setPeriodConfigs({});
      }
    } else {
      setPeriodConfigs({});
    }
  }, [selectedClassId, BASE_STORAGE_KEY]);

  // What the server keeps: period -> start / end, and the breaks of the class.
  const periodTimes = () => Object.fromEntries(
    activePeriods.filter((p) => !periodConfigs[p]?.isBreak)
      .map((p) => [p, { start: periodConfigs[p]?.startTime || null, end: periodConfigs[p]?.endTime || null }])
  );

  const breaks = () => Object.fromEntries(
    activePeriods.filter((p) => periodConfigs[p]?.isBreak)
      .map((p) => [p, { start: periodConfigs[p].startTime || null, end: periodConfigs[p].endTime || null, label: (periodConfigs[p].label || "").slice(0, 40) }])
  );

  const updatePeriodConfig = (p: number, field: keyof PeriodConfig, val: any) => {
    setDirty(true);
    setPeriodConfigs(prev => {
      const next = { ...prev, [p]: { ...(prev[p] || {}), [field]: val } };
      if (selectedClassId) {
        localStorage.setItem(`${BASE_STORAGE_KEY}_${selectedClassId}`, JSON.stringify(next));
      }
      return next;
    });

    if (field === "isBreak" && val === true) {
      setGrid(prev => {
        const next = prev.map(r => [...r]);
        for (let d = 0; d < DAYS.length; d++) {
          next[d][p - 1] = null;
        }
        return next;
      });
    }
  };

  const handleCopyTimings = async () => {
    if (targetClasses.length === 0) {
      toast.error("Please select at least one class to copy to.");
      return;
    }
    
    try {
      await api.put("/timetable/period-times", { class_ids: targetClasses, period_times: periodTimes(), breaks: breaks() });
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Could not copy the timings. Please try again.");
      return;
    }
    targetClasses.forEach(clsId => {
      localStorage.setItem(`${BASE_STORAGE_KEY}_${clsId}`, JSON.stringify(periodConfigs));
    });
    
    toast.success(`Timings and breaks successfully copied to ${targetClasses.length} class(es)!`);
    setIsCopyingTimings(false);
    setTargetClasses([]);
  };

  // 1. Academic Years
  const { data: yearsData, isLoading: yearsLoading } = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => academicYearApi.list().then((r) => r.data),
  });
  const academicYears = asItems<AcademicYear>(yearsData);
  const currentYear = academicYears.find((y) => y.is_current || y.is_active) || academicYears[0];

  // 2. Classes
  const { data: classesData, isPending: classesPending, refetch: refetchClasses } = useQuery({
    queryKey: ["classes", currentYear?.id],
    queryFn: () => classApi.list(currentYear?.id).then((r) => r.data),
    enabled: !!currentYear?.id,
  });
  // v5: a query waiting on `enabled` is not isLoading, so "No classes" showed before the year arrived
  const classesLoading = yearsLoading || (!!currentYear?.id && classesPending);
  const classes = useMemo(() => {
    const c = asItems<ClassItem>(classesData);
    return [...c].sort((a, b) => (a.numeric_level ?? a.class_level ?? 0) - (b.numeric_level ?? b.class_level ?? 0));
  }, [classesData]);

  // 3. Sections
  const { data: sectionsData, isLoading: sectionsLoading } = useQuery({
    queryKey: ["sections", selectedClassId],
    queryFn: () => sectionApi.listByClass(selectedClassId).then((r) => r.data),
    enabled: !!selectedClassId,
  });
  const sections = asItems<SectionItem>(sectionsData);

  // SMART LOGIC: If a class has no sections, we don't block the UI
  const hasSelection = !!selectedClassId && !sectionsLoading && (!!selectedSectionId || sections.length === 0);

  // 4. Staff 
  const { data: staffRaw, isLoading: staffLoading } = useQuery({
    queryKey: ["staff-list", "timetable"],
    queryFn: async () => {
      // At most 200 per page: load every page
      const all: any[] = [];
      for (let page = 1; page <= 50; page++) {
        const { data } = await api.get("/staff", { params: { per_page: 200, page } });
        all.push(...extractArray(data));
        if (page >= (data?.total_pages || 1)) break;
      }
      return all;
    },
  });
  const allStaff = useMemo(() => extractArray(staffRaw) as StaffMember[], [staffRaw]);

  // 5. Existing Timetable (🔥 BUG FIX: Direct explicit API call with proper query params)
  const { data: timetableRaw, isFetching: timetableFetching, isError: timetableFailed, refetch: refetchTimetable } = useQuery({
    queryKey: ["timetable", selectedClassId, selectedSectionId],
    queryFn: async () => {
      // A failed load must not look like an empty timetable: saving that would wipe the real one
      const queryParams: any = { class_id: selectedClassId };
      if (selectedSectionId) queryParams.section_id = selectedSectionId;

      const res = await api.get("/timetable/grid", { params: queryParams });
      return res.data;
    },
    enabled: hasSelection,
  });

  // Force clear local state whenever Class OR Section dropdown changes
  useEffect(() => {
    setGrid(emptyGrid(8));
    setNumPeriods(8);
    setSubjects([]); 
    setActiveCellPicker(null);
    setDirty(false);
  }, [selectedClassId, selectedSectionId]);

  useEffect(() => {
    setSelectedSectionId("");
  }, [selectedClassId]); 

  // ── Populate grid + subjects from existing timetable ──
  useEffect(() => {
    if (!timetableRaw) return;
    const entries = extractArray(timetableRaw) as unknown as TimetableEntry[];
    // Breaks saved on the server win over this browser's copy; null = never saved there, so the browser's copy stays
    const saved = (timetableRaw as { breaks?: Record<string, { start: string | null; end: string | null; label: string }> | null }).breaks;
    if (saved) {
      setPeriodConfigs((prev) => {
        const next: Record<number, PeriodConfig> = Object.fromEntries(Object.entries(prev).map(([p, c]) => [p, { ...c, isBreak: false }]));
        for (const [p, b] of Object.entries(saved)) next[Number(p)] = { startTime: b.start || "", endTime: b.end || "", isBreak: true, label: b.label };
        return next;
      });
    }
    const lastBreak = Math.max(8, ...Object.keys(saved || {}).map(Number));

    if (entries.length === 0) {
      setGrid(emptyGrid(lastBreak));
      setNumPeriods(lastBreak);
      return;
    }

    let maxP = lastBreak;
    for (const entry of entries) {
      if (entry.period_number > maxP) maxP = entry.period_number;
    }

    setNumPeriods(maxP);
    const newGrid = emptyGrid(maxP);
    const subjectMap = new Map<string, SubjectConfig>();
    let colorIdx = 0;

    for (const entry of entries) {
      let day = 0;
      if (typeof entry.day_of_week === "string") {
        const dayStr = (entry.day_of_week as string).toUpperCase();
        day = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"].indexOf(dayStr);
        if (day === -1) day = 0;
      } else {
        day = entry.day_of_week;
      }

      const period = entry.period_number - 1;
      if (day >= 0 && day < DAYS.length && period >= 0 && period < maxP) {
        const subjName = entry.subject_name || "";
        const tId = entry.teacher_id || "";
        const tName = entry.teacher_name || "";
        
        let finalColorBg = "";
        let finalColorIndex = 0;
        
        if (subjectMap.has(subjName)) {
          const existing = subjectMap.get(subjName)!;
          finalColorBg = existing.color;
          finalColorIndex = existing.colorIndex;
        } else {
          finalColorIndex = colorIdx % SUBJECT_COLORS.length;
          finalColorBg = SUBJECT_COLORS[finalColorIndex].bg;
          subjectMap.set(subjName, {
            name: subjName,
            periodsPerWeek: 0,
            color: finalColorBg,
            colorIndex: finalColorIndex,
            teacherId: tId,
            teacherName: tName,
          });
          colorIdx++;
        }

        newGrid[day][period] = {
          subject: subjName,
          teacherId: tId,
          teacherName: tName,
          color: finalColorBg,
        };

        subjectMap.get(subjName)!.periodsPerWeek++;
      }
    }

    setGrid(newGrid);
    // Subjects added but not placed yet are not in the saved timetable: they stay in the list
    setSubjects((prev) => [...subjectMap.values(), ...prev.filter((s) => !subjectMap.has(s.name))]);
    // Times saved on the server win over this browser's copy
    const timed = entries.filter((e) => e.start_time && e.end_time);
    if (timed.length) {
      setPeriodConfigs((prev) => {
        const next = { ...prev };
        for (const e of timed) {
          next[e.period_number] = {
            ...(prev[e.period_number] || { isBreak: false, label: "" }),
            startTime: e.start_time!.slice(0, 5), endTime: e.end_time!.slice(0, 5),
          };
        }
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timetableRaw]);


  // ═══════════════════════════════════════════════════════
  // SAVE MUTATION (🔥 BUG FIX: Bypassed faulty timetableApi method)
  // ═══════════════════════════════════════════════════════

  const saveMutation = useMutation({
    mutationFn: async () => {
      const entries: TimetableEntry[] = [];
      for (let d = 0; d < DAYS.length; d++) {
        for (let p = 0; p < activePeriods.length; p++) {
          const cell = grid[d][p];
          if (cell) {
            entries.push({
              day_of_week: d,
              period_number: p + 1,
              subject_name: cell.subject,
              teacher_id: cell.teacherId || null, 
              teacher_name: cell.teacherName || null,
            });
          }
        }
      }

      const payload = {
        academic_year_id: currentYear?.id, 
        class_id: selectedClassId,
        section_id: selectedSectionId || null,
        entries,
        period_times: periodTimes(),
        breaks: breaks(),
        slots: entries.map(e => ({
          day_of_week: DAYS[e.day_of_week].toUpperCase(),
          period_number: e.period_number,
          subject_name: e.subject_name,
          staff_id: e.teacher_id,
          teacher_name: e.teacher_name
        }))
      };

      // 🔥 DIRECTLY HIT THE EXACT BACKEND ENDPOINT
      const res = await api.post("/timetable/save", payload);
      return res.data;
    },
    onSuccess: (data: any) => {
      toast.success("Timetable saved successfully!");
      setDirty(false);
      const clashes: string[] = data?.clashes || [];
      if (clashes.length) {
        toast.warning(`Same teacher in two classes at one time (${clashes.length})`, {
          description: clashes.slice(0, 6).join(" · ") + (clashes.length > 6 ? ` · and ${clashes.length - 6} more` : ""),
          duration: 15000,
        });
      }
      queryClient.invalidateQueries({
        queryKey: ["timetable", selectedClassId, selectedSectionId],
      });
    },
    onError: (err: any) => {
      let errMsg = err?.response?.data?.message || err?.response?.data?.error?.message || err?.response?.data?.error || err?.response?.data?.detail;
      if (typeof errMsg === 'object') {
        if (Array.isArray(errMsg)) {
           errMsg = errMsg.map((e: any) => e.msg || JSON.stringify(e)).join(", ");
        } else {
           errMsg = JSON.stringify(errMsg);
        }
      }
      if (errMsg) toast.error(`Save Failed: ${errMsg}`);
      else toast.error("Could not save to server. Please check your data.");
    },
  });

  // ═══════════════════════════════════════════════════════
  // CLEAR GRID FUNCTION
  // ═══════════════════════════════════════════════════════
  const handleClearGrid = useCallback(() => {
    if (window.confirm("Clear the grid? Breaks and timings stay. The saved timetable changes only when you press Save.")) {
      setDirty(true);
      setGrid(emptyGrid(numPeriods));
      setActiveCellPicker(null);
      toast.success("Grid cleared. Press Save timetable to keep it so.");
    }
  }, [numPeriods]);

  // ═══════════════════════════════════════════════════════
  // SUBJECT HELPERS
  // ═══════════════════════════════════════════════════════

  const totalPeriodsUsed = useMemo(() => subjects.reduce((sum, s) => sum + s.periodsPerWeek, 0), [subjects]);

  const addSubject = useCallback((explicitName?: string) => {
    const name = (typeof explicitName === "string" ? explicitName : newSubjName).trim();
    if (!name || !newSubjPeriods) return;
    if (subjects.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      toast.error("Subject already exists");
      return;
    }

    const weeklyTarget = newSubjPeriods; 
    let currentTotalSlots = DAYS.length * numPeriods;
    if (totalPeriodsUsed + weeklyTarget > DAYS.length * MAX_PERIODS) {
      toast.error(`Too many periods: a week has at most ${DAYS.length * MAX_PERIODS} (${MAX_PERIODS} a day).`);
      return;
    }

    setDirty(true);
    if (totalPeriodsUsed + weeklyTarget > currentTotalSlots) {
      const newNum = Math.ceil((totalPeriodsUsed + weeklyTarget) / DAYS.length);
      setNumPeriods(newNum);
      
      setGrid((prev) => {
        const next = prev.map((r) => [...r]);
        for (let d = 0; d < DAYS.length; d++) {
          while (next[d].length < newNum) next[d].push(null);
        }
        return next;
      });
    }

    const cIdx = subjects.length % SUBJECT_COLORS.length;
    const color = SUBJECT_COLORS[cIdx];
    setSubjects((prev) => [
      ...prev,
      {
        name,
        periodsPerWeek: weeklyTarget,
        color: color.bg,
        colorIndex: cIdx,
        teacherId: "",
        teacherName: "",
      },
    ]);
    setNewSubjName("");
    setNewSubjPeriods(6);
    setShowSuggestions(false);
    toast.success(`Subject "${name}" added (${weeklyTarget} periods/week). Put it in the grid, then press Save timetable.`);
  }, [newSubjName, newSubjPeriods, subjects, totalPeriodsUsed, numPeriods]);

  const removeSubject = useCallback(
    (name: string) => {
      setDirty(true);
      setSubjects((prev) => prev.filter((s) => s.name !== name));
      setGrid((prev) =>
        prev.map((row) =>
          row.map((cell) => (cell?.subject === name ? null : cell))
        )
      );
      toast.success(`Subject "${name}" removed`);
    },
    []
  );

  const assignTeacher = useCallback(
    (subjectName: string, staffId: string) => {
      setDirty(true);
      const staff = allStaff.find((s) => s.id === staffId);
      const tName = staff ? getStaffName(staff) : "";
      setSubjects((prev) =>
        prev.map((s) =>
          s.name === subjectName
            ? { ...s, teacherId: staffId, teacherName: tName }
            : s
        )
      );
      setGrid((prev) =>
        prev.map((row) =>
          row.map((cell) =>
            cell?.subject === subjectName
              ? { ...cell, teacherId: staffId, teacherName: tName }
              : cell
          )
        )
      );
    },
    [allStaff]
  );

  const setGridCell = useCallback(
    (day: number, period: number, subjectName: string | null) => {
      if (periodConfigs[period + 1]?.isBreak) {
        toast.error("Cannot assign subject to a Break period!");
        return;
      }

      if (subjectName) {
        // Once a day, or more often when its periods a week do not fit in the days
        const target = subjects.find((s) => s.name === subjectName)?.periodsPerWeek || 0;
        const perDay = Math.max(1, Math.ceil(target / DAYS.length));
        const today = grid[day].filter((cell, i) => i !== period && cell?.subject === subjectName).length;

        if (today >= perDay) {
          toast.error(
            `${subjectName} is already on ${DAYS[day]} ${today === 1 ? "once" : `${today} times`}. With ${target} periods a week it fits ${perDay === 1 ? "once" : `${perDay} times`} a day.`
          );
          setActiveCellPicker(null);
          return;
        }
      }

      setDirty(true);
      setGrid((prev) => {
        const next = prev.map((r) => [...r]);
        if (!subjectName) {
          next[day][period] = null;
        } else {
          const subj = subjects.find(
            (s) => s.name.toLowerCase() === subjectName.toLowerCase()
          );
          next[day][period] = {
            subject: subjectName,
            teacherId: subj?.teacherId || "",
            teacherName: subj?.teacherName || "",
            color: subj?.color || SUBJECT_COLORS[0].bg,
          };
        }
        return next;
      });
      setActiveCellPicker(null);
    },
    [grid, subjects, periodConfigs]
  );

  // ═══════════════════════════════════════════════════════
  // DERIVED DATA
  // ═══════════════════════════════════════════════════════

  const selectedClassName = classes.find((c) => c.id === selectedClassId)?.name || "";
  const selectedSectionName = sections.find((s) => s.id === selectedSectionId)?.name || "";

  const assignedSubjects = subjects.filter((s) => s.teacherId);
  const unassignedSubjects = subjects.filter((s) => !s.teacherId);

  const gridSubjectCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const row of grid) {
      for (const cell of row) {
        if (cell) {
          counts[cell.subject] = (counts[cell.subject] || 0) + 1;
        }
      }
    }
    return counts;
  }, [grid]);

  const filteredSuggestions = useMemo(() => {
    if (!newSubjName.trim()) return [];
    return COMMON_SUBJECTS.filter(
      (s) =>
        s.toLowerCase().includes(newSubjName.toLowerCase()) &&
        !subjects.some((existing) => existing.name.toLowerCase() === s.toLowerCase())
    );
  }, [newSubjName, subjects]);

  // ═══════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* ── HEADER ── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
            <Calendar className="w-7 h-7 text-indigo-700" />
            Smart Timetable Builder
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {currentYear && (
              <>
                Academic Year:{" "}
                <span className="text-indigo-700 font-medium">
                  {currentYear.name}
                </span>
              </>
            )}
            {hasSelection && (
              <>
                {" "}
                · {selectedClassName}{" "}
                {selectedSectionId ? `· Section ${selectedSectionName}` : "· Class Level (No Section)"}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start">
          <Link href={`/school/${slug}/timetable/auto`} onClick={(e) => { if (!mayLeave()) e.preventDefault(); }} className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors text-sm font-medium">
            <Wand2 className="w-4 h-4" />
            Make it automatically
          </Link>
          <button
            type="button"
            onClick={() => { if (!mayLeave()) return; refetchClasses(); if (hasSelection) refetchTimetable(); }}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* ── CLASS + SECTION SELECTORS ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">
              Select Class
            </label>
            {classesLoading ? (
              <div className="flex items-center gap-2 px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-500 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading classes from database...
              </div>
            ) : classes.length === 0 ? (
              <div className="px-4 py-3 bg-white border border-red-500/30 rounded-xl text-red-700 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                No classes found. Add classes first.
              </div>
            ) : (
              <select
                aria-label="Class"
                value={selectedClassId}
                onChange={(e) => mayLeave() && setSelectedClassId(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 appearance-none cursor-pointer"
              >
                <option value="">-- Choose a class --</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                    {cls.total_sections
                      ? ` (${cls.total_sections} sections)`
                      : ""}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">
              Select Section
            </label>
            {!selectedClassId ? (
              <div className="px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-500 text-sm">
                Select a class first
              </div>
            ) : sectionsLoading ? (
              <div className="flex items-center gap-2 px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-500 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading sections...
              </div>
            ) : sections.length === 0 ? (
              <div className="px-4 py-3 bg-white border border-indigo-500/30 rounded-xl text-indigo-700 text-sm flex items-center gap-2">
                <Check className="w-4 h-4" />
                No sections needed. Proceeding with Class level.
              </div>
            ) : (
              <select
                aria-label="Section"
                value={selectedSectionId}
                onChange={(e) => mayLeave() && setSelectedSectionId(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 appearance-none cursor-pointer"
              >
                <option value="">-- Choose a section --</option>
                {sections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name ? `Section ${sec.name}` : "Whole class"} ({sec.current_strength || 0}/
                    {sec.max_students} students)
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {!hasSelection && (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <Calendar className="w-16 h-16 text-gray-700 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-foreground mb-2">
            Select Class {sections.length > 0 ? "& Section" : ""}
          </h3>
          <p className="text-slate-500">
            Choose a class {sections.length > 0 ? "and section " : ""}above to start building the timetable.
          </p>
        </div>
      )}

      {hasSelection && timetableFailed && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center space-y-4">
          <p className="text-sm text-red-700">Could not load this timetable. It is safe: nothing was changed.</p>
          <button type="button" onClick={() => refetchTimetable()} className="px-5 py-2.5 bg-white border border-red-300 text-red-700 rounded-xl text-sm font-medium hover:bg-red-100">Try again</button>
        </div>
      )}

      {hasSelection && !timetableFailed && (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[
              { n: 1, label: "1. Subjects Setup", icon: BookOpen },
              { n: 2, label: "2. Assign Teachers", icon: Users },
              { n: 3, label: "3. Build Grid", icon: Calendar },
            ].map((tab) => (
              <button
                key={tab.n}
                type="button"
                onClick={() => setActiveTab(tab.n)}
                className={`flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold whitespace-nowrap transition-all ${
                  activeTab === tab.n
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-foreground"
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 1 && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
                  <Plus className="w-5 h-5 text-indigo-700" />
                  Add Subject
                </h3>
                
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 relative">
                    <input
                      type="text"
                      aria-label="Subject name"
                      maxLength={100}
                      value={newSubjName}
                      onChange={(e) => {
                        setNewSubjName(e.target.value);
                        setShowSuggestions(true);
                      }}
                      onFocus={() => setShowSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                      onKeyDown={(e) => e.key === "Enter" && addSubject()}
                      placeholder="e.g. Mathematics, English, Physics..."
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-foreground placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    
                    {showSuggestions && newSubjName.trim() && filteredSuggestions.length > 0 && (
                      <div className="absolute z-20 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-2xl py-1 max-h-48 overflow-y-auto">
                        {filteredSuggestions.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => addSubject(s)}
                            className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 hover:text-foreground transition-colors flex items-center justify-between group"
                          >
                            <span>{s}</span>
                            <span className="text-[10px] text-indigo-700 opacity-0 group-hover:opacity-100 transition-opacity">
                              Click to Add
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="subj-periods" className="text-xs text-slate-500 whitespace-nowrap">
                      Periods/Week:
                    </label>
                    <input
                      id="subj-periods"
                      type="number"
                      min="1"
                      max={DAYS.length * MAX_PERIODS}
                      value={newSubjPeriods || ""}
                      onChange={(e) => setNewSubjPeriods(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-24 px-3 py-3 bg-white border border-slate-200 rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => addSubject()}
                    disabled={!newSubjName.trim() || !newSubjPeriods}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>
              </div>

              {subjects.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <BookOpen className="w-12 h-12 text-gray-700 mx-auto mb-3" />
                  <p className="text-slate-500">
                    No subjects added yet. Add subjects above to get started.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {subjects.map((subj) => {
                    const c = SUBJECT_COLORS[subj.colorIndex];
                    const placed = gridSubjectCounts[subj.name] || 0;
                    return (
                      <div
                        key={subj.name}
                        className={`${c.light} border ${c.border} rounded-xl p-4 flex items-center justify-between`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-3 h-8 rounded-full ${c.bg}`} />
                          <div>
                            <p className="text-foreground font-semibold text-sm">
                              {subj.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              Target: {subj.periodsPerWeek} / week · Placed:{" "}
                              <span
                                className={
                                  placed >= subj.periodsPerWeek
                                    ? "text-green-700"
                                    : "text-yellow-700"
                                }
                              >
                                {placed}
                              </span>
                            </p>
                            {subj.teacherName && (
                              <p className="text-xs text-slate-500 mt-0.5">
                                👤 {subj.teacherName}
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${subj.name}`}
                          onClick={() => removeSubject(subj.name)}
                          className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-500/10 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {subjects.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveTab(2)}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold transition-colors"
                  >
                    Next: Assign Teachers →
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 2 && (
            <div className="space-y-5">
              {subjects.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <AlertCircle className="w-12 h-12 text-yellow-600 mx-auto mb-3" />
                  <h3 className="text-lg font-bold text-foreground mb-2">
                    No Subjects Yet
                  </h3>
                  <p className="text-slate-500 mb-4">
                    Go to Tab 1 and add subjects first.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab(1)}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold transition-colors"
                  >
                    ← Go to Subjects Setup
                  </button>
                </div>
              ) : staffLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                  <span className="ml-3 text-slate-500">
                    Loading teachers from database...
                  </span>
                </div>
              ) : allStaff.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <Users className="w-12 h-12 text-gray-700 mx-auto mb-3" />
                  <h3 className="text-lg font-bold text-foreground mb-2">
                    No Teachers Found
                  </h3>
                  <p className="text-slate-500">
                    Add teachers in the Staff page first, then come back to
                    assign them.
                  </p>
                </div>
              ) : (
                <>
                  {unassignedSubjects.length > 0 && (
                    <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4 flex items-center gap-3">
                      <AlertCircle className="w-5 h-5 text-yellow-700 shrink-0" />
                      <p className="text-sm text-yellow-700">
                        {unassignedSubjects.length} subject(s) still need a
                        teacher assigned.
                      </p>
                    </div>
                  )}

                  <div className="space-y-3">
                    {subjects.map((subj) => {
                      const c = SUBJECT_COLORS[subj.colorIndex];
                      return (
                        <div
                          key={subj.name}
                          className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3"
                        >
                          <div className="flex items-center gap-3 sm:w-48 shrink-0">
                            <div className={`w-3 h-8 rounded-full ${c.bg}`} />
                            <span className="text-foreground font-semibold text-sm">
                              {subj.name}
                            </span>
                          </div>
                          <div className="flex-1">
                            <select
                              aria-label={`Teacher for ${subj.name}`}
                              value={subj.teacherId}
                              onChange={(e) =>
                                assignTeacher(subj.name, e.target.value)
                              }
                              className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 appearance-none cursor-pointer ${
                                subj.teacherId
                                  ? "border-green-500/30 text-green-700"
                                  : "border-slate-200 text-slate-500"
                              }`}
                            >
                              <option value="">
                                -- Assign a teacher --
                              </option>
                              {/* Someone who left is offered only where they are still chosen */}
                              {allStaff.filter((s) => !hasLeft(s) || s.id === subj.teacherId).map((s) => {
                                const sName = getStaffName(s) + (hasLeft(s) ? " · left the school" : "");
                                const desig =
                                  s.designation ||
                                  String((s.extras as Record<string, unknown>)?.designation || "Teacher");
                                const subjs = getStaffSubjects(s);
                                return (
                                  <option key={s.id} value={s.id}>
                                    {sName} ({desig})
                                    {subjs ? ` — ${subjs}` : ""}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                          {subj.teacherId && (
                            <div className="flex items-center gap-1.5 text-xs text-green-700 shrink-0">
                              <Check className="w-4 h-4" />
                              Assigned
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex justify-between">
                    <button
                      type="button"
                      onClick={() => setActiveTab(1)}
                      className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-medium transition-colors"
                    >
                      ← Subjects
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab(3)}
                      className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold transition-colors"
                    >
                      Next: Build Grid →
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 3 && (
            <div className="space-y-5">
              {subjects.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <AlertCircle className="w-12 h-12 text-yellow-600 mx-auto mb-3" />
                  <h3 className="text-lg font-bold text-foreground mb-2">
                    No Subjects Configured
                  </h3>
                  <p className="text-slate-500 mb-4">
                    Add subjects in Tab 1 and assign teachers in Tab 2 first.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab(1)}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold transition-colors"
                  >
                    ← Go to Subjects Setup
                  </button>
                </div>
              ) : (
                <>
                  {/* TIMINGS CONFIGURATION PANEL */}
                  {showPeriodConfig && (
                    <div className="bg-white border border-indigo-500/30 rounded-xl p-5 shadow-2xl animate-in fade-in slide-in-from-top-4 mb-6">
                      <div className="flex justify-between items-center mb-5 border-b border-slate-200 pb-3">
                        <h3 className="text-foreground font-bold flex items-center gap-2">
                          <Settings className="w-5 h-5 text-indigo-700" />
                          Configure Period Timings & Breaks
                        </h3>
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => setIsCopyingTimings(!isCopyingTimings)} 
                            className={`text-sm px-3 py-1.5 rounded-lg transition-colors flex items-center gap-2 border ${isCopyingTimings ? 'bg-indigo-600/20 text-indigo-700 border-indigo-500/30' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'}`}
                          >
                            <Copy className="w-4 h-4" />
                            Copy to other classes
                          </button>
                          <button aria-label="Close timings" onClick={() => setShowPeriodConfig(false)} className="text-slate-500 hover:text-foreground bg-slate-100 hover:bg-slate-200 p-1.5 rounded-lg transition-colors">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Copy Timings Options */}
                      {isCopyingTimings && (
                        <div className="mb-6 p-4 bg-white border border-indigo-500/30 rounded-xl animate-in fade-in zoom-in-95">
                          <h4 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                            Select classes to copy these timings & breaks to:
                            <span className="text-xs text-slate-500 font-normal">(Subjects will NOT be copied)</span>
                          </h4>
                          <div className="flex flex-wrap gap-3 mb-4">
                            {classes.filter(c => c.id !== selectedClassId).map(c => (
                              <label key={c.id} className={`flex items-center gap-2 text-sm cursor-pointer px-3 py-2 rounded-lg border transition-colors ${targetClasses.includes(c.id) ? 'bg-indigo-600/10 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'}`}>
                                <input 
                                  type="checkbox" 
                                  checked={targetClasses.includes(c.id)}
                                  onChange={(e) => {
                                    if (e.target.checked) setTargetClasses(prev => [...prev, c.id]);
                                    else setTargetClasses(prev => prev.filter(id => id !== c.id));
                                  }}
                                  className="w-4 h-4 rounded bg-white border-slate-300 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-white"
                                />
                                {c.name}
                              </label>
                            ))}
                            {classes.filter(c => c.id !== selectedClassId).length === 0 && (
                              <span className="text-sm text-slate-500 italic">No other classes available to copy to.</span>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <button onClick={handleCopyTimings} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-lg transition-colors">
                              Confirm & Copy
                            </button>
                            <button onClick={() => setIsCopyingTimings(false)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg transition-colors">
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <p className="text-sm text-slate-600 mb-4">
                        Same times for every section of this class. Press Save to show them in the teacher and parent apps.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {activePeriods.map(p => (
                          <div key={p} className={`bg-white border rounded-xl p-4 space-y-3 transition-colors ${periodConfigs[p]?.isBreak ? 'border-amber-500/50 shadow-[0_0_10px_rgba(245,158,11,0.1)]' : 'border-slate-200'}`}>
                            <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                              <span className={`text-sm font-bold ${periodConfigs[p]?.isBreak ? 'text-amber-700' : 'text-slate-700'}`}>Period {p}</span>
                              <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 cursor-pointer hover:text-foreground transition-colors">
                                <input 
                                  type="checkbox" 
                                  checked={periodConfigs[p]?.isBreak || false} 
                                  onChange={e => updatePeriodConfig(p, 'isBreak', e.target.checked)} 
                                  className="w-4 h-4 rounded bg-white border-slate-300 text-amber-600 focus:ring-amber-500 focus:ring-offset-white cursor-pointer" 
                                />
                                Is Break?
                              </label>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-1">Start Time</label>
                                <input 
                                  type="time" 
                                  aria-label={`Period ${p}: start time`}
                                  value={periodConfigs[p]?.startTime || ""} 
                                  onChange={e => updatePeriodConfig(p, 'startTime', e.target.value)} 
                                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-foreground focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all" 
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-1">End Time</label>
                                <input 
                                  type="time" 
                                  aria-label={`Period ${p}: end time`}
                                  value={periodConfigs[p]?.endTime || ""} 
                                  onChange={e => updatePeriodConfig(p, 'endTime', e.target.value)} 
                                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-foreground focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all" 
                                />
                              </div>
                            </div>
                            {periodConfigs[p]?.isBreak && (
                              <div className="pt-2 animate-in fade-in slide-in-from-top-1">
                                <label className="block text-[10px] uppercase tracking-wider font-semibold text-amber-700 mb-1">Break Label</label>
                                <input 
                                  type="text" 
                                  placeholder="e.g. LUNCH BREAK" 
                                  aria-label={`Period ${p}: break name`}
                                  value={periodConfigs[p]?.label || ""} 
                                  onChange={e => updatePeriodConfig(p, 'label', e.target.value)} 
                                  maxLength={40}
                                  className="w-full bg-amber-500/10 border border-amber-500/30 rounded-lg p-2 text-xs text-amber-900 placeholder-amber-700/50 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition-all" 
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <p className="text-xs text-slate-500 mb-3 uppercase tracking-wider font-semibold">
                      Drag subjects to grid or click cells to assign
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {subjects.map((subj) => {
                        const placed = gridSubjectCounts[subj.name] || 0;
                        const c = SUBJECT_COLORS[subj.colorIndex];
                        return (
                          <div
                            key={subj.name}
                            draggable
                            onDragStart={() => setDraggedSubject(subj.name)}
                            onDragEnd={() => setDraggedSubject(null)}
                            className={`${c.light} border ${c.border} rounded-lg px-3 py-2 flex items-center gap-2 cursor-grab active:cursor-grabbing hover:opacity-80 transition-opacity select-none`}
                          >
                            <GripVertical className="w-3 h-3 text-slate-500" />
                            <div className={`w-2.5 h-2.5 rounded-full ${c.bg}`} />
                            <span className="text-xs font-semibold text-foreground">
                              {subj.name}
                            </span>
                            <span className="text-xs text-slate-500">
                              ({placed}/{subj.periodsPerWeek})
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {timetableFetching ? (
                    <div className="flex items-center justify-center py-16">
                      <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                      <span className="ml-3 text-slate-500">
                        Loading timetable for this section...
                      </span>
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto pb-32">
                      <table className="w-full min-w-[700px] border-collapse">
                        <thead>
                          <tr>
                            <th className="sticky left-0 z-20 bg-white border-b border-r border-slate-200 px-3 py-3 text-xs text-slate-500 font-semibold w-24">
                              <Clock className="w-4 h-4 mx-auto" />
                            </th>
                            {DAYS.map((day, di) => (
                              <th
                                key={day}
                                className="border-b border-slate-200 px-2 py-3 text-xs font-bold text-slate-700 text-center"
                              >
                                {DAY_SHORT[di]}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {activePeriods.map((p, pi) => {
                            const pConfig = periodConfigs[p] || { startTime: "", endTime: "", isBreak: false, label: "" };
                            
                            return (
                              <tr key={p}>
                                {/* Row Header with Timings */}
                                <td className="sticky left-0 z-20 bg-white border-r border-b border-slate-200 px-2 py-2 text-center h-[72px]">
                                  <div className="flex flex-col items-center justify-center h-full space-y-1">
                                    <span className={`text-xs font-bold ${pConfig.isBreak ? 'text-amber-600' : 'text-slate-500'}`}>P{p}</span>
                                    {pConfig.startTime && pConfig.endTime && (
                                      <span className="text-[9px] font-mono text-slate-500 whitespace-nowrap bg-white px-1.5 py-0.5 rounded border border-slate-200">
                                        {pConfig.startTime}-{pConfig.endTime}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                
                                {/* Cells */}
                                {pConfig.isBreak ? (
                                  <td colSpan={DAYS.length} className="bg-white border-b border-slate-200 p-2 relative overflow-hidden h-[72px]">
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
                                      <div className="w-full h-[1px] bg-gradient-to-r from-transparent via-gray-500 to-transparent"></div>
                                    </div>
                                    <div className="text-center w-full flex items-center justify-center relative z-10">
                                      <span className="text-sm font-black text-slate-500 uppercase tracking-[0.4em] bg-white px-6 py-1.5 rounded-full border border-slate-200 shadow-inner">
                                        {pConfig.label || "BREAK"}
                                      </span>
                                    </div>
                                  </td>
                                ) : (
                                  DAYS.map((_, di) => {
                                    const cell = grid[di][pi];
                                    const cellKey = `${di}-${pi}`;
                                    const isPickerOpen = activeCellPicker === cellKey;
                                    const c = cell
                                      ? SUBJECT_COLORS.find((sc) => sc.bg === cell.color) || SUBJECT_COLORS[0]
                                      : null;

                                    const isBottomRows = pi >= activePeriods.length - 2;
                                    const dropdownPos = isBottomRows ? "bottom-full mb-1" : "top-full mt-1";

                                    return (
                                      <td
                                        key={cellKey}
                                        className={`border-b border-r border-slate-200 p-1.5 relative h-[72px] ${isPickerOpen ? "z-50" : "z-10"}`}
                                        onDragOver={(e) => {
                                          e.preventDefault();
                                          e.dataTransfer.dropEffect = "move";
                                        }}
                                        onDrop={(e) => {
                                          e.preventDefault();
                                          const subj = draggedSubject || e.dataTransfer.getData("text/plain");
                                          if (subj) {
                                            setGridCell(di, pi, subj);
                                            setDraggedSubject(null);
                                          }
                                        }}
                                      >
                                        {cell ? (
                                          <div className={`${c?.light || ""} border ${c?.border || ""} rounded-lg px-2 py-2 text-center group relative h-full flex flex-col items-center justify-center shadow-sm`}>
                                            <span className={`text-xs font-bold ${c?.text || "text-foreground"} truncate w-full`}>
                                              {cell.subject}
                                            </span>
                                            {cell.teacherName && (
                                              <span className="text-[10px] text-slate-700 truncate w-full mt-0.5 font-medium">
                                                {cell.teacherName.split(" ")[0]}
                                              </span>
                                            )}
                                            <button
                                              type="button"
                                              aria-label={`Remove ${cell.subject}, ${DAYS[di]} period ${p}`}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setGridCell(di, pi, null);
                                              }}
                                              className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity shadow-lg hover:scale-110"
                                            >
                                              <X className="w-3 h-3" />
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            aria-label={`Add a subject, ${DAYS[di]} period ${p}`}
                                            aria-expanded={isPickerOpen}
                                            onClick={() => setActiveCellPicker(isPickerOpen ? null : cellKey)}
                                            className="w-full h-full rounded-lg border border-dashed border-slate-200 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all flex items-center justify-center group"
                                          >
                                            <Plus className="w-4 h-4 text-gray-700 group-hover:text-indigo-700 group-hover:scale-110 transition-all" />
                                          </button>
                                        )}

                                        {isPickerOpen && !cell && (
                                          <div className={`absolute ${dropdownPos} left-0 w-48 bg-white border border-slate-300 rounded-xl shadow-2xl py-1 max-h-56 overflow-y-auto`}>
                                            {subjects.map((subj) => {
                                              const subjColor = SUBJECT_COLORS[subj.colorIndex];
                                              return (
                                                <button
                                                  key={subj.name}
                                                  type="button"
                                                  onClick={() => setGridCell(di, pi, subj.name)}
                                                  className="w-full px-3 py-2.5 text-left text-xs hover:bg-slate-100 flex items-center gap-2 transition-colors border-b border-slate-200 last:border-0"
                                                >
                                                  <div className={`w-2 h-2 rounded-full shrink-0 ${subjColor.bg}`} />
                                                  <span className="text-foreground font-medium truncate flex-1">
                                                    {subj.name}
                                                  </span>
                                                  {subj.teacherName && (
                                                    <span className="text-slate-500 truncate text-[10px] shrink-0">
                                                      {subj.teacherName.split(" ")[0]}
                                                    </span>
                                                  )}
                                                </button>
                                              );
                                            })}
                                            <button
                                              type="button"
                                              onClick={() => setActiveCellPicker(null)}
                                              className="w-full px-3 py-2.5 text-center text-xs text-slate-500 hover:bg-slate-100 hover:text-foreground mt-1 border-t border-slate-300 font-semibold"
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        )}
                                      </td>
                                    );
                                  })
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mt-6">
                    <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                      <span>
                        Filled:{" "}
                        <span className="text-foreground font-bold">
                          {Object.values(gridSubjectCounts).reduce((a, b) => a + b, 0)}
                        </span>
                        /{totalSlots}
                      </span>
                      {subjects.map((subj) => {
                        const placed = gridSubjectCounts[subj.name] || 0;
                        const done = placed >= subj.periodsPerWeek;
                        return (
                          <span key={subj.name} className={done ? "text-green-700 font-medium" : "text-yellow-700"}>
                            {subj.name}: {placed}/{subj.periodsPerWeek} {done ? "✓" : ""}
                          </span>
                        );
                      })}
                    </div>
                    
                    {/* BUTTONS AREA (Timings, Clear, Save) */}
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowPeriodConfig(!showPeriodConfig)}
                        className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center gap-2 border ${showPeriodConfig ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-700' : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'}`}
                      >
                        <Settings className="w-4 h-4" />
                        Timings & Breaks
                      </button>

                      {numPeriods < MAX_PERIODS && (
                        <button
                          type="button"
                          onClick={() => { setNumPeriods(numPeriods + 1); setGrid((g) => g.map((row) => [...row, null])); }}
                          className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-xl text-sm font-medium transition-colors flex items-center gap-2"
                        >
                          <Plus className="w-4 h-4" />
                          Add a period
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleClearGrid}
                        className="px-5 py-2.5 bg-red-50 hover:bg-red-50 border border-red-500/30 text-red-700 rounded-xl text-sm font-medium transition-colors flex items-center gap-2"
                      >
                        <Trash2 className="w-4 h-4" />
                        Clear Grid
                      </button>

                      <button
                        type="button"
                        onClick={() => saveMutation.mutate()}
                        disabled={saveMutation.isPending}
                        className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-sm font-bold transition-colors flex items-center gap-2 shadow-sm"
                      >
                        {saveMutation.isPending ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="w-4 h-4" />
                            Save Timetable
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}