// School modules switched on/off by the Super Admin (backend: app/utils/modules.py)
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import api from "@/lib/api";

export type ModuleState = { key: string; label: string; plan: "basic" | "advanced"; needs: string | null; on: boolean };

// School panel page (URL segment) -> module key; pages not listed are core and always shown
export const PAGE_MODULES: Record<string, string> = {
  attendance: "attendance", fees: "fees", exams: "exams", timetable: "timetable", substitutes: "timetable",
  notices: "notices", holidays: "holidays", events: "holidays", leaves: "leaves", complaints: "complaints", gate: "gate", library: "library",
  print: "print", admissions: "admissions", expenses: "expenses", salaries: "salary", inventory: "inventory",
  sales: "item_sales", "finance-reports": "finance_reports", udise: "udise", transport: "transport", messages: "messages", syllabus: "homework", homework: "homework", "lesson-plans": "homework", ai: "ai_tools",
};

export const modulesQuery = (id?: string) => queryOptions({
  queryKey: ["modules", id ?? "me"],
  queryFn: () =>
    api.get("/auth/modules", { params: id ? { tenant_id: id } : {} })
      .then((r) => r.data.modules as ModuleState[]),
  staleTime: 60_000,
});

/** Own school's switches; Super Admin passes a school id to see that school's. */
export function useModules(tenantId?: string, enabled = true) {
  // Super Admin inside /school/[slug]: ask for the school being viewed (school users always get their own)
  const { slug } = useParams<{ slug?: string }>() ?? {};
  const id = tenantId ?? (slug && typeof window !== "undefined" ? localStorage.getItem(`tenant_id_${slug}`) ?? undefined : undefined);
  return useQuery({ ...modulesQuery(id), enabled });
}

/** True while loading or when the module is on (never hide things by mistake). */
export function moduleOn(list: ModuleState[] | undefined, key: string | undefined) {
  if (!key || !list) return true;
  return list.find((m) => m.key === key)?.on !== false;
}

/** Is the school panel page (e.g. "fees", "salaries") switched on? */
export function pageOn(list: ModuleState[] | undefined, page: string) {
  return moduleOn(list, PAGE_MODULES[page]);
}
