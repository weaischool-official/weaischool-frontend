"use client";

// Super Admin: change the email of a school's admin login. A code sent to the new email proves that it works.
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { tenantApi } from "@/lib/api";

const errText = (e: any, fallback: string) => e?.response?.data?.detail || e?.response?.data?.error?.message || fallback;
const input = "px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900";

export default function AdminEmailForm({ schoolId, onDone }: { schoolId: string; onDone: () => void }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<{ id: string; email: string } | null>(null);
  const codeStep = !!sent && sent.email === email.trim(); // another email needs its own code

  const send = useMutation({
    mutationFn: () => tenantApi.adminEmailCode(schoolId, email.trim()),
    onSuccess: (r) => { setCode(""); setSent({ id: r.data.challenge_id, email: email.trim() }); toast.success("Code sent to the new email"); },
    onError: (e) => toast.error(errText(e, "Could not send the code")),
  });
  const save = useMutation({
    mutationFn: () => tenantApi.changeAdminEmail(schoolId, { email: sent!.email, challenge_id: sent!.id, code }),
    onSuccess: (r) => { toast.success(`The school admin now signs in with ${r.data.admin_email}`); qc.invalidateQueries({ queryKey: ["school", schoolId] }); onDone(); },
    onError: (e) => toast.error(errText(e, "Could not change the email")),
  });

  return (
    <form className="mt-4 space-y-2" onSubmit={(e) => { e.preventDefault(); if (codeStep) save.mutate(); else send.mutate(); }}>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="new-admin-email" className="text-sm text-slate-600">New email for the school admin login</label>
        <input id="new-admin-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@school.com" className={input} />
        {codeStep && (
          <input aria-label="Code from the new email" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" autoFocus
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={`${input} w-32`} />
        )}
        <button type="submit" disabled={send.isPending || save.isPending || !email.trim() || (codeStep && code.length !== 6)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm disabled:opacity-60">
          {codeStep ? "Change email" : "Send code"}
        </button>
        {codeStep && (
          <button type="button" onClick={() => send.mutate()} disabled={send.isPending} className="px-3 py-2 text-sm text-indigo-700 hover:underline disabled:opacity-60">
            Send a new code
          </button>
        )}
      </div>
      <p className="text-xs text-slate-500">
        A code goes to the new email; ask the school admin for it. Sign in, forgot password and approval codes then use the new email. The password stays
        the same and the admin is signed out on every device.
      </p>
    </form>
  );
}
