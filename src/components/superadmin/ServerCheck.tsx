"use client";

// "Is it the server, my internet or my browser?" Runs in this browser only, so it also works while the server is down
// (every other card in God Mode comes from the server itself).
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { API_BASE_URL, authApi, healthApi } from "@/lib/api";

const HEALTH = `${API_BASE_URL.replace("/api/v1", "")}/health`;

type Answer = { ok: boolean; ms: number; code?: number }; // code: the server did answer, with this number
type Verdict = "fine" | "blocked" | "broken" | "silent" | "offline";

async function ask(call: () => Promise<unknown>): Promise<Answer> {
  const start = performance.now();
  const ms = () => Math.round(performance.now() - start);
  try {
    await Promise.race([call(), new Promise((_, no) => setTimeout(() => no(new Error("too slow")), 20_000))]);
    return { ok: true, ms: ms() };
  } catch (e) {
    const code = (e as { response?: { status?: number } })?.response?.status;
    return { ok: !!code && code < 500, ms: ms(), code };
  }
}

async function check() {
  const [site, health, request] = await Promise.all([
    ask(() => fetch(`/favicon.ico?${Date.now()}`, { cache: "no-store" })),
    ask(() => healthApi.check()),
    ask(() => authApi.me()),
  ]);
  const verdict: Verdict = request.ok ? (health.ok ? "fine" : "blocked")
    : request.code || health.ok ? "broken" : site.ok ? "silent" : "offline";
  return { site, health, request, verdict };
}

const link = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noreferrer" className="break-all font-medium text-indigo-600 underline">{text}</a>
);

const HELP: Record<Verdict, { title: string; box: string; steps: React.ReactNode[] }> = {
  fine: { title: "All good. The server answers this browser.", box: "bg-green-50 border-green-200 text-green-900", steps: [] },
  blocked: {
    title: "The server is fine. This browser blocks one address of it.", box: "bg-amber-50 border-amber-200 text-amber-900",
    steps: ["Nothing is broken, you can keep working.",
      "To clear it: turn off Brave Shields or the ad blocker for this website, then press Ctrl + Shift + R."],
  },
  broken: {
    title: "The server is on, but it cannot finish requests. Usually the database.", box: "bg-red-50 border-red-200 text-red-900",
    steps: [<>Open {link("https://supabase.com/dashboard", "Supabase")}. If the project says Paused, press Restore.</>,
      <>Open {link("https://dashboard.render.com", "Render")}, choose the backend, then Logs. Send the red lines to your developer.</>,
      "If it began right after an update: in Render open Events and press Rollback on the last good one."],
  },
  silent: {
    title: "The server does not answer this browser.", box: "bg-red-50 border-red-200 text-red-900",
    steps: ["Wait 1 to 2 minutes. After an update, or when nobody used it for a while, the server needs time to start.",
      <>On your phone, with mobile data, open {link(HEALTH, HEALTH.replace("https://", ""))}. If it says &quot;healthy&quot;, the server is fine and this computer blocks it: try another browser or turn off the blocker.</>,
      <>If the phone cannot open it either: open {link("https://dashboard.render.com", "Render")}, choose the backend, then Manual Deploy and Restart service.</>,
      <>Still nothing: look at {link("https://status.render.com", "Render's own status page")}. If it began right after an update, press Rollback in Events.</>],
  },
  offline: {
    title: "This computer has no internet.", box: "bg-red-50 border-red-200 text-red-900",
    steps: ["Check the Wi-Fi or cable. Schools are not affected by this."],
  },
};

export function ServerCheck() {
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["gm-server-check"], queryFn: check, staleTime: 0, networkMode: "always",
    refetchInterval: (q) => (q.state.data && q.state.data.verdict !== "fine" ? 15_000 : 60_000),
  });
  const help = data && HELP[data.verdict];
  const rows: [string, Answer | undefined][] = [["Internet and website", data?.site], ["Server is on", data?.health], ["Server does its work", data?.request]];
  return (
    <section className="bg-white border border-slate-200 rounded-xl">
      <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-slate-100">
        <h2 className="font-semibold text-slate-900 text-sm">Server check from this browser</h2>
        <button type="button" onClick={() => refetch()} disabled={isFetching} className="text-xs text-slate-600 flex items-center gap-1 hover:text-slate-900 disabled:opacity-60">
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" /> Check again
        </button>
      </div>
      <div className="p-5 space-y-3">
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {rows.map(([name, a]) => (
            <li key={name} className="flex items-center gap-1.5 text-sm text-slate-700">
              {!a ? <Loader2 className="w-4 h-4 animate-spin text-slate-400" aria-hidden="true" />
                : a.ok ? <CheckCircle2 className="w-4 h-4 text-green-600" aria-hidden="true" /> : <XCircle className="w-4 h-4 text-red-600" aria-hidden="true" />}
              {name}
              <span className="text-xs text-slate-500">{!a ? "checking" : a.ok ? `yes · ${a.ms} ms` : a.code ? `error ${a.code}` : "no answer"}</span>
            </li>
          ))}
        </ul>
        <div role="status">
          {help && (
            <div className={`rounded-lg border px-4 py-3 text-sm ${help.box}`}>
              <p className="font-medium">{help.title}</p>
              {help.steps.length > 0 && <ol className="mt-2 list-decimal space-y-1 pl-5">{help.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
