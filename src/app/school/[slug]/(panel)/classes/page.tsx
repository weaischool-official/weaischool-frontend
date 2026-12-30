"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { classApi, academicYearApi, sectionApi, staffApi } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { toast } from "sonner";
import { SCHOOL_CLASSES, classRank, byClassOrder } from "@/lib/classOrder";
import {
  BookOpen,
  Plus,
  Loader2,
  X,
  Zap,
  Users,
  Trash2,
  Calendar,
  AlertCircle,
  RefreshCw,
  UserCheck,
  Pencil,
} from "lucide-react";
import { useModal } from "@/components/shared/useModal";

interface ClassItem {
  id: string;
  name: string;
  numeric_level?: number;
  class_level?: number;
  level?: string;
  academic_year_id: string;
  display_order?: number;
  total_sections?: number;
  total_students?: number;
  sections?: SectionItem[];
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
  max_students?: number;
  max_capacity?: number;
  student_count?: number;
  current_strength?: number;
  class_teacher?: { staff_id: string; name: string; source: "manual" | "timetable" } | null;
  /** hidden section that lets a class without sections hold students */
  is_main?: boolean;
}

function apiMsg(err: unknown, fallback: string) {
  const d = (
    err as {
      response?: { data?: { detail?: unknown; error?: { message?: string } } };
    }
  )?.response?.data;
  if (d?.detail) {
    return typeof d.detail === "string" ? d.detail : JSON.stringify(d.detail);
  }
  return d?.error?.message || fallback;
}

function asItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && "items" in data) {
    const items = (data as { items?: T[] }).items;
    if (Array.isArray(items)) return items;
  }
  return [];
}

// BULK & INDIVIDUAL SECTION CREATE WRAPPER
async function createSection(
  classId: string,
  body: { name: string; max_students: number; class_id?: string; academic_year_id?: string }
): Promise<SectionItem> {
  try {
    const { data } = await sectionApi.create(classId, body);
    return data;
  } catch (err) {
    throw new Error(apiMsg(err, "Failed to create section"));
  }
}

