// Super Admin Apps: one branded Android app per school, from the one app codebase.
// Set up each school's app (name, package, colours, icon), build it, follow the A-to-Z store checklist,
// and push over-the-air updates. Backend: routers/school_apps.py (/platform/apps/...).

"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bell, CheckCircle2, ChevronDown, Circle, Copy, Download, ExternalLink, Hammer, History, Loader2, RefreshCw, Search, Smartphone, Square, Trash2, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { appsApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadError } from "@/components/shared/LoadError";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const errMsg = (e: Any) => {
  const d = e?.response?.data;
  return d?.error?.message || (Array.isArray(d?.detail) ? d.detail[0]?.msg : d?.detail) || "Something went wrong.";
};
const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const card = "bg-white border border-slate-200 rounded-xl";
const field = "h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700";
const primary = "bg-indigo-600 hover:bg-indigo-700 text-white";
const KIND: Record<string, string> = { build_preview: "Test APK", build_production: "Store AAB", update: "OTA update" };
const STATUS: Record<string, string> = {
  queued: "bg-slate-100 text-slate-600", building: "bg-sky-50 text-sky-700",
  finished: "bg-emerald-50 text-emerald-700", errored: "bg-red-50 text-red-700",
};
const running = (jobs: Any[] = []) => jobs.some((j) => j.status === "queued" || j.status === "building");

const LABEL: Record<string, string> = { queued: "Processing", building: "Processing", finished: "Success", errored: "Failed" };

function Status({ s }: { s: string }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[s] ?? STATUS.queued}`}>{LABEL[s] ?? s}</span>;
}

function Jobs({ jobs, showSchool, onCancel }: { jobs: Any[]; showSchool?: boolean; onCancel?: (id: string) => void }) {
  if (!jobs.length) return <p className="text-sm text-slate-500 px-4 py-6 text-center">No builds or updates yet.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {jobs.map((j) => (
        <li key={j.id} className="px-4 py-3 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium text-slate-800">{KIND[j.kind] ?? j.kind}</span>
          <Status s={j.status} />
          {showSchool && j.schools && <span className="text-slate-500">{j.schools}</span>}
          {j.kind === "update" && j.message && <span className="text-slate-500">“{j.message}”</span>}
          <span className="text-slate-400 text-xs">{when(j.created_at)}</span>
          <span className="ml-auto flex gap-3">
            {onCancel && j.kind !== "update" && (j.status === "queued" || j.status === "building") && (
              <button type="button" onClick={() => onCancel(j.id)} className="text-red-600 inline-flex items-center gap-1">
                <Square className="w-4 h-4" /> Stop
              </button>
            )}
            {j.artifact_url && (
              <a href={j.artifact_url} target="_blank" rel="noreferrer" className="text-indigo-700 inline-flex items-center gap-1">
                <Download className="w-4 h-4" /> Download
              </a>
            )}
            {j.eas_url && (
              <a href={j.eas_url} target="_blank" rel="noreferrer" className="text-slate-600 inline-flex items-center gap-1">
                <ExternalLink className="w-4 h-4" /> Expo
              </a>
            )}
          </span>
          {j.error && <p className="w-full text-xs text-red-600 whitespace-pre-wrap break-words">{j.error}</p>}
          {j.note && <p className="w-full text-xs text-amber-700 whitespace-pre-wrap break-words">{j.note}</p>}
        </li>
      ))}
    </ul>
  );
}

// Slide-down history inside the "Push an update" card: every build and OTA push of one school.
// Its data is the school query, which polls every 15 s while a job runs.
function HistorySection({ jobs, open }: { jobs: Any[]; open: boolean }) {
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const day = (s: string) => new Date(s).toLocaleDateString("en-CA"); // YYYY-MM-DD in the browser's time zone
  const needle = q.trim().toLowerCase();
  const shown = jobs.filter((j) => {
    const d = day(j.created_at);
    if (from && d < from) return false;
    if (from ? d > (to || from) : to && d > to) return false; // one date = that day only
    return !needle || [KIND[j.kind] ?? j.kind, j.schools, j.message, j.by, j.status]
      .some((v) => v && String(v).toLowerCase().includes(needle));
  });
  const live = (j: Any) => j.status === "queued" || j.status === "building";
  return (
    <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`} aria-hidden={!open} inert={!open}>
      <div className="overflow-hidden">
      <div className="mt-3 pt-3 border-t border-slate-200 space-y-3">
        <div>
          <p className="font-medium text-slate-800 flex items-center gap-2"><History className="w-4 h-4" /> Update and build history</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {running(jobs) ? "Something is processing. This list refreshes by itself every 15 seconds." : "Newest first."}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search kind, message, who…" className="h-9 pl-8" />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600 sm:w-96">
            <input type="date" aria-label="Date (from)" value={from} onChange={(e) => setFrom(e.target.value)} className={field} />
            <span>to</span>
            <input type="date" aria-label="To date (optional)" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={field} />
            {(from || to || q) && <button type="button" onClick={() => { setQ(""); setFrom(""); setTo(""); }} className="text-indigo-700 whitespace-nowrap">Clear</button>}
          </div>
        </div>
        <ul className="max-h-96 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 px-3">
          {!shown.length && <li className="py-8 text-center text-slate-500">{jobs.length ? "Nothing matches." : "No builds or updates yet."}</li>}
          {shown.map((j) => (
            <li key={j.id} className="py-3 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-800">{KIND[j.kind] ?? j.kind}</span>
                {live(j)
                  ? <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium bg-sky-50 text-sky-700"><Loader2 className="w-3 h-3 animate-spin" /> Processing</span>
                  : j.status === "finished"
                    ? <span className="rounded-full px-2 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-700">Success</span>
                    : <span className="rounded-full px-2 py-0.5 text-xs font-medium bg-red-50 text-red-700">Failed</span>}
                <span className="ml-auto text-xs text-slate-500 whitespace-nowrap">
                  {new Date(j.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                </span>
              </div>
              {j.message && <p className="text-slate-600">“{j.message}”</p>}
              <p className="text-xs text-slate-500">
                {j.by ? `By ${j.by}` : "By —"}
                {j.kind === "update" && j.schools?.includes(",") && <> · sent to {j.schools.split(",").length} apps</>}
              </p>
              <div className="flex gap-3 text-xs">
                {j.artifact_url && <a href={j.artifact_url} target="_blank" rel="noreferrer" className="text-indigo-700 inline-flex items-center gap-1"><Download className="w-3 h-3" /> Download</a>}
                {j.eas_url && <a href={j.eas_url} target="_blank" rel="noreferrer" className="text-slate-600 inline-flex items-center gap-1"><ExternalLink className="w-3 h-3" /> Expo</a>}
              </div>
              {j.error && <p className="text-xs text-red-600 whitespace-pre-wrap break-words">{j.error}</p>}
              {j.note && <p className="text-xs text-amber-700 whitespace-pre-wrap break-words">{j.note}</p>}
            </li>
          ))}
        </ul>
      </div>
      </div>
    </div>
  );
}

