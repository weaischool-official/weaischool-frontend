// Branches of a school (backend app/routers/branches.py). Only the school's main admin gets `items` and can switch.
import { queryOptions } from "@tanstack/react-query";
import api, { switchSchool } from "@/lib/api";
import { authStorage } from "@/lib/authStorage";
import { useAuthStore } from "@/store/authStore";

export type Branch = {
  id: string; name: string; slug: string; is_main: boolean; open: boolean; closed: boolean; // closed: by the school itself
  school_name: string; email: string; phone: string; address: string | null; city: string | null; state: string | null; pincode: string | null;
  board_type: string | null; affiliation_number: string | null; established_year: number | null;
  students: number; staff: number; principals: string[]; management: number; classes: number;
};
export type Branches = {
  current: { id: string; name: string; slug: string; is_branch: boolean };
  can_manage: boolean; limit: number; items: Branch[];
};

export const branchesQuery = queryOptions({
  queryKey: ["branches"],
  queryFn: () => api.get("/branches").then((r) => {
    const data = r.data as Branches;
    data.items.forEach((b) => authStorage.shareWith(b.slug)); // so a branch's own link opens with this login
    return data;
  }),
  staleTime: 30_000,
  refetchOnWindowFocus: true, // another tab may have opened another branch
});

/** Opens a branch at one of its pages. A full page load, so nothing of the old branch can stay on screen or in memory. */
export async function openBranch(b: { id: string; slug: string }, page = "dashboard") {
  await switchSchool(b.id);
  for (const k of [`tenant_id_${b.slug}`, "tenant_id", "tenantId"]) localStorage.setItem(k, b.id);
  authStorage.shareWith(b.slug, true);
  const { user, setUser } = useAuthStore.getState();
  if (user) setUser({ ...user, tenant_id: b.id });
  window.location.assign(`/school/${b.slug}/${page}`);
}
