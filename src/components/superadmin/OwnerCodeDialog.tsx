"use client";

// The box for the approval code on risky actions, in the Super Admin panel (owner's email) and school panels (school admin's email) (see setOwnerCodeAsker in lib/api.ts)
import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { setOwnerCodeAsker, type OwnerCodeAsk } from "@/lib/api";

export function OwnerCodeDialog() {
  const [ask, setAsk] = useState<OwnerCodeAsk | null>(null);
  const [code, setCode] = useState("");
  const resolver = useRef<((code: string) => void) | null>(null);

  useEffect(() => {
    setOwnerCodeAsker((a) => new Promise<string>((resolve) => {
      resolver.current = resolve;
      setCode("");
      setAsk(a);
    }));
    return () => setOwnerCodeAsker(null);
  }, []);

  const done = (value: string) => {
    setAsk(null);
    resolver.current?.(value);
    resolver.current = null;
  };

  if (!ask) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="owner-code-title">
      <form onSubmit={(e) => { e.preventDefault(); if (/^\d{6}$/.test(code)) done(code); }}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-indigo-600" />
          <h2 id="owner-code-title" className="text-base font-semibold text-slate-900">{ask.school ? "Approval code needed" : "Owner approval needed"}</h2>
        </div>
        <p className="text-sm text-slate-600">
          <b>{ask.action || "This action"}</b> needs a 6-digit code.{" "}
          {ask.is_owner === false
            ? <>It was sent to the owner&apos;s email ({ask.email_hint}). Ask the owner for it.</>
            : <>We emailed it to {ask.email_hint}.</>} It is valid for 5 minutes and works only for this action.
        </p>
        {ask.wrong && <p className="text-sm text-red-600">Wrong or expired code. Try again, or send a new code.</p>}
        <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="Code" aria-label="Approval code"
          value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-center text-lg tracking-[0.4em] focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={code.length !== 6}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">Confirm</button>
          <button type="button" onClick={() => done("")}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="button" onClick={() => done("resend")} className="ml-auto text-sm text-indigo-600 hover:text-indigo-800">Send a new code</button>
        </div>
      </form>
    </div>
  );
}
