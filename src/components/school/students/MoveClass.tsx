"use client";

// Move one student, or several from the list, to another class or section. Unpaid dues from next month on follow the new class (done by the server).
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GraduationCap, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { classApi, studentApi } from "@/lib/api";
import SeatsNote from "./SeatsNote";

type Sec = { id: string; name: string; is_main?: boolean; max_students?: number; student_count?: number };
type Cls = { id: string; name: string; sections: Sec[] };

const useClasses = () =>
  useQuery({
    queryKey: ["classes-with-sections"],
    queryFn: () => classApi.list().then((r) => (Array.isArray(r.data) ? r.data : r.data?.data ?? r.data?.items ?? []) as Cls[]),
    staleTime: 60_000,
  });

const label = (c: Cls, s: Sec) => (s.is_main ? c.name : `${c.name} - ${s.name}`);

/** "Class 5 - A" of a section, or "" */
export function useClassOf(sectionId?: string | null) {
  const { data } = useClasses();
  for (const c of data || []) for (const s of c.sections || []) if (s.id === sectionId) return label(c, s);
  return "";
}

/** Warning when `adding` more students are too many for the section */
function Seats({ classes, id, adding }: { classes: Cls[]; id: string; adding: number }) {
  for (const c of classes) for (const s of c.sections || [])
    if (adding && s.id === id) return <SeatsNote label={label(c, s)} seats={s.max_students} students={s.student_count} adding={adding} />;
  return null;
}

const input = "rounded-xl bg-white border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-indigo-500";

const duesText = (d: { dues_moved: number; dues_removed: number }) => [
  d.dues_moved ? `${d.dues_moved} unpaid dues now have the new class's fee.` : "",
  d.dues_removed ? `${d.dues_removed} dues the new class does not have were taken away.` : "",
].filter(Boolean).join(" ");

const errText = (e: any, fallback: string) => e?.response?.data?.error?.message || e?.response?.data?.detail || fallback;

const FeeNote = () => (
  <p className="mt-3 text-sm text-amber-800">
    Another class: unpaid class fees from next month on change to the new class&apos;s fee. Dues up to this month, bus fare and paid
    fees stay as they are. If the new class has extra fees, open Fees &gt; Fee setup and use &quot;Create dues&quot; to add them.
  </p>
);

/** Bar above the students list: the ticked students go to one section. */
export function MoveMany({ ids, sectionIds, classId, onDone }: { ids: string[]; sectionIds: (string | null)[]; classId: string; onDone: () => void }) {
  const qc = useQueryClient();
  const { data: classes = [], isError } = useClasses();
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const target = classes.find((c) => (c.sections || []).some((s) => s.id === to));

  const move = async () => {
    setBusy(true);
    try {
      const { data } = await studentApi.moveMany(ids, to);
      toast.success(`${data.moved} ${data.moved === 1 ? "student" : "students"} moved. ${duesText(data)}`.trim());
      if (data.no_roll.length)
        toast.warning(`Give a new roll number to: ${data.no_roll.join(", ")}. Their old number is already used in the new section.`, { duration: 30_000, closeButton: true });
      qc.invalidateQueries();
      onDone();
    } catch (e: any) {
      toast.error(errText(e, "Could not move the students"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-indigo-200 rounded-2xl p-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-medium text-slate-800 mr-auto">{ids.length} selected</p>
        <select aria-label="Move to" className={input} value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Move to...</option>
          {classes.map((c) => (c.sections || []).map((s) => <option key={s.id} value={s.id}>{label(c, s)}</option>))}
        </select>
        <button type="button" onClick={move} disabled={busy || !to}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Move students
        </button>
        <button type="button" onClick={onDone} disabled={busy} className="px-3 py-2 text-sm text-slate-600 hover:text-slate-900">Cancel</button>
      </div>
      {isError && <p className="mt-3 text-sm text-red-700">The classes could not be loaded. Refresh the page.</p>}
      {to && <p className="mt-3 text-sm text-slate-600">A roll number already used in the new section is left empty.</p>}
      <Seats classes={classes} id={to} adding={sectionIds.filter((s) => s !== to).length} />
      {target && target.id !== classId && <>
        <FeeNote />
        <p className="mt-2 text-sm text-amber-800">Promoting a class for the new school year? Use Settings &gt; Session change instead.</p>
      </>}
    </div>
  );
}

export default function MoveClass({ studentId, sectionId, roll }: { studentId: string; sectionId?: string | null; roll: string }) {
  const qc = useQueryClient();
  const { data: classes = [], isError } = useClasses();
  const [to, setTo] = useState(sectionId || "");
  const [newRoll, setNewRoll] = useState(roll);
  const [busy, setBusy] = useState(false);

  const classOf = (id?: string | null) => classes.find((c) => (c.sections || []).some((s) => s.id === id));
  const otherClass = !!sectionId && !!to && classOf(to)?.id !== classOf(sectionId)?.id;

  const move = async () => {
    setBusy(true);
    try {
      const { data } = await studentApi.transfer(studentId, { new_section_id: to, roll_number: newRoll.trim() });
      toast.success(`Student moved. ${duesText(data)}`.trim());
      qc.invalidateQueries();
    } catch (e: any) {
      toast.error(errText(e, "Could not move the student"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-indigo-200 rounded-2xl p-5">
      <div className="flex flex-wrap items-end gap-3">
        <p className="flex items-center gap-3 text-sm font-medium text-slate-800 mr-auto self-center">
          <GraduationCap className="w-5 h-5 text-indigo-600" aria-hidden="true" /> Class and section
        </p>
        <label className="text-sm text-slate-700 space-y-1">
          <span className="block">Move to</span>
          <select className={input} value={to} onChange={(e) => setTo(e.target.value)}>
            {!sectionId && <option value="">Choose</option>}
            {classes.map((c) => (c.sections || []).map((s) => <option key={s.id} value={s.id}>{label(c, s)}</option>))}
          </select>
        </label>
        <label className="text-sm text-slate-700 space-y-1">
          <span className="block">Roll number</span>
          <input className={`${input} w-28`} value={newRoll} maxLength={20} onChange={(e) => setNewRoll(e.target.value)} />
        </label>
        <button type="button" onClick={move} disabled={busy || !to || to === sectionId}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Move student
        </button>
      </div>
      {isError && <p className="mt-3 text-sm text-red-700">The classes could not be loaded. Refresh the page.</p>}
      {to !== sectionId && <Seats classes={classes} id={to} adding={1} />}
      {otherClass && <FeeNote />}
    </div>
  );
}
