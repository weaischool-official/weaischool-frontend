// What the open page asked the server for and did not get. Without this a failed load looks like "No staff yet" or "₹0".
import { useSyncExternalStore } from "react";

let failed: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const set = (next: ReadonlySet<string>) => { failed = next; listeners.forEach((l) => l()); };

/** Called for every answer in lib/api.ts. status: undefined = the server could not be reached. */
export function noteLoad(method: string | undefined, url: string | undefined, status: number | undefined) {
  if ((method || "get").toLowerCase() !== "get" || !url) return;
  const key = url.split("?")[0].replace(/^https?:\/\/[^/]+(\/api\/v1)?/, "");
  const bad = status === undefined || status >= 500;
  if (bad === failed.has(key)) return;
  const next = new Set(failed);
  if (bad) next.add(key); else next.delete(key);
  set(next);
}
export const forgetLoadFailures = () => { if (failed.size) set(new Set()); };
export const useLoadFailed = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => failed.size > 0, () => false);
