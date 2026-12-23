// Super Admin team members: which panel sections this login may open (backend app/utils/sa_members.py).
// Owner: sa_sections = null → everything. The backend blocks the rest too; this only hides it.
import { useQuery } from "@tanstack/react-query";
import { authApi } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";

export type Level = "view" | "edit";
export type Sections = Record<string, Level> | null;

// Page path → section key. "owner" = never given to a member.
export const PAGE_SECTIONS: [string, string][] = [
  ["/dashboard", "dashboard"],
  ["/schools", "schools"],
  ["/apps", "apps"],
  ["/finance", "finance"],
  ["/ai", "owner"],
  ["/god-mode", "owner"],
  ["/activity", "owner"],
  ["/settings", "owner"],
  ["/members", "owner"],
];

export const sectionFor = (path: string) =>
  PAGE_SECTIONS.find(([p]) => path === p || path.startsWith(p + "/"))?.[1];

export const canOpen = (sections: Sections, section?: string) =>
  sections === null || (!!section && section !== "owner" && !!sections[section]);

export function useSaSections() {
  const userId = useAuthStore((s) => s.user?.id); // a new login in the same tab must not reuse the old answer
  return useQuery({
    queryKey: ["sa-me", userId],
    queryFn: async () => ((await authApi.me()).data.sa_sections ?? null) as Sections,
    staleTime: 60_000,
    enabled: !!userId, // after logout there is no login to ask about
  });
}
