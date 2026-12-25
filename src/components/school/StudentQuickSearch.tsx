"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Search, X } from "lucide-react";
import { studentApi } from "@/lib/api";

export type Hit = { id: string; full_name: string; admission_number: string; roll_number: string | null; status: string; class_section?: string | null };

// Find any student of the school by name or admission number, without picking a class first.
// Opens the student's page, or hands the student to onPick.
export function StudentQuickSearch({ slug, onPick }: { slug: string; onPick?: (s: Hit) => void }) {
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const { data, isFetching } = useQuery({
    queryKey: ["student-quick-search", term],
    queryFn: () => studentApi.list({ page: 1, per_page: 8, search: term }).then((r) => (r.data?.items || []) as Hit[]),
    enabled: term.length >= 2,
  });

  const show = open && term.length >= 2;

  return (
    <div ref={box} className="relative w-full sm:w-72">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" aria-hidden="true" />
      <input
        type="text"
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        placeholder="Find any student: name or admission no."
        aria-label="Find any student by name or admission number"
        className="w-full h-10 pl-9 pr-8 bg-white border border-slate-300 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />
      {text && (
        <button type="button" onClick={() => { setText(""); setTerm(""); }} aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800">
          <X className="w-4 h-4" />
        </button>
      )}
      {show && (
        <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
          {isFetching && !data ? (
            <p className="flex items-center gap-2 px-3 py-3 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Searching…</p>
          ) : !data?.length ? (
            <p className="px-3 py-3 text-sm text-slate-500">No student found.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {data.map((s) => {
                const row = <>
                    <div className="flex items-center gap-2">
                      <p className="flex-1 min-w-0 text-sm font-medium text-slate-900 truncate">{s.full_name}</p>
                      <span className="flex-shrink-0 text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                        {s.class_section || "No class"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Adm. {s.admission_number}{s.roll_number ? ` · Roll ${s.roll_number}` : ""}
                      {s.status && s.status.toLowerCase() !== "active" ? ` · ${s.status}` : ""}
                    </p>
                </>;
                return (
                  <li key={s.id}>
                    {onPick ? (
                      <button type="button" onClick={() => { setOpen(false); setText(""); setTerm(""); onPick(s); }} className="block w-full px-3 py-2 text-left hover:bg-indigo-50">{row}</button>
                    ) : (
                      <Link href={`/school/${slug}/students/${s.id}`} onClick={() => setOpen(false)} className="block px-3 py-2 hover:bg-indigo-50">{row}</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
