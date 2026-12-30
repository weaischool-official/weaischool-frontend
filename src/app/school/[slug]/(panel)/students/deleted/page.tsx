"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { formatDate, formatStatus } from "@/lib/studentHelpers";

interface Row { id: string; admission_number: string; name: string; date_of_birth: string | null; status: string; deleted_at: string; class_section: string | null }
interface Back { dues: number; no_section: boolean; no_roll: boolean }

const errorText = (e: unknown, other: string) => (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || other;

export default function DeletedStudentsPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => { const t = setTimeout(() => setSearch(typed), 300); return () => clearTimeout(t); }, [typed]);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["students-deleted", search],
    refetchOnMount: "always", // a student may have been deleted a moment ago
    queryFn: () => api.get("/students/deleted", { params: { search } }).then((r) => r.data.data as { items: Row[]; total: number }),
  });
  const back = useMutation({
    mutationFn: (s: Row) => api.post(`/students/${s.id}/restore`).then((r) => r.data.data as Back),
    onSuccess: (d, s) => {
      qc.invalidateQueries();
      toast.success([
        `${s.name} is back${s.class_section && !d.no_section ? ` in ${s.class_section}` : ""}.`,
        d.dues ? `${d.dues} unpaid ${d.dues === 1 ? "due is" : "dues are"} back too.` : "",
        d.no_section ? "The old section is gone: press Edit and choose a section." : "",
        d.no_roll ? "The old roll number belongs to another student now: press Edit to give a new one." : "",
      ].filter(Boolean).join(" "), { duration: 10000 });
      router.push(`/school/${slug}/students/${s.id}`);
    },
    onError: (e) => { toast.error(errorText(e, "Could not bring the student back"), { duration: 10000 }); refetch(); },
  });

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div>
        <Link href={`/school/${slug}/students`} className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900"><ArrowLeft className="w-4 h-4" />Students</Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Deleted students</h1>
        <p className="mt-1 text-sm text-slate-500">Bring back puts the student in the old class again, with documents, attendance, marks, receipts and the later dues that were taken away.</p>
      </div>
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input aria-label="Search deleted students" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={100} placeholder="Name or admission number"
          className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500" />
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        {isLoading ? <p className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" />Loading</p>
          : error ? <p className="p-10 text-center text-sm text-red-700">{errorText(error, "Could not load the deleted students.")} <button type="button" className="font-medium underline" onClick={() => refetch()}>Try again</button></p>
          : !data?.items.length ? <p className="p-10 text-center text-sm text-slate-500">{search ? "No deleted student matches this search." : "No student was deleted."}</p>
          : (
            <ul className="divide-y divide-slate-100">
              {data.items.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="break-words font-medium text-slate-900">{s.name}{s.status !== "active" ? <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{formatStatus(s.status).label}</span> : null}</p>
                    <p className="text-sm text-slate-500">{s.admission_number} · {s.class_section || "Section no longer there"}{s.date_of_birth ? ` · Born ${formatDate(s.date_of_birth)}` : ""} · Deleted {formatDate(s.deleted_at)}</p>
                  </div>
                  <button type="button" disabled={back.isPending} aria-label={`Bring back ${s.name}`} onClick={() => { if (confirm(`Bring back ${s.name}?`)) back.mutate(s); }}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                    {back.isPending && back.variables?.id === s.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />}Bring back
                  </button>
                </li>
              ))}
            </ul>
          )}
        {data && data.total > data.items.length ? <p className="border-t border-slate-100 p-3 text-center text-sm text-slate-500">The latest {data.items.length} of {data.total}. Search to find an older one.</p> : null}
      </div>
    </div>
  );
}
