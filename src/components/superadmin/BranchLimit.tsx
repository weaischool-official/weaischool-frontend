"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GitBranch } from "lucide-react";
import { toast } from "sonner";
import { tenantApi } from "@/lib/api";

type School = { id: string; branch_limit?: number; branches?: { id: string; name: string; status: string }[] };

// How many branches the school's admin may add, and the ones it has. Each branch is a school of its own in Schools and Finance.
export function BranchLimit({ school }: { school: School }) {
  const qc = useQueryClient();
  const [limit, setLimit] = useState(String(school.branch_limit ?? 0));
  const branches = school.branches ?? [];
  const save = useMutation({
    mutationFn: () => tenantApi.update(school.id, { branch_limit: Number(limit) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["school", school.id] });
      toast.success("Branch limit saved");
    },
    onError: (e: any) => toast.error(e?.response?.data?.detail || "Could not save the branch limit"),
  });
  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <h2 className="font-semibold text-slate-900 flex items-center gap-2"><GitBranch className="w-4 h-4 text-indigo-600" />Branches</h2>
      <p className="text-sm text-slate-500 mt-1">The school&apos;s admin can add branches up to this number. A branch starts with this school&apos;s plan and price per student, and is billed separately in Finance.</p>
      <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <label htmlFor="branch-limit" className="text-sm text-slate-600">Branches allowed</label>
        <input id="branch-limit" type="number" min={0} max={50} required value={limit} onChange={(e) => setLimit(e.target.value)} className="w-20 px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        <button type="submit" disabled={save.isPending || Number(limit) === (school.branch_limit ?? 0)} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm disabled:opacity-60">{save.isPending ? "Saving…" : "Save"}</button>
      </form>
      {branches.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {branches.map((b) => (
            <li key={b.id}><Link href={`/schools/${b.id}`} className="inline-block rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-indigo-700 hover:bg-slate-50">{b.name}{["ACTIVE", "TRIAL"].includes(b.status.toUpperCase()) ? "" : " (closed)"}</Link></li>
          ))}
        </ul>
      )}
    </section>
  );
}
