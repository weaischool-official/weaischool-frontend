"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

// Settings: approval codes for risky actions (backend app/utils/owner_code.py school_code). Turning on asks for a code from
// the admin's email first, so a school whose email does not work cannot lock itself out.
export function ApprovalCodes() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["approval-codes"],
    queryFn: () => api.get("/school-profile/approval-codes").then((r) => r.data.data as { on: boolean; email: string | null }),
  });
  const turnOn = useMutation({
    mutationFn: () => api.post("/school-profile/approval-codes"),
    onSuccess: () => { toast.success("Approval codes are on"); qc.invalidateQueries({ queryKey: ["approval-codes"] }); },
    onError: (e: any) => toast.error(e?.response?.data?.error?.message || "Could not turn on"),
  });
  if (!data) return null;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="h-11 w-11 rounded-xl bg-indigo-50 grid place-items-center"><MailCheck className="w-5 h-5 text-indigo-600" aria-hidden="true" /></div>
      <div className="flex-1 min-w-[220px]">
        <p className="font-semibold text-slate-900">Approval codes by email {data.on && <span className="ml-1 text-sm font-medium text-emerald-700">On</span>}</p>
        <p className="text-sm text-slate-500">
          TC, deleting a student, class or staff member, changing fees or salaries, concessions, refunds, cancelling a receipt, publishing results, logins and session change
          {data.on ? " need" : " will need"} a 6-digit code sent to {data.email ?? "the school admin's email"}.
        </p>
      </div>
      {!data.on && data.email && (
        <button type="button" onClick={() => turnOn.mutate()} disabled={turnOn.isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
          {turnOn.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Turn on
        </button>
      )}
    </div>
  );
}
