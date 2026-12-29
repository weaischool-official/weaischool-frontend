"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import NightGlobe from "./NightGlobe";

/** WeAISchool mark: the shield of the panel with an open book that reads as a W. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path d="M24 4.5 40 10v13c0 10-6.7 17-16 20.5C14.7 40 8 33 8 23V10Z" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round" />
      <path d="M15 17.5 19.2 30 24 21 28.8 30 33 17.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The Super Admin sign-in: the night world with the logo in the middle, the form on dark glass. `welcome` starts the way in. */
export default function SuperAdminShell({ title, sub, busy, wrong, welcome, children }: {
  title: string; sub: string; busy: boolean; wrong: number; welcome: string | null; children: React.ReactNode;
}) {
  const [guard, setGuard] = useState(false);
  const [typed, setTyped] = useState(0);
  const secret = (e: { target: EventTarget }) => e.target instanceof HTMLInputElement && e.target.autocomplete.endsWith("password");
  const inside = welcome !== null;

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-[radial-gradient(120%_90%_at_20%_10%,#1b1f52_0%,#0b0e2a_45%,#04050f_100%)] text-white">
      <NightGlobe state={{ lit: 0.45 + Math.min(typed, 20) * 0.0275, guard, phase: inside ? "in" : busy ? "busy" : "idle", wrong }} />

      <div aria-hidden="true" className="absolute left-1/2 top-[188px] -translate-x-1/2 -translate-y-1/2 lg:left-[31%] lg:top-[76%]">
        <div className={`sa-badge grid h-16 w-16 place-items-center rounded-2xl text-white transition-transform duration-1000 lg:h-24 lg:w-24 lg:rounded-3xl ${inside ? "scale-150" : ""}`}>
          <BrandMark className="h-10 w-10 lg:h-14 lg:w-14" />
        </div>
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-5 pb-6 pt-5 sm:px-8 lg:grid lg:grid-cols-[1fr_26rem] lg:items-center lg:gap-10 lg:py-8">
        <div className={`transition-opacity duration-500 lg:self-start lg:pt-6 ${inside ? "opacity-0" : ""}`}>
          <div className="flex items-center justify-center gap-3 lg:justify-start">
            <span className="hidden h-10 w-10 place-items-center rounded-xl bg-indigo-600 lg:grid"><BrandMark className="h-6 w-6" /></span>
            <span className="font-heading text-xl font-bold tracking-tight">WeAISchool</span>
          </div>
          <p className="mt-8 hidden font-heading text-5xl font-bold leading-[1.08] tracking-tight lg:block">Every school.<br />One place.</p>
        </div>

        <main onFocus={(e) => setGuard(secret(e))} onBlur={() => setGuard(false)}
          onInput={(e) => { if ((e.target as HTMLInputElement).type === "email") setTyped((e.target as HTMLInputElement).value.length); }}
          className="sa-glass mx-auto mt-[14.5rem] w-full max-w-[26rem] rounded-[1.75rem] p-6 sm:p-8 lg:mt-0">
          {inside ? (
            <div role="status" className="grid place-items-center py-14 text-center">
              <span className="sa-check grid h-16 w-16 place-items-center rounded-full bg-amber-300 text-slate-950"><Check className="h-8 w-8" strokeWidth={3} aria-hidden="true" /></span>
              <h1 className="mt-5 font-heading text-2xl font-bold">Welcome, {welcome}</h1>
              <p className="mt-1 text-sm text-slate-300">Opening your panel…</p>
            </div>
          ) : (<>
            <h1 className="font-heading text-2xl font-bold tracking-tight">{title}</h1>
            <p className="mb-6 mt-1 text-sm text-slate-300">{sub}</p>
            {children}
          </>)}
          <p className="mt-6 text-center text-xs text-slate-400">© 2026 WeAISchool Tec</p>
        </main>
      </div>

      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-slate-50 transition-opacity duration-500 ease-in ${inside ? "opacity-100 delay-700" : "opacity-0"}`} />
    </div>
  );
}
