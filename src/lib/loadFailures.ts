// What the open page asked the server for and did not get. Without this a failed load looks like "No staff yet" or "₹0".
// No React here: lib/api.ts is also read by server files. The hook is in the school panel layout.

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
export const onLoadFailures = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const anyLoadFailed = () => failed.size > 0;
