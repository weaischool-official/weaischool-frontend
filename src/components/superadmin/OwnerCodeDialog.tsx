"use client";

// The box for the approval code on risky actions, in the Super Admin panel (owner's email) and school panels (school admin's email) (see setOwnerCodeAsker in lib/api.ts)
import { useEffect, useRef, useState } from "react";
import { CodeInput } from "@/components/shared/CodeInput";
import { ShieldCheck } from "lucide-react";
import { setOwnerCodeAsker, type OwnerCodeAsk } from "@/lib/api";

const open = (el: HTMLDialogElement | null) => { if (el && !el.open) el.showModal(); };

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
    // showModal keeps Tab inside and puts it above any open form; Esc closes only this box, not the form under it
    <dialog ref={open} aria-labelledby="owner-code-title" onCancel={(e) => { e.preventDefault(); done(""); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(""); } }}
      className="m-auto w-full max-w-sm bg-transparent p-4 backdrop:bg-black/40">
      <form onSubmit={(e) => { e.preventDefault(); if (/^\d{6}$/.test(code)) done(code); }}
        className="rounded-2xl bg-white p-5 shadow-xl space-y-4">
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
        {ask.wrong && <p className="text-sm text-red-600" role="alert">Wrong or expired code. Try again, or send a new code.</p>}
        {ask.resent && <p className="text-sm text-emerald-700" role="status">A new code was sent. Use the newest email.</p>}
        <CodeInput label="Approval code" value={code} onChange={setCode} wrong={ask.wrong && !code} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={code.length !== 6}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">Confirm</button>
          <button type="button" onClick={() => done("")}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="button" onClick={() => done("resend")} className="ml-auto text-sm text-indigo-600 hover:text-indigo-800">Send a new code</button>
        </div>
      </form>
    </dialog>
  );
}