function SetupCard({ setup }: { setup: Any }) {
  const items = [
    ["github", "GITHUB_DISPATCH_TOKEN on Render", "a GitHub fine-grained token with Actions: read & write on " + setup.repo],
    ["build_key", "APP_BUILD_KEY on Render and in GitHub secrets", "the same random value in both places"],
    ["eas_webhook", "EAS_WEBHOOK_SECRET on Render", "and an EAS build webhook to …/platform/apps/eas-webhook with the same secret"],
  ];
  const ready = items.every(([k]) => setup[k]);
  return (
    <div className={`${card} p-4`}>
      <p className="font-medium text-slate-800">{ready ? "Builds are connected" : "Builds are not connected yet"}</p>
      <ul className="mt-2 space-y-1 text-sm">
        {items.map(([k, label, hint]) => (
          <li key={k} className="flex gap-2 items-start">
            {setup[k] ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /> : <XCircle className="w-4 h-4 mt-0.5 text-red-500 shrink-0" />}
            <span><span className="text-slate-800">{label}</span> <span className="text-slate-500">— {hint}</span></span>
          </li>
        ))}
        <li className="text-slate-500 pl-6">Also needed once: EXPO_TOKEN in GitHub secrets of {setup.repo}.</li>
      </ul>
    </div>
  );
}

function Open({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer"
       className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 border border-indigo-200 rounded-md px-2 h-7 hover:bg-indigo-50 whitespace-nowrap">
      {children} <ExternalLink className="w-3 h-3" />
    </a>
  );
}

