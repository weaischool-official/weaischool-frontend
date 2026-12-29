"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** A 6-digit code from an email, drawn in two halves. One real, see-through input lies over the digits, so pasting and autofill work. */
export function CodeInput({ value, onChange, busy, wrong, id, label }: {
  value: string; onChange: (digits: string) => void; busy?: boolean; wrong?: boolean; id?: string; label?: string;
}) {
  const [focus, setFocus] = useState(false);
  const half = (from: number) => {
    const full = value.length >= from + 3;
    return (
      <div className={cn("flex h-14 flex-1 rounded-full border px-3 transition-colors duration-200",
        wrong ? "border-red-200 bg-red-50 text-red-700" : full ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-slate-100 text-slate-900",
        focus && !full && !wrong && value.length >= from && "border-indigo-400", busy && (from ? "code-wait-right" : "code-wait-left"))}>
        {[0, 1, 2].map((i) => (
          <span key={i} className="grid flex-1 place-items-center font-heading text-xl font-bold">
            {value[from + i] ? <span className="code-digit">{value[from + i]}</span>
              : <span className={focus && value.length === from + i ? "h-6 w-0.5 rounded bg-slate-900 motion-safe:animate-pulse" : "h-1.5 w-1.5 rounded-full bg-slate-400"} />}
          </span>
        ))}
      </div>
    );
  };
  return (
    <div className={cn("relative flex items-center gap-2", wrong && "code-wrong")}>
      <div aria-hidden="true" className="contents">
        {half(0)}
        <span className={cn("w-3 text-center text-xl font-bold", wrong ? "text-red-700" : "text-slate-500")}>{wrong ? "!" : "–"}</span>
        {half(3)}
      </div>
      <input id={id} aria-label={label} aria-invalid={wrong || undefined} autoFocus inputMode="numeric" autoComplete="one-time-code" value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        className="absolute inset-0 w-full cursor-text rounded-full bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent focus-visible:ring-3 focus-visible:ring-indigo-500/30" />
    </div>
  );
}
