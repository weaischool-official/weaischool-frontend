"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Check, ChevronDown, Loader2, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { branchesQuery, openBranch, type Branch } from "@/lib/branches";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const place = (b: Branch) => [b.is_main ? "Main school" : "Branch", b.city].filter(Boolean).join(" · ");

/** Top bar: which branch is open; the school's main admin switches here. Nothing for a school without branches. */
export function BranchSwitcher({ fallback }: { fallback: React.ReactNode }) {
  const { slug } = useParams<{ slug: string }>();
  const page = usePathname()?.split("/")[3] || "dashboard";
  const qc = useQueryClient();
  const { data } = useQuery(branchesQuery);
  const [opening, setOpening] = useState("");

  // Another tab signed in or switched: ask again which branch is open. Somebody else signed in at this school:
  // show their panel, not the first person's with the other login behind it
  useEffect(() => {
    const changed = (e: StorageEvent) => {
      if (e.key === `login_of:${slug}` && e.newValue !== e.oldValue) window.location.reload();
      else if (e.key?.startsWith("access_token:") && e.newValue) qc.invalidateQueries({ queryKey: branchesQuery.queryKey });
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [qc, slug]);

  const go = async (b: Branch, to: string) => {
    setOpening(b.name);
    try {
      await openBranch(b, to);
    } catch (e) {
      setOpening("");
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Could not open the branch. Please try again.");
    }
  };

  if (!data) return fallback;
  const { current, items } = data;
  const here = items.find((b) => b.slug === slug);

  // Overlays go to <body>: the header is below the sidebar
  if (opening) return createPortal(
    <div role="status" className="fixed inset-0 z-[60] grid place-items-center bg-slate-50">
      <div className="flex flex-col items-center gap-3 px-6 text-center text-slate-600">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
        <p className="text-sm">Opening <b className="font-semibold text-slate-900">{opening}</b>...</p>
      </div>
    </div>, document.body);

  // This page's address is one branch, the login is open in another (a second tab, or a saved link)
  if (current.slug !== slug) return createPortal(
    <div role="alertdialog" aria-modal="true" aria-labelledby="branch-changed" className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/60 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center">
        <h2 id="branch-changed" className="text-lg font-semibold text-slate-900">{current.name} is open now</h2>
        <p className="mt-1 text-sm text-slate-600">This page belongs to {here ? here.name : "another school"}, so nothing can be saved here.</p>
        <div className="mt-5 grid gap-2">
          <a href={`/school/${current.slug}/dashboard`} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Go to {current.name}</a>
          {here?.open && (
            <button type="button" onClick={() => go(here, page)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Switch to {here.name}</button>
          )}
          {!here && (
            <a href={`/school/${slug}/login`} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Sign in to this school</a>
          )}
        </div>
      </div>
    </div>, document.body);

  // On a phone it gets a line of its own under the header buttons, so the name is readable
  const line = "min-w-0 order-last basis-full sm:order-none sm:flex-1 sm:basis-0";
  const box = "inline-flex max-w-full items-center gap-2 min-w-0 h-10 rounded-lg px-2.5 text-left";
  const label = (
    <>
      <Building2 className="w-4 h-4 flex-shrink-0 text-indigo-600" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold leading-tight text-slate-900">{current.name}</span>
        <span className="block truncate text-[11px] leading-tight text-slate-500">{current.is_branch ? "Branch" : "Main school"}</span>
      </span>
    </>
  );
  if (items.length < 2) return current.is_branch ? <div data-branch className={line}><div className={box}>{label}</div></div> : fallback;

  return (
    <div data-branch className={line}>
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`${current.name} is open. Switch branch`}
        className={`${box} w-full sm:w-auto border border-slate-200 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}>
        {label}
        <ChevronDown className="ml-auto w-4 h-4 flex-shrink-0 text-slate-400" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72 max-w-[calc(100vw-2rem)]">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-slate-500 font-normal">Switch branch</DropdownMenuLabel>
          {items.map((b) => (
            <DropdownMenuItem key={b.id} disabled={!b.open || b.id === current.id} onClick={() => go(b, page)}
              className={`cursor-pointer gap-3 py-2 ${b.id === current.id ? "bg-indigo-50 data-disabled:opacity-100" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-slate-900">{b.name}</span>
                <span className="block truncate text-xs text-slate-500">{place(b)}{b.open ? "" : " · Closed"}</span>
              </span>
              {b.id === current.id && <Check className="w-4 h-4 text-indigo-600" aria-label="Open now" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="cursor-pointer" render={<Link href={`/school/${slug}/branches`} />}>
          <Settings2 className="w-4 h-4 mr-2" />Manage branches
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    </div>
  );
}
