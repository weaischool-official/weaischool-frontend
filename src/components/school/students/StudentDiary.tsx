"use client";

// Diary of one child: notes, awards and behaviour. The family sees every entry in the app and gets a notification.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { formatDate } from "@/lib/studentHelpers";

type Kind = "note" | "award" | "behaviour";
type Entry = { id: string; kind: Kind; note: string; author_name: string; created_at: string; mine: boolean };

const KINDS: Record<Kind, { label: string; hint: string; badge: string }> = {
  note: { label: "Note", hint: "e.g. Did not bring the maths notebook today", badge: "bg-slate-100 text-slate-700" },
  award: { label: "Award", hint: "e.g. First prize in the inter-school quiz", badge: "bg-amber-100 text-amber-800" },
  behaviour: { label: "Behaviour", hint: "e.g. Came late three days this week", badge: "bg-red-100 text-red-700" },
};

const errText = (e: any) => e?.response?.data?.error?.message || e?.response?.data?.detail || "Something went wrong. Try again.";

export default function StudentDiary({ studentId }: { studentId: string }) {
  const qc = useQueryClient();
  const key = ["student-diary", studentId];
  const [kind, setKind] = useState<Kind>("note");
  const [show, setShow] = useState<Kind | "">("");
  const [note, setNote] = useState("");
  const { data, isError } = useQuery({
    queryKey: key,
    queryFn: () => api.get("/teacher/diary", { params: { student_id: studentId } }).then((r) => r.data.data as Entry[]),
  });
  const done = (msg: string) => { toast.success(msg); qc.invalidateQueries({ queryKey: key }); };
  const add = useMutation({
    mutationFn: () => api.post("/teacher/diary", { student_id: studentId, kind, note: note.trim() }),
    onSuccess: () => { setNote(""); setKind("note"); done("Sent to the parents"); },
    onError: (e) => toast.error(errText(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/teacher/diary/${id}`),
    onSuccess: () => done("Deleted"),
    onError: (e) => toast.error(errText(e)),
  });
  const rows = (data || []).filter((n) => !show || n.kind === show);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h3 className="text-lg font-bold text-foreground flex items-center gap-2 mr-auto">
          <BookOpen className="w-5 h-5 text-slate-500" aria-hidden="true" /> Diary, awards and behaviour
        </h3>
        <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as Kind | "")}
          className="rounded-xl bg-white border border-slate-300 px-3 py-2 text-sm text-slate-900">
          <option value="">Show all</option>
          {(Object.keys(KINDS) as Kind[]).map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}
        </select>
      </div>

      <form className="flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value as Kind)}
          className="rounded-xl bg-white border border-slate-300 px-3 py-2 text-sm text-slate-900">
          {(Object.keys(KINDS) as Kind[]).map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}
        </select>
        <input aria-label="Text for the parents" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder={KINDS[kind].hint}
          className="flex-1 min-w-[220px] rounded-xl bg-white border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-indigo-500" />
        <button type="submit" disabled={add.isPending || !note.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
          {add.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Send to parents
        </button>
      </form>

      {isError ? <p className="mt-4 text-sm text-red-700">The diary could not be loaded. Refresh the page.</p>
        : !data ? <Loader2 className="mt-4 w-5 h-5 animate-spin text-slate-400" />
        : !rows.length ? <p className="mt-4 text-sm text-slate-500">Nothing here yet.</p>
        : (
          <ul className="mt-4 divide-y divide-slate-100">
            {rows.map((n) => (
              <li key={n.id} className="flex items-start gap-3 py-3">
                <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${KINDS[n.kind].badge}`}>{KINDS[n.kind].label}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-900 whitespace-pre-wrap break-words">{n.note}</p>
                  <p className="text-xs text-slate-500 mt-1">{formatDate(n.created_at)}{n.author_name ? ` · ${n.author_name}` : ""}</p>
                </div>
                <button type="button" aria-label="Delete" title="Delete" disabled={remove.isPending}
                  onClick={() => confirm("Delete this? The parents will no longer see it in the app.") && remove.mutate(n.id)}
                  className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-slate-100 disabled:opacity-40">
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