// One Firebase project holds every school's Android package; its google-services.json goes into every build.
function FirebaseCard({ firebase, links }: { firebase: Any; links: Any }) {
  const qc = useQueryClient();
  const upload = useMutation({
    mutationFn: (file: File) => appsApi.uploadFirebase(file),
    onSuccess: (r) => { toast.success(`google-services.json saved: ${r.data.packages.length} app(s)`); qc.invalidateQueries({ queryKey: ["apps"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className={`${card} p-4 space-y-3`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="font-medium text-slate-800 flex items-center gap-2">
            {firebase ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-red-500" />}
            Push notifications (Firebase)
          </p>
          <p className="text-sm text-slate-500 mt-1">
            {firebase
              ? <>Project <span className="font-mono">{firebase.project_id}</span> · {firebase.packages.length} app(s): <span className="font-mono text-xs">{firebase.packages.join(", ")}</span> · uploaded {when(firebase.uploaded_at)}</>
              : "Not set up. Apps build without push notifications until google-services.json is uploaded."}
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm px-3 h-9 rounded-md border border-slate-300 cursor-pointer hover:bg-slate-50">
          <Upload className="w-4 h-4" /> {upload.isPending ? "Uploading…" : "Upload google-services.json"}
          <input type="file" accept=".json,application/json" className="sr-only" disabled={upload.isPending}
                 onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = ""; }} />
        </label>
      </div>
      <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
        <li>For every new school app: in Firebase, <b>Add app → Android</b> with its package name, then download <b>google-services.json</b> and upload it here (one file lists every school).</li>
        <li>Once only: Firebase <b>Service accounts → Generate new private key</b>. It is a secret: upload it only on Expo, never here.</li>
        <li>For every new school app: on Expo <b>Credentials</b>, pick the package and add that key under <b>FCM V1 service account key</b>.</li>
      </ol>
      <div className="flex gap-2 flex-wrap">
        <Open href={links.firebase}>Firebase: add app / download file</Open>
        <Open href={links.firebase_keys}>Firebase: service account key</Open>
        <Open href={links.fcm_key}>Expo: credentials</Open>
        <Open href={links.github_runs}>GitHub: build runs</Open>
      </div>
    </div>
  );
}

// Registered phones and a test notification to one login: proves Firebase + the Expo FCM key work for this app.
function PushCard({ tenantId }: { tenantId: string }) {
  const [email, setEmail] = useState("");
  const { data, refetch, isFetching } = useQuery({
    queryKey: ["app-devices", tenantId],
    queryFn: async () => (await appsApi.devices(tenantId)).data,
  });
  const send = useMutation({
    mutationFn: () => appsApi.testPush(tenantId, email.trim()),
    onSuccess: (r) => {
      const { sent, phones, errors } = r.data;
      if (errors?.length) toast.error(`Expo refused: ${errors[0]}`);
      else if (!sent) toast.error("Expo did not accept the message. Try again in a minute.");
      else toast.success(`Test sent to ${sent} of ${phones} phone(s). Check the phone.`);
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className={`${card} p-4 space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-slate-800 flex items-center gap-2"><Bell className="w-4 h-4 text-indigo-600" /> Push notifications</p>
        <button type="button" onClick={() => refetch()} className="text-xs text-slate-500 inline-flex items-center gap-1">
          <RefreshCw className={`w-3 h-3 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>
      <p className="text-sm text-slate-600">
        {data ? (data.phones
          ? <>Phones registered: <b>{data.phones}</b> ({data.roles.map((r: Any) => `${r.role.toLowerCase().replace("_", " ")} ${r.phones}`).join(", ")})</>
          : "No phone registered yet. A phone registers when someone logs in on a build with Firebase and allows notifications.")
          : "Loading…"}
      </p>
      <div className="flex gap-2">
        <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Login email to test" className="h-9" />
        <Button variant="outline" disabled={!email.trim() || send.isPending} onClick={() => send.mutate()}>
          {send.isPending ? "Sending…" : "Send test"}
        </Button>
      </div>
    </div>
  );
}

function L({ t, children, hint }: { t: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="text-xs text-slate-600 space-y-1 block">
      <span className="block font-medium">{t}</span>{children}{hint && <span className="block text-slate-500">{hint}</span>}
    </label>
  );
}

// One numbered setup step: done (green), next (highlighted) or waiting.
function Step({ n, title, done, current, auto, children }: {
  n: number; title: string; done: boolean; current: boolean; auto?: boolean; children: React.ReactNode;
}) {
  return (
    <div className={`${card} p-4 flex gap-4 ${current ? "ring-2 ring-indigo-500 border-indigo-200" : ""}`}>
      <div className={`w-8 h-8 shrink-0 rounded-full grid place-items-center text-sm font-semibold ${
        done ? "bg-emerald-100 text-emerald-700" : current ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"}`}>
        {done ? <CheckCircle2 className="w-5 h-5" /> : n}
      </div>
      <div className="flex-1 min-w-0 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-medium text-slate-900">{title}</p>
          {done && <span className="text-xs rounded-full px-2 py-0.5 bg-emerald-50 text-emerald-700">Done</span>}
          {current && <span className="text-xs rounded-full px-2 py-0.5 bg-indigo-50 text-indigo-700">Next step</span>}
          {auto && !done && <span className="text-xs rounded-full px-2 py-0.5 bg-slate-100 text-slate-500">Ticks itself</span>}
        </div>
        {children}
      </div>
    </div>
  );
}

function CopyBtn({ text, label }: { text: string; label: string }) {
  return (
    <button type="button" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`))}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 border border-slate-200 rounded-md px-2 h-7 hover:bg-slate-50">
      <Copy className="w-3 h-3" /> {label}
    </button>
  );
}

function AppDetail({ tenantId, onClose }: { tenantId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: d, isError, refetch } = useQuery({
    queryKey: ["app", tenantId],
    queryFn: async () => (await appsApi.get(tenantId)).data,
    refetchInterval: (q) => (running(q.state.data?.jobs) ? 15000 : false),
  });
  const { data: iconUrl } = useQuery({
    queryKey: ["app-icon", tenantId, d?.has_icon],
    enabled: !!d?.has_icon,
    queryFn: async () => URL.createObjectURL((await appsApi.icon(tenantId)).data),
  });
  const [f, setF] = useState<Any>(null);
  // Compared as text: a build's progress or a ticked step reloads `d`, and must not wipe what is being typed
  const saved = d && JSON.stringify({ app_name: d.app_name, short_name: d.short_name ?? "", tagline: d.tagline ?? "", package_name: d.package_name,
    primary_color: d.primary_color, secondary_color: d.secondary_color, play_account_email: d.play_account_email ?? "",
    play_url: d.play_url ?? "", notes: d.notes ?? "" });
  useEffect(() => { if (saved) setF(JSON.parse(saved)); }, [saved]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["app", tenantId] }); qc.invalidateQueries({ queryKey: ["apps"] }); };
  const save = useMutation({
    mutationFn: () => appsApi.save(tenantId, f),
    onSuccess: () => { toast.success("Saved"); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const icon = useMutation({
    mutationFn: (file: File) => appsApi.uploadIcon(tenantId, file),
    onSuccess: () => { toast.success("Icon uploaded"); refresh(); qc.invalidateQueries({ queryKey: ["app-icon", tenantId] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const firebaseUpload = useMutation({
    mutationFn: (file: File) => appsApi.uploadFirebase(file),
    onSuccess: (r) => { toast.success(`google-services.json saved: ${r.data.packages.length} app(s)`); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const tick = useMutation({
    mutationFn: ({ key, done }: { key: string; done: boolean }) => appsApi.tick(tenantId, key, done),
    onSuccess: () => refresh(),
    onError: (e) => toast.error(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: (jobId: string) => appsApi.cancelJob(tenantId, jobId),
    onSuccess: () => { toast.success("Build stopped in the panel"); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const remove = useMutation({
    mutationFn: () => appsApi.remove(tenantId),
    onSuccess: () => { toast.success("App setup deleted"); qc.invalidateQueries({ queryKey: ["apps"] }); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const [updating, setUpdating] = useState(false);
  const [history, setHistory] = useState(false);
  const [msg, setMsg] = useState("");
  const update = useMutation({
    mutationFn: () => appsApi.update(msg.trim(), [tenantId]),
    onSuccess: () => { toast.success("Update started for this app"); setUpdating(false); setMsg(""); refresh(); },
    onError: (e) => { toast.error(errMsg(e)); refresh(); },
  });
  const build = useMutation({
    mutationFn: (profile: "preview" | "production") => appsApi.build(tenantId, profile),
    onSuccess: () => { toast.success("Build started. It takes about 10–30 minutes."); refresh(); },
    onError: (e) => { toast.error(errMsg(e)); refresh(); },
  });

  if (isError && !d) return <LoadError onRetry={refetch} />;
  if (!d || !f) return <div className={`${card} h-64 animate-pulse bg-slate-50`} />;
  const set = (k: string) => (e: Any) => setF({ ...f, [k]: e.target.value });
  const busy = running(d.jobs.filter((j: Any) => j.kind !== "update")); // a running OTA update does not block builds
  const step = (k: string) => d.checklist.find((c: Any) => c.key === k) ?? {};
  const done = (k: string) => !!step(k).done;
  const PLAY = ["play_account", "play_access", "play_app", "uploaded", "listing", "live"];
  // Setup order; the first step not done is the "next step"
  const order = ["details", "firebase", "fcm_key", "keystore", "test_build", "test_ok", "store_build", "play"];
  const isDone = (k: string) => (k === "play" ? PLAY.every(done) : done(k));
  const next = order.find((k) => !isDone(k));
  const stepsDone = d.checklist.filter((c: Any) => c.done).length;
  const lastJob = (kind: string) => d.jobs.find((j: Any) => j.kind === kind);
  const canBuild = !d.legacy && d.has_icon && !busy && !build.isPending;
  const markBtn = (k: string) => (
    <Button size="sm" variant={done(k) ? "ghost" : "outline"} disabled={!d.saved || tick.isPending}
            onClick={() => tick.mutate({ key: k, done: !done(k) })}>
      {done(k) ? "Undo" : <><CheckCircle2 className="w-4 h-4 mr-1" /> Mark as done</>}
    </Button>
  );
  const jobLine = (j: Any) => j && (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className="text-slate-500">Last build:</span> <Status s={j.status} />
      <span className="text-slate-400 text-xs">{when(j.created_at)}</span>
      {j.artifact_url && <a href={j.artifact_url} target="_blank" rel="noreferrer" className="text-indigo-700 inline-flex items-center gap-1"><Download className="w-4 h-4" /> Download</a>}
      {(j.status === "queued" || j.status === "building") && <button type="button" onClick={() => cancel.mutate(j.id)} className="text-red-600 inline-flex items-center gap-1"><Square className="w-4 h-4" /> Stop</button>}
      {j.error && <p className="w-full text-xs text-red-600 whitespace-pre-wrap break-words">{j.error}</p>}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header: back, app, progress */}
      <div className={`${card} p-4 space-y-3`}>
        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="outline" size="sm" onClick={onClose}><ArrowLeft className="w-4 h-4 mr-1" /> All apps</Button>
          {iconUrl
            ? <img src={iconUrl} alt="App icon" className="w-10 h-10 rounded-xl border border-slate-200" />
            : <div className="w-10 h-10 rounded-xl border border-dashed border-slate-300 grid place-items-center text-slate-400"><Smartphone className="w-5 h-5" /></div>}
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 truncate">{d.school_name}</p>
            <p className="text-xs text-slate-500 font-mono truncate">{d.package_name}</p>
          </div>
          <p className="ml-auto text-sm text-slate-600">{stepsDone} of {d.checklist.length} steps done</p>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full bg-emerald-500" style={{ width: `${(stepsDone / d.checklist.length) * 100}%` }} />
        </div>
        {d.legacy && <p className="text-xs text-amber-700">This app is already live on the Play Store and is still built by hand, so it is not built or updated from here yet.</p>}
        {busy && <p className="text-xs text-sky-700">A build is running. This page refreshes by itself.</p>}
      </div>

      <p className="text-sm font-medium text-slate-500 uppercase tracking-wide pt-2">Set up and test</p>

      <Step n={1} title="App details and icon" done={done("details")} current={next === "details"}>
        <div className="flex items-center gap-4">
          {iconUrl
            ? <img src={iconUrl} alt="App icon" className="w-16 h-16 rounded-2xl border border-slate-200" />
            : <div className="w-16 h-16 rounded-2xl border border-dashed border-slate-300 grid place-items-center text-slate-400"><Smartphone className="w-6 h-6" /></div>}
          <label className={`inline-flex items-center gap-2 text-sm px-3 h-9 rounded-md border border-slate-300 ${d.saved ? "cursor-pointer hover:bg-slate-50" : "opacity-50 cursor-not-allowed"}`}>
            <Upload className="w-4 h-4" /> {icon.isPending ? "Uploading…" : "Upload icon"}
            <input type="file" accept="image/png,image/jpeg" className="sr-only" disabled={!d.saved || icon.isPending}
                   onChange={(e) => { const file = e.target.files?.[0]; if (file) icon.mutate(file); e.target.value = ""; }} />
          </label>
          <span className="text-xs text-slate-500">{d.saved ? "Square logo, 1024 × 1024 PNG best" : "Save the details first, then upload the icon"}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <L t="App name (Play Store and inside the app)" hint="Up to 30 characters"><Input value={f.app_name} maxLength={30} onChange={set("app_name")} className="h-9" /></L>
          <L t="Short name" hint="Shown under the icon on the phone"><Input value={f.short_name} maxLength={12} onChange={set("short_name")} className="h-9" /></L>
          <L t="Package name" hint={d.package_locked ? "Locked: the Play Store ties the app to it" : "Cannot change after the first build"}>
            <Input value={f.package_name} disabled={d.package_locked} onChange={set("package_name")} className="h-9 font-mono" />
          </L>
          <L t="Tagline"><Input value={f.tagline} maxLength={80} onChange={set("tagline")} className="h-9" /></L>
          <L t="Main colour"><div className="flex gap-2"><input type="color" value={f.primary_color} onChange={set("primary_color")} className="h-9 w-12 rounded border border-slate-300" /><Input value={f.primary_color} onChange={set("primary_color")} className="h-9 font-mono" /></div></L>
          <L t="Second colour"><div className="flex gap-2"><input type="color" value={f.secondary_color} onChange={set("secondary_color")} className="h-9 w-12 rounded border border-slate-300" /><Input value={f.secondary_color} onChange={set("secondary_color")} className="h-9 font-mono" /></div></L>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={() => save.mutate()} disabled={save.isPending} className={primary}>{save.isPending ? "Saving…" : "Save details"}</Button>
          {d.saved && !d.built && !d.legacy && (
            <Button variant="outline" className="text-red-600" disabled={remove.isPending || busy}
                    onClick={() => { if (window.confirm(`Delete the app setup of ${d.school_name}? The school itself is not touched.`)) remove.mutate(); }}>
              <Trash2 className="w-4 h-4 mr-1" /> Delete app setup
            </Button>
          )}
        </div>
      </Step>

      <Step n={2} title="Add the app in Firebase (push notifications)" done={done("firebase")} current={next === "firebase"} auto>
        <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
          <li>Open Firebase, click <b>Add app → Android</b> and paste the package name <span className="font-mono text-xs">{d.package_name}</span>.</li>
          <li>Open <b>Project settings</b>, download the new <b>google-services.json</b> and upload it here. It lists every school.</li>
        </ol>
        {d.firebase && <p className="text-xs text-slate-500">Uploaded file has: <span className="font-mono">{d.firebase.packages.join(", ")}</span></p>}
        <div className="flex gap-2 flex-wrap items-center">
          <CopyBtn text={d.package_name} label="Package name" />
          <Open href={d.links.firebase}>Open Firebase</Open>
          <label className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md px-2 h-7 cursor-pointer hover:bg-slate-50">
            <Upload className="w-3 h-3" /> {firebaseUpload.isPending ? "Uploading…" : "Upload google-services.json"}
            <input type="file" accept=".json,application/json" className="sr-only" disabled={firebaseUpload.isPending}
                   onChange={(e) => { const file = e.target.files?.[0]; if (file) firebaseUpload.mutate(file); e.target.value = ""; }} />
          </label>
        </div>
      </Step>

      <Step n={3} title="Connect push on Expo" done={done("fcm_key")} current={next === "fcm_key"}>
        <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
          <li>Open Expo credentials and click <span className="font-mono text-xs">{d.package_name}</span>. If it is not in the list yet, do step 4 first.</li>
          <li>Under <b>FCM V1 service account key</b>: Add a service account key → <b>Choose saved key</b> → Save. (Not google-services.json.)</li>
        </ol>
        <div className="flex gap-2 flex-wrap items-center">
          <Open href={d.links.fcm_key}>Open Expo credentials</Open>
          {markBtn("fcm_key")}
        </div>
      </Step>

      <Step n={4} title="Create the signing key (once per app)" done={done("keystore")} current={next === "keystore"}>
        <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
          <li>Copy the command and run it in PowerShell in the app folder (<span className="font-mono text-xs">D:\weaischool tec\app</span>).</li>
          <li>Choose: <b>Android → preview → Keystore → Set up a new keystore → Generate new keystore</b>.</li>
          <li>Leave with <b>Go back → Exit</b> (do not close the window).</li>
        </ol>
        <div className="flex gap-2 flex-wrap items-center">
          <code className="text-xs bg-slate-100 rounded px-2 py-1">npm run school-keystore -- {d.package_name}</code>
          <CopyBtn text={`npm run school-keystore -- ${d.package_name}`} label="Command" />
          {markBtn("keystore")}
        </div>
      </Step>

      <Step n={5} title="Build a test APK" done={done("test_build")} current={next === "test_build"} auto>
        <p className="text-sm text-slate-600">Takes about 10 minutes. The APK installs straight on a phone.</p>
        {!d.legacy && d.firebase && !done("firebase") && <p className="text-xs text-amber-700">Do step 2 first: this package is not in the uploaded google-services.json.</p>}
        {!d.legacy && !d.has_icon && <p className="text-xs text-amber-700">Upload the icon in step 1 first.</p>}
        <Button variant="outline" disabled={!canBuild} onClick={() => build.mutate("preview")}><Hammer className="w-4 h-4 mr-1" /> Build test APK</Button>
        {jobLine(lastJob("build_preview"))}
      </Step>

      <Step n={6} title="Check it on a phone" done={done("test_ok")} current={next === "test_ok"}>
        <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
          <li>Download the test APK (step 5), install it and log in as a teacher or parent of this school.</li>
          <li>Allow notifications, then send a test below. Check the icon and the name under it too.</li>
        </ol>
        <PushCard tenantId={tenantId} />
        {markBtn("test_ok")}
      </Step>

      <p className="text-sm font-medium text-slate-500 uppercase tracking-wide pt-2">Publish on the Play Store</p>

      <Step n={7} title="Build the store file (AAB)" done={done("store_build")} current={next === "store_build"} auto>
        <p className="text-sm text-slate-600">The AAB is the file you upload to the Play Store (it does not install on a phone).</p>
        <Button className={primary} disabled={!canBuild} onClick={() => build.mutate("production")}><Hammer className="w-4 h-4 mr-1" /> Build store AAB</Button>
        {jobLine(lastJob("build_production"))}
      </Step>

      <Step n={8} title="Play Console" done={PLAY.every(done)} current={next === "play"}>
        <ul className="space-y-2">
          {PLAY.map((k) => (
            <li key={k} className="flex items-start justify-between gap-2">
              <button type="button" disabled={!d.saved || tick.isPending} onClick={() => tick.mutate({ key: k, done: !done(k) })}
                      className="flex gap-2 items-start text-left text-sm">
                {done(k) ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /> : <Circle className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />}
                <span className={done(k) ? "text-slate-500 line-through" : "text-slate-800"}>{step(k).label}</span>
              </button>
              <span className="flex gap-1 shrink-0">
                {k === "play_app" && <CopyBtn text={d.package_name} label="Package" />}
                {step(k).link && <Open href={step(k).link}>Open</Open>}
              </span>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <L t="School's Play developer account email"><Input value={f.play_account_email} onChange={set("play_account_email")} className="h-9" /></L>
          <L t="Play Store link (once live)"><Input value={f.play_url} onChange={set("play_url")} className="h-9" /></L>
        </div>
        <L t="Notes"><textarea value={f.notes} onChange={set("notes")} rows={2} className={`${field} h-auto py-1.5`} /></L>
        <Button variant="outline" onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>
      </Step>

      <p className="text-sm font-medium text-slate-500 uppercase tracking-wide pt-2">After it is on phones</p>

      <div className={`${card} p-4 space-y-2`}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium text-slate-900">Push an update (no new APK)</p>
          <Button variant="ghost" size="icon-sm" aria-label={history ? "Hide update history" : "Show update history"} aria-expanded={history}
                  title="Update history" onClick={() => setHistory(!history)}>
            {running(d.jobs) && !history && <Loader2 className="text-sky-600 animate-spin" />}
            <ChevronDown className={`transition-transform duration-300 ${history ? "rotate-180" : ""}`} />
          </Button>
        </div>
        <p className="text-sm text-slate-600">Sends the latest app code to this school&apos;s app in about 2 minutes. Phones get it after the app is opened twice. Channel: <span className="font-mono">{d.channel}</span></p>
        <Button variant="outline" disabled={d.legacy || !d.built || update.isPending} onClick={() => setUpdating(true)}>
          <RefreshCw className="w-4 h-4 mr-1" /> Push update
        </Button>
        {!d.built && !d.legacy && <p className="text-xs text-slate-500">Needs one finished build first.</p>}
        <HistorySection jobs={d.jobs} open={history} />
      </div>

      <div className={card}>
        <p className="font-medium text-slate-800 px-4 pt-4">All builds and updates</p>
        <Jobs jobs={d.jobs.slice(0, 20)} onCancel={(id) => cancel.mutate(id)} />
      </div>

      <Dialog open={updating} onOpenChange={setUpdating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Push update to {d.app_name}</DialogTitle>
            <DialogDescription>
              Sends the latest app code to this school&apos;s app only, without a new Play Store release.
              Only JavaScript changes go this way; new native modules or permissions need a new build.
            </DialogDescription>
          </DialogHeader>
          <label className="text-xs text-slate-600 space-y-1 block">
            <span className="block font-medium">What changed</span>
            <Input autoFocus value={msg} maxLength={200} onChange={(e) => setMsg(e.target.value)} placeholder="Fee receipt fix" className="h-9" />
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUpdating(false)}>Cancel</Button>
            <Button className={primary} disabled={msg.trim().length < 3 || update.isPending} onClick={() => update.mutate()}>
              {update.isPending ? "Starting…" : "Push update"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function AppsPage() {
  // useSearchParams needs a Suspense boundary (Next docs: use-search-params, Prerendering)
  return <Suspense fallback={<div className={`${card} h-64 animate-pulse bg-slate-50`} />}><AppsPageInner /></Suspense>;
}

function AppsPageInner() {
  const qc = useQueryClient();
  // The open school lives in the URL (?school=<id>), so the browser Back button returns to the list
  const router = useRouter();
  const open = useSearchParams().get("school");
  const setOpen = (id: string | null) => router.push(id ? `/apps?school=${id}` : "/apps");
  const [find, setFind] = useState("");
  const [updating, setUpdating] = useState(false);
  const [msg, setMsg] = useState("");
  const { data, isError, refetch } = useQuery({
    queryKey: ["apps"],
    queryFn: async () => (await appsApi.list()).data,
    refetchInterval: (q) => (running(q.state.data?.jobs) ? 15000 : false),
  });
  const update = useMutation({
    mutationFn: () => appsApi.update(msg.trim()),
    onSuccess: (r) => { toast.success(`Update started for ${r.data.schools.length} app(s)`); setUpdating(false); setMsg(""); qc.invalidateQueries({ queryKey: ["apps"] }); },
    onError: (e) => { toast.error(errMsg(e)); qc.invalidateQueries({ queryKey: ["apps"] }); },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
            <Smartphone className="w-6 h-6 text-indigo-600" /> Apps
          </h1>
          <p className="text-slate-500 text-sm mt-1">One branded app per school, built from the same code</p>
        </div>
        {!open && (
          <Button className={primary} onClick={() => setUpdating(true)}><RefreshCw className="w-4 h-4 mr-1" /> Push update to all apps</Button>
        )}
      </div>

      {open ? <AppDetail tenantId={open} onClose={() => setOpen(null)} /> : isError && !data ? <LoadError onRetry={refetch} /> : !data ? (
        <div className={`${card} h-64 animate-pulse bg-slate-50`} />
      ) : (
        <>
          <SetupCard setup={data.setup} />
          <FirebaseCard firebase={data.firebase} links={data.links} />
          {data.apps.length > 5 && <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a school…" aria-label="Find a school" className="h-9 max-w-sm" />}
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                <tr>{["School", "App", "Package", "Setup", "Last job", ""].map((h, i) => <th key={i} className="text-left font-medium px-4 py-2 whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.apps.filter((a: Any) => a.school_name.toLowerCase().includes(find.trim().toLowerCase())).map((a: Any) => (
                  <tr key={a.tenant_id}>
                    <td className="px-4 py-3 font-medium text-slate-800">{a.school_name}</td>
                    <td className="px-4 py-3 text-slate-700">{a.app_name ?? <span className="text-slate-400">Not set up</span>}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{a.package_name ?? "—"}</td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{a.saved ? `${a.steps_done} / ${a.steps_total}` : "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{a.last_job ? <span className="flex items-center gap-2"><span className="text-slate-600">{KIND[a.last_job.kind] ?? a.last_job.kind}</span><Status s={a.last_job.status} /></span> : <span className="text-slate-400">—</span>}</td>
                    <td className="px-4 py-3 text-right"><Button size="sm" variant="outline" onClick={() => setOpen(a.tenant_id)}>{a.saved ? "Manage" : "Set up app"}</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={card}>
            <p className="font-medium text-slate-800 px-4 pt-4">Recent builds and updates</p>
            <Jobs jobs={data.jobs} showSchool />
          </div>
        </>
      )}

      <Dialog open={updating} onOpenChange={setUpdating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Push update to all apps</DialogTitle>
            <DialogDescription>
              Sends the latest app code to every school app that has a build, without a new Play Store release.
              Only JavaScript changes go this way; new native modules or permissions need a new store build.
            </DialogDescription>
          </DialogHeader>
          <label className="text-xs text-slate-600 space-y-1 block">
            <span className="block font-medium">What changed</span>
            <Input autoFocus value={msg} maxLength={200} onChange={(e) => setMsg(e.target.value)} placeholder="Fee receipt fix" className="h-9" />
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUpdating(false)}>Cancel</Button>
            <Button className={primary} disabled={msg.trim().length < 3 || update.isPending} onClick={() => update.mutate()}>
              {update.isPending ? "Starting…" : "Push update"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