/** Adds a section, or edits the one given in `section` */
function SectionModal({
  classItem,
  section,
  onClose,
}: {
  classItem: ClassItem;
  section?: SectionItem;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(section?.name ?? "A");
  const [seats, setSeats] = useState(String(section?.max_students ?? 40));
  const maxStudents = Number(seats);
  const seatsOk = Number.isInteger(maxStudents) && maxStudents >= 1 && maxStudents <= 500;
  const hasName = !section?.is_main;
  const students = section?.student_count ?? 0;

  const mutation = useMutation({
    mutationFn: async () => {
      if (!section)
        return void (await createSection(classItem.id, {
          name: name.trim().toUpperCase(),
          max_students: maxStudents,
          class_id: classItem.id,
          academic_year_id: classItem.academic_year_id,
        }));
      try {
        await sectionApi.update(section.id, { ...(hasName && { name: name.trim() }), max_students: maxStudents });
      } catch (err) {
        throw new Error(apiMsg(err, "Failed to save the section"));
      }
    },
    onSuccess: () => {
      toast.success(section ? "Section saved" : `Section ${name.toUpperCase()} added to ${classItem.name}!`);
      queryClient.invalidateQueries(); // section names are shown on many pages
      onClose();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to create section");
    },
  });

  const box = useModal(onClose);
  return (
    <div
      ref={box}
      className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-section-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 id="add-section-title" className="text-lg font-bold text-foreground">
              {section ? (hasName ? "Edit Section" : "Edit Seats") : "Add Section"}
            </h3>
            <p className="text-sm text-slate-500">{classItem.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 text-slate-500 hover:text-foreground hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {hasName && <div className="space-y-2">
            <label htmlFor="section-name" className="text-sm font-medium text-slate-700">
              Section Name
            </label>
            <div className="flex gap-2" role="group" aria-label="Quick section names">
              {["A", "B", "C", "D", "E"].map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => setName(n)}
                  className={`flex-1 h-10 rounded-xl font-bold text-sm transition-all ${
                    name === n
                      ? "bg-indigo-600 text-white shadow-lg"
                      : "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-foreground"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <input
              id="section-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.toUpperCase())}
              maxLength={10}
              placeholder="Or type custom name (e.g. Science, Commerce)"
              className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
          </div>}

          <div className="space-y-2">
            <label htmlFor="section-max" className="text-sm font-medium text-slate-700">
              Seats (max students)
            </label>
            <input
              id="section-max"
              type="number"
              min={1}
              max={500}
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
              className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
            {!seatsOk ? (
              <p className="text-xs text-red-700">Enter a whole number from 1 to 500.</p>
            ) : students > maxStudents && (
              <p className="text-xs text-amber-800">{students} students are already in this section. They stay in it.</p>
            )}
          </div>

          <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-3 flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white font-bold text-lg">
              {hasName ? name.slice(0, 3) || "?" : <BookOpen className="w-5 h-5" />}
            </div>
            <div>
              <p className="font-bold text-foreground text-sm">
                {classItem.name}{hasName && ` — Section ${name || "?"}`}
              </p>
              <p className="text-xs text-slate-500">{seatsOk ? maxStudents : "?"} {maxStudents === 1 ? "seat" : "seats"}</p>
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => mutation.mutate()}
              disabled={mutation.isPending || !seatsOk || (hasName && !name.trim())}
              className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2"
            >
              {mutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {section ? "Saving..." : "Adding..."}
                </>
              ) : (
                section ? "Save" : <>
                  <Plus className="w-4 h-4" />
                  Add Section
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function BulkSectionsModal({
  classes,
  onClose,
}: {
  classes: ClassItem[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<string[]>(
    classes.map((c) => c.id)
  );
  const [count, setCount] = useState(2);
  const [maxStudents, setMaxStudents] = useState(40);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const [resultText, setResultText] = useState("");

  const sectionNames = ["A", "B", "C", "D", "E"];

  async function handleCreate() {
    if (selectedIds.length === 0) {
      toast.error("Select at least one class");
      return;
    }
    setLoading(true);
    let created = 0;
    let failed = 0;
    let why = ""; // a reason other than "it is there already"
    const total = selectedIds.length * count;

    for (const classId of selectedIds) {
      const cls = classes.find((c) => c.id === classId);
      for (let i = 0; i < count; i++) {
        try {
          await createSection(classId, {
            name: sectionNames[i],
            max_students: maxStudents,
            class_id: classId,
            academic_year_id: cls?.academic_year_id,
          });
          created++;
        } catch (e) {
          failed++;
          if (!/already/i.test((e as Error).message)) why = (e as Error).message;
        }
        setProgress(Math.round(((created + failed) / total) * 100));
        await new Promise((r) => setTimeout(r, 80));
      }
    }

    queryClient.invalidateQueries({ queryKey: ["classes"] });
    queryClient.invalidateQueries({ queryKey: ["sections"] });
    setLoading(false);
    setDone(true);
    setResultText(
      failed === 0
        ? `${created} ${created === 1 ? "section" : "sections"} created`
        : `${created} created, ${failed} ${why ? `not created: ${why}` : "skipped (already exist)"}`
    );
  }

  const box = useModal(onClose);
  return (
    <div
      ref={box}
      className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-sections-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 id="bulk-sections-title" className="text-lg font-bold text-foreground">
              Bulk Create Sections
            </h3>
            <p className="text-sm text-slate-500">Add sections to all classes at once</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close"
            className="p-2 text-slate-500 hover:text-foreground hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {done ? (
            <div className="text-center py-8">
              <div className="text-5xl mb-4">🎉</div>
              <h3 className="text-xl font-bold text-foreground mb-2">Done!</h3>
              <p className="text-slate-500 text-sm">{resultText}</p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 px-8 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-colors"
              >
                Close
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-700">
                  Sections per class:{" "}
                  <span className="text-indigo-700 font-bold">
                    {sectionNames.slice(0, count).join(", ")}
                  </span>
                </p>
                <div className="flex gap-2" role="group" aria-label="Sections per class">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      type="button"
                      key={n}
                      onClick={() => setCount(n)}
                      className={`flex-1 py-2 rounded-xl font-bold text-sm transition-all ${
                        count === n
                          ? "bg-indigo-600 text-white shadow-md"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-foreground"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="bulk-section-max" className="text-sm font-medium text-slate-700">
                  Max students per section:{" "}
                  <span className="text-indigo-700 font-bold">{maxStudents}</span>
                </label>
                <input
                  id="bulk-section-max"
                  type="range"
                  min={10}
                  max={80}
                  step={5}
                  value={maxStudents}
                  onChange={(e) => setMaxStudents(Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-700">Select classes:</p>
                  <div className="flex gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedIds(classes.map((c) => c.id))}
                      className="text-indigo-700 font-medium hover:underline"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-slate-500 hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                  {classes.map((cls) => (
                    <button
                      type="button"
                      key={cls.id}
                      onClick={() =>
                        setSelectedIds((prev) =>
                          prev.includes(cls.id)
                            ? prev.filter((x) => x !== cls.id)
                            : [...prev, cls.id]
                        )
                      }
                      aria-pressed={selectedIds.includes(cls.id)}
                      className={`px-2 py-2 rounded-xl text-xs font-semibold transition-all text-left ${
                        selectedIds.includes(cls.id)
                          ? "bg-indigo-500/20 text-indigo-700 border border-indigo-500/50"
                          : "bg-slate-100 text-slate-500 border border-transparent hover:border-slate-300"
                      }`}
                    >
                      {cls.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-3">
                <p className="text-sm text-indigo-700 font-medium">
                  {selectedIds.length} classes × {count} sections ={" "}
                  <span className="font-bold">
                    {selectedIds.length * count} total sections
                  </span>
                </p>
              </div>

              {loading && (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm text-slate-500">
                    <span>Creating sections...</span>
                    <span>{progress}%</span>
                  </div>
                  <div
                    className="w-full bg-slate-100 rounded-full h-2.5"
                    role="progressbar"
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="bg-indigo-500 h-2.5 rounded-full transition-all duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {!done && (
          <div className="px-6 pb-6 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-medium transition-colors disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreate}
              disabled={loading || selectedIds.length === 0}
              className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-50 disabled:cursor-not-allowed text-white rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4" />
                  Create Sections
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface TeacherOption {
  id: string;
  name: string;
}

function SectionCard({
  cls,
  sec,
  teachers,
  hasRealSections = false,
}: {
  cls: ClassItem;
  sec: SectionItem;
  teachers: TeacherOption[];
  hasRealSections?: boolean;
}) {
  const isMain = !!sec.is_main;
  const title = isMain ? (hasRealSections ? `${cls.name} – Not in a section` : cls.name) : `${cls.name} – ${sec.name}`;
  const subtitle = isMain
    ? hasRealSections
      ? "Move these students into a section from the Students page"
      : "Whole class · no sections"
    : `Section ${sec.name}`;
  const queryClient = useQueryClient();
  const isAdmin = useIsAdmin();
  const [editing, setEditing] = useState(false);
  const [editSection, setEditSection] = useState(false);
  const [choice, setChoice] = useState(sec.class_teacher?.staff_id ?? "");
  const ct = sec.class_teacher;
  const strength = sec.student_count ?? sec.current_strength ?? 0;
  const capacity = sec.max_students ?? sec.max_capacity ?? 40;
  const fill = Math.min(100, Math.round((strength / (capacity || 1)) * 100));

  const deleteMutation = useMutation({
    mutationFn: () => sectionApi.delete(sec.id),
    onSuccess: () => {
      toast.success(`Section ${sec.name} deleted`);
      queryClient.invalidateQueries({ queryKey: ["classes"] });
    },
    onError: (err: unknown) => toast.error(apiMsg(err, "Failed to delete section")),
  });

  const teacherMutation = useMutation({
    mutationFn: (staffId: string | null) => sectionApi.setClassTeacher(sec.id, staffId),
    onSuccess: (_res, staffId) => {
      toast.success(staffId ? "Class teacher updated" : "Class teacher set to automatic (timetable)");
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ["classes"] });
    },
    onError: (err: unknown) => toast.error(apiMsg(err, "Failed to update class teacher")),
  });

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 hover:border-indigo-500/40 transition-all flex flex-col">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 bg-indigo-500/10 rounded-xl flex items-center justify-center text-indigo-700 font-bold text-lg">
            {isMain ? <BookOpen className="w-6 h-6 text-indigo-600" /> : sec.name.slice(0, 3)}
          </div>
          <div>
            <h3 className="text-lg font-bold text-foreground">{title}</h3>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>
        {isAdmin && <div className="flex shrink-0">
        {!(isMain && hasRealSections) && (
        <button
          type="button"
          aria-label={isMain ? `Edit seats of ${cls.name}` : `Edit ${cls.name} section ${sec.name}`}
          onClick={() => setEditSection(true)}
          className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <Pencil className="w-4 h-4" />
        </button>
        )}
        {!isMain && (
        <button
          type="button"
          aria-label={`Delete ${cls.name} section ${sec.name}`}
          onClick={() => {
            if (confirm(`Delete ${cls.name} – Section ${sec.name}?`)) deleteMutation.mutate();
          }}
          disabled={deleteMutation.isPending}
          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-40"
        >
          <Trash2 className="w-4 h-4" />
        </button>
        )}
        </div>}
      </div>
      {editSection && <SectionModal classItem={cls} section={sec} onClose={() => setEditSection(false)} />}

      <div className="pt-3 border-t border-slate-200">
        <div className="flex items-center justify-between text-sm mb-1.5">
          <span className="flex items-center gap-1.5 text-slate-500">
            <Users className="w-3.5 h-3.5" />
            Students
          </span>
          <span className="text-foreground font-semibold">
            {strength >= capacity && !(isMain && hasRealSections) && (
              <span className="mr-2 text-[11px] px-2 py-0.5 rounded-full font-medium bg-amber-500/10 text-amber-800">
                {strength > capacity ? `${strength - capacity} over` : "Full"}
              </span>
            )}
            {strength}
            <span className="text-slate-500 font-normal"> / {capacity}</span>
          </span>
        </div>
        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden" aria-hidden="true">
          <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${fill}%` }} />
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <UserCheck className="w-3.5 h-3.5" />
            Class Teacher
          </span>
          {!editing && isAdmin && (
            <button
              type="button"
              onClick={() => {
                setChoice(ct?.staff_id ?? "");
                setEditing(true);
              }}
              className="flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-700"
            >
              <Pencil className="w-3 h-3" />
              Edit
            </button>
          )}
        </div>

        {!editing ? (
          ct ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground capitalize">{ct.name}</span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                  ct.source === "manual"
                    ? "bg-amber-500/10 text-amber-700"
                    : "bg-emerald-500/10 text-emerald-700"
                }`}
              >
                {ct.source === "manual" ? "Set manually" : "Auto · Period 1"}
              </span>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Not assigned — add Period 1 for this {isMain ? "class" : "section"} in the timetable{isAdmin ? ", or click Edit" : ""}.
            </p>
          )
        ) : (
          <div className="space-y-2">
            <label htmlFor={`ct-${sec.id}`} className="sr-only">
              Class teacher for {cls.name} {sec.name}
            </label>
            <select
              id={`ct-${sec.id}`}
              value={choice}
              onChange={(e) => setChoice(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-foreground focus:outline-none focus:border-indigo-500"
            >
              <option value="">— Select teacher —</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!choice || teacherMutation.isPending}
                onClick={() => teacherMutation.mutate(choice)}
                className="flex-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold disabled:opacity-40"
              >
                {teacherMutation.isPending ? "Saving..." : "Save"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
            {ct?.source === "manual" && (
              <button
                type="button"
                disabled={teacherMutation.isPending}
                onClick={() => teacherMutation.mutate(null)}
                className="w-full text-xs text-emerald-700 hover:text-emerald-700 py-1"
              >
                Use timetable instead (automatic)
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ClassGroup({
  cls,
  teachers,
  onAddSection,
  onEdit,
  onDelete,
}: {
  cls: ClassItem;
  teachers: TeacherOption[];
  onAddSection: (c: ClassItem) => void;
  onEdit: (c: ClassItem) => void;
  onDelete: (id: string, name: string) => void;
}) {
  const isAdmin = useIsAdmin();
  const all = cls.sections ?? [];
  const sections = all.filter((s) => !s.is_main).sort((a, b) => a.name.localeCompare(b.name));
  const main = all.find((s) => s.is_main);
  const cards = main ? [main, ...sections] : sections;

  return (
    <section aria-labelledby={`class-${cls.id}`} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-500/10 rounded-xl flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <h2 id={`class-${cls.id}`} className="text-lg font-bold text-foreground">
              {cls.name}
            </h2>
            <p className="text-xs text-slate-500">
              {sections.length} section{sections.length === 1 ? "" : "s"} · {cls.total_students ?? 0} students
            </p>
          </div>
        </div>
        {isAdmin && <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAddSection(cls)}
            className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 shadow-xs text-slate-700 rounded-xl text-xs font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Section
          </button>
          <button
            type="button"
            aria-label={`Edit class ${cls.name}`}
            onClick={() => onEdit(cls)}
            className="p-2 text-slate-500 hover:text-indigo-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={`Delete class ${cls.name}`}
            onClick={() => onDelete(cls.id, cls.name)}
            className="p-2 text-slate-500 hover:text-red-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>}
      </div>

      {cards.length === 0 ? (
        <button
          type="button"
          disabled={!isAdmin}
          onClick={() => onAddSection(cls)}
          className="w-full border border-dashed border-slate-300 hover:border-indigo-500/50 rounded-2xl py-6 text-sm text-slate-500 hover:text-indigo-700 transition-colors"
        >
          {isAdmin ? "No sections yet — click to add the first section" : "No sections yet"}
        </button>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((sec) => (
            <SectionCard
              key={sec.id}
              cls={cls}
              sec={sec}
              teachers={teachers}
              hasRealSections={sections.length > 0}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// Office staff only look: classes, sections and class teachers are changed by an admin (server rule too)
const useIsAdmin = () => ["SUPER_ADMIN", "SCHOOL_ADMIN"].includes(useAuthStore((st) => st.user?.role) || "");

// Indian sessions run April to March: in Jan-Mar the running session began last year
const sessionStartYear = () => { const d = new Date(); return d.getMonth() < 3 ? d.getFullYear() - 1 : d.getFullYear(); };

export default function ClassesPage() {
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const [showAddForm, setShowAddForm] = useState(false);
  const [showBulkClassForm, setShowBulkClassForm] = useState(false);
  const [showBulkSections, setShowBulkSections] = useState(false);
  const [addSectionFor, setAddSectionFor] = useState<ClassItem | null>(null);
  const [newClass, setNewClass] = useState({ name: "", numeric_level: 1 });
  const [editingId, setEditingId] = useState<string | null>(null);
  const closeClassForm = () => { setShowAddForm(false); setEditingId(null); setNewClass({ name: "", numeric_level: 1 }); };
  const classBox = useModal(closeClassForm, showAddForm);
  const [bulkRange, setBulkRange] = useState({ from: 0, to: SCHOOL_CLASSES.length - 1 }); // indexes into SCHOOL_CLASSES
  const [bulkProgress, setBulkProgress] = useState({
    current: 0,
    total: 0,
    running: false,
  });
  const bulkBox = useModal(() => { if (!bulkProgress.running) setShowBulkClassForm(false); }, showBulkClassForm);

  const { data: yearsData, isLoading: yearsLoading } = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => academicYearApi.list().then((r) => r.data),
  });

  const academicYears = asItems<AcademicYear>(yearsData);
  const currentYear =
    academicYears.find((y) => y.is_current || y.is_active) || academicYears[0];

  const {
    data: classesData,
    isPending: classesPending,
    refetch,
  } = useQuery({
    queryKey: ["classes", currentYear?.id],
    queryFn: () => classApi.list(currentYear?.id).then((r) => r.data),
    enabled: !!currentYear?.id,
  });
  // v5: a query waiting on `enabled` is not isLoading, so "No classes" showed before the year arrived
  const isLoading = yearsLoading || (!!currentYear?.id && classesPending);

  const classes = asItems<ClassItem>(classesData);
  // Play Group, Nursery, LKG, UKG, Class 1 … 12 (by level; older classes without a level by their name)
  const sortedClasses = [...classes].sort((a, b) => byClassOrder(
    { name: a.name, numeric_level: a.numeric_level ?? a.class_level },
    { name: b.name, numeric_level: b.numeric_level ?? b.class_level }));

  const { data: staffData } = useQuery({
    queryKey: ["staff-teachers"],
    queryFn: () => staffApi.list(1, 200).then((r) => r.data),
  });
  const teachers: TeacherOption[] = asItems<{
    id: string;
    first_name: string;
    last_name?: string | null;
    full_name?: string | null;
    staff_type?: string;
    status?: string;
  }>(staffData)
    .filter((s) => (s.staff_type ?? "teaching") === "teaching" && (s.status ?? "active") === "active")
    .map((s) => ({ id: s.id, name: s.full_name || `${s.first_name} ${s.last_name ?? ""}`.trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const createYearMutation = useMutation({
    mutationFn: () => {
      const year = sessionStartYear();
      return academicYearApi.create({
        name: `${year}-${year + 1}`,
        start_date: `${year}-04-01`,
        end_date: `${year + 1}-03-31`,
        is_current: true,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["academic-years"] });
      toast.success("Academic year created!");
    },
    onError: (err: unknown) => toast.error(apiMsg(err, "Failed to create academic year")),
  });

  const createMutation = useMutation({
    mutationFn: (data: typeof newClass) =>
      editingId
        ? classApi.update(editingId, { name: data.name, numeric_level: data.numeric_level })
        : classApi.create({
            name: data.name,
            numeric_level: data.numeric_level,
            class_level: data.numeric_level,
            academic_year_id: currentYear?.id,
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      toast.success(editingId ? "Class saved" : "Class created!");
      closeClassForm();
    },
    onError: (err: unknown) => toast.error(apiMsg(err, "Failed to create class")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => classApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      toast.success("Class deleted");
    },
    onError: (err: unknown) => toast.error(apiMsg(err, "Failed to delete class")),
  });

  const handleBulkCreate = async () => {
    const picked = SCHOOL_CLASSES.slice(bulkRange.from, bulkRange.to + 1);
    const total = picked.length;
    setBulkProgress({ current: 0, total, running: true });

    const existingLevels = new Set(classes.map((c) => classRank(c.name, c.numeric_level ?? c.class_level)));

    let successCount = 0;
    let skipCount = 0;
    let failCount = 0;

    for (const [n, k] of picked.entries()) {
      setBulkProgress({
        current: n + 1,
        total,
        running: true,
      });

      if (existingLevels.has(k.level)) {
        skipCount++;
        continue;
      }

      try {
        await classApi.create({
          name: k.name,
          numeric_level: k.level,
          class_level: k.level,
          academic_year_id: currentYear?.id,
        });
        successCount++;
      } catch {
        failCount++;
      }
    }

    setBulkProgress({ current: 0, total: 0, running: false });
    queryClient.invalidateQueries({ queryKey: ["classes"] });

    if (successCount > 0) {
      const parts = [`${successCount} created`];
      if (skipCount > 0) parts.push(`${skipCount} already existed`);
      if (failCount > 0) parts.push(`${failCount} failed`);
      toast.success(parts.join(", "));
    } else if (skipCount > 0 && failCount === 0) {
      toast.info(`All ${skipCount} classes already exist`);
    } else {
      toast.error("Failed to create classes");
    }

    setShowBulkClassForm(false);
  };

  if (!isLoading && academicYears.length === 0) {
    const year = sessionStartYear();
    return (
      <div className="max-w-2xl mx-auto mt-10">
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-2xl p-8 text-center">
          <Calendar className="w-12 h-12 text-yellow-700 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-foreground mb-2">No Academic Year Found</h2>
          <p className="text-slate-500 mb-6">
            Please create an academic year first to start managing classes.
          </p>
          <button
            type="button"
            onClick={() => createYearMutation.mutate()}
            disabled={createYearMutation.isPending}
            className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors"
          >
            {createYearMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                Create Academic Year {year}-{year + 1}
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
            <BookOpen className="w-7 h-7 text-indigo-600" />
            Classes & Sections
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {currentYear && (
              <>
                Academic Year:{" "}
                <span className="text-indigo-700 font-medium">{currentYear.name}</span> ·{" "}
                {sortedClasses.length} classes
              </>
            )}
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => refetch()}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          {isAdmin && sortedClasses.length > 0 && (
            <button
              type="button"
              onClick={() => setShowBulkSections(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 shadow-xs text-slate-700 rounded-xl transition-colors text-sm font-medium"
            >
              <Zap className="w-4 h-4" />
              Bulk Add Sections
            </button>
          )}
          {isAdmin && <><button
            type="button"
            onClick={() => setShowBulkClassForm(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 shadow-xs text-slate-700 rounded-xl transition-colors text-sm font-medium"
          >
            <Zap className="w-4 h-4" />
            Auto Create (Play Group–12)
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Add Class
          </button></>}
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
        </div>
      )}

      {!isLoading && sortedClasses.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <BookOpen className="w-16 h-16 text-gray-700 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-foreground mb-2">No Classes Yet</h3>
          <p className="text-slate-500 mb-6">
            {isAdmin ? "Create classes to get started. Use Auto Create to add Play Group to Class 12 instantly." : "The school admin adds the classes."}
          </p>
          <div className={isAdmin ? "flex gap-3 justify-center flex-wrap" : "hidden"}>
            <button
              type="button"
              onClick={() => setShowBulkClassForm(true)}
              className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors font-medium"
            >
              <Zap className="w-4 h-4" />
              Auto Create Play Group–12
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors font-medium"
            >
              <Plus className="w-4 h-4" />
              Add Class Manually
            </button>
          </div>
        </div>
      )}

      {!isLoading && sortedClasses.length > 0 && (
        <div className="space-y-8">
          {sortedClasses.map((cls) => (
            <ClassGroup
              key={cls.id}
              cls={cls}
              teachers={teachers}
              onAddSection={setAddSectionFor}
              onEdit={(c) => {
                setEditingId(c.id);
                setNewClass({ name: c.name, numeric_level: classRank(c.name, c.numeric_level ?? c.class_level) });
                setShowAddForm(true);
              }}
              onDelete={(id, name) => {
                if (confirm(`Delete class "${name}"? This cannot be undone.`)) {
                  deleteMutation.mutate(id);
                }
              }}
            />
          ))}
        </div>
      )}

      {showAddForm && (
        <div
          ref={classBox}
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-class-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 id="add-class-title" className="text-lg font-bold text-foreground">
                {editingId ? "Edit Class" : "Add New Class"}
              </h3>
              <button
                type="button"
                onClick={closeClassForm}
                aria-label="Close"
                className="p-2 text-slate-500 hover:text-foreground hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="space-y-2">
                <label htmlFor="class-name" className="text-sm font-medium text-slate-700">
                  Class Name <span className="text-red-700">*</span>
                </label>
                <input
                  id="class-name"
                  value={newClass.name}
                  onChange={(e) => {
                    const lv = classRank(e.target.value);
                    setNewClass({ name: e.target.value, numeric_level: lv === 99 ? newClass.numeric_level : lv });
                  }}
                  placeholder="e.g. Class 1, Nursery, LKG"
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="class-level" className="text-sm font-medium text-slate-700">
                  Class number <span className="text-red-700">*</span>
                </label>
                <input
                  id="class-level"
                  type="number"
                  value={newClass.numeric_level}
                  onChange={(e) =>
                    setNewClass({
                      ...newClass,
                      numeric_level: Number.isNaN(parseInt(e.target.value)) ? 1 : parseInt(e.target.value),
                    })
                  }
                  min={-3}
                  max={12}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <p className="text-xs text-slate-500">-3 = Play Group · -2 = Nursery · -1 = LKG · 0 = UKG · 1 = Class 1 · 12 = Class 12</p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => createMutation.mutate(newClass)}
                  disabled={!newClass.name || createMutation.isPending}
                  className="flex-1 flex items-center justify-center gap-2 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-colors"
                >
                  {createMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    editingId ? "Save" : "Create Class"
                  )}
                </button>
                <button
                  type="button"
                  onClick={closeClassForm}
                  className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showBulkClassForm && (
        <div
          ref={bulkBox}
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-class-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 id="bulk-class-title" className="text-lg font-bold text-foreground">
                Auto Create Classes
              </h3>
              <button
                type="button"
                onClick={() => !bulkProgress.running && setShowBulkClassForm(false)}
                aria-label="Close"
                className="p-2 text-slate-500 hover:text-foreground hover:bg-slate-100 rounded-lg disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6">
              {bulkProgress.running ? (
                <div className="py-8 text-center">
                  <Loader2 className="w-12 h-12 animate-spin text-indigo-600 mx-auto mb-4" />
                  <p className="text-foreground font-semibold mb-2">Creating classes...</p>
                  <p className="text-slate-500 text-sm mb-4">
                    {bulkProgress.current} / {bulkProgress.total}
                  </p>
                  <div
                    className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"
                    role="progressbar"
                    aria-valuenow={bulkProgress.current}
                    aria-valuemin={0}
                    aria-valuemax={bulkProgress.total}
                  >
                    <div
                      className="h-full bg-indigo-500 rounded-full transition-all"
                      style={{
                        width: `${(bulkProgress.current / bulkProgress.total) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-3">
                    <p className="text-sm text-indigo-700">
                      Already existing classes will be automatically skipped.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="bulk-from" className="text-sm font-medium text-slate-700">
                        From Class
                      </label>
                      <select id="bulk-from" value={bulkRange.from} onChange={(e) => setBulkRange({ ...bulkRange, from: Number(e.target.value) })} className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500">
                        {SCHOOL_CLASSES.map((k, i) => <option key={k.name} value={i}>{k.name}</option>)}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="bulk-to" className="text-sm font-medium text-slate-700">
                        To Class
                      </label>
                      <select id="bulk-to" value={bulkRange.to} onChange={(e) => setBulkRange({ ...bulkRange, to: Number(e.target.value) })} className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500">
                        {SCHOOL_CLASSES.map((k, i) => <option key={k.name} value={i}>{k.name}</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-3 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-yellow-700 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-yellow-700">
                      {bulkRange.to < bulkRange.from
                        ? "\"To\" must come after \"From\"."
                        : `This will create ${bulkRange.to - bulkRange.from + 1} classes (${SCHOOL_CLASSES[bulkRange.from].name} to ${SCHOOL_CLASSES[bulkRange.to].name})`}
                    </p>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={handleBulkCreate}
                      disabled={bulkRange.to < bulkRange.from}
                      className="flex-1 flex items-center justify-center gap-2 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Zap className="w-4 h-4" />
                      Create All
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBulkClassForm(false)}
                      className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {addSectionFor && (
        <SectionModal
          classItem={addSectionFor}
          onClose={() => setAddSectionFor(null)}
        />
      )}

      {showBulkSections && (
        <BulkSectionsModal
          classes={sortedClasses}
          onClose={() => setShowBulkSections(false)}
        />
      )}
    </div>
  );
}