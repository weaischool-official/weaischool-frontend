"use client";

// Super Admin team member: a page whose section is not given is not shown (the backend refuses its API anyway).
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Eye, Loader2, Lock } from "lucide-react";
import { canOpen, PAGE_SECTIONS, sectionFor, useSaSections } from "@/lib/saAccess";

export function PageGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: sections, isError } = useSaSections();
  const section = sectionFor(pathname);
  const allowed = sections !== undefined && canOpen(sections, section);
  const first = sections ? PAGE_SECTIONS.find(([, s]) => canOpen(sections, s))?.[0] : undefined;

  useEffect(() => {
    if (sections !== undefined && !allowed && first) router.replace(first); // e.g. after login to /dashboard
  }, [sections, allowed, first, router]);

  if (sections === undefined) {
    if (isError) return <>{children}</>; // /auth/me failed: the page's own calls show the error / log out
    return <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" /></div>;
  }
  if (!allowed) {
    return first ? null : (
      <div className="rounded-2xl border border-slate-200 bg-white px-6 py-20 text-center">
        <Lock className="mx-auto h-8 w-8 text-slate-400" />
        <h3 className="mt-3 text-lg font-semibold text-foreground">No sections given to your login yet</h3>
        <p className="mt-2 text-sm text-slate-500">Please ask the owner to give you access.</p>
      </div>
    );
  }
  return (
    <>
      {sections && section && sections[section] === "view" && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          <Eye className="h-4 w-4" /> View only: you can look at this section but changes will be refused.
        </div>
      )}
      {children}
    </>
  );
}
