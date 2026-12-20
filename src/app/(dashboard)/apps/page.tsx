// Super Admin Apps: one branded Android app per school, from the one app codebase.
// Set up each school's app (name, package, colours, icon), build it, follow the A-to-Z store checklist,
// and push over-the-air updates. Backend: routers/school_apps.py (/platform/apps/...).

"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, Circle, Copy, Download, ExternalLink, Hammer, RefreshCw, Smartphone, Square, Trash2, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { appsApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

function Status({ s }: { s: string }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[s] ?? STATUS.queued}`}>{s}</span>;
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
            {onCancel && (j.status === "queued" || j.status === "building") && (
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
        </li>
      ))}
    </ul>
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
          <input type="file" accept=".json,application/json" className="hidden" disabled={upload.isPending}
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

function AppDetail({ tenantId, onClose }: { tenantId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: d, isLoading } = useQuery({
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
  useEffect(() => {
    if (d) setF({ app_name: d.app_name, short_name: d.short_name ?? "", tagline: d.tagline ?? "", package_name: d.package_name,
                  primary_color: d.primary_color, secondary_color: d.secondary_color, play_account_email: d.play_account_email ?? "",
                  play_url: d.play_url ?? "", notes: d.notes ?? "" });
  }, [d]);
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
  const [msg, setMsg] = useState("");
  const update = useMutation({
    mutationFn: () => appsApi.update(msg.trim(), [tenantId]),
    onSuccess: () => { toast.success("Update started for this app"); setUpdating(false); setMsg(""); refresh(); },
    onError: (e) => { toast.error(errMsg(e)); refresh(); },
  });
  const build = useMutation({
    mutationFn: (profile: "preview" | "production") => appsApi.build(tenantId, profile),
    onSuccess: () => { toast.success("Build started. It takes about 15–30 minutes."); refresh(); },
    onError: (e) => { toast.error(errMsg(e)); refresh(); },
  });

  if (isLoading || !d || !f) return <div className={`${card} h-64 animate-pulse bg-slate-50`} />;
  const set = (k: string) => (e: Any) => setF({ ...f, [k]: e.target.value });
  const busy = running(d.jobs);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-lg font-semibold text-slate-900">{d.school_name} — app</h2>
        <Button variant="outline" size="sm" onClick={onClose}>Back to all schools</Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${card} p-4 space-y-4`}>
          <p className="font-medium text-slate-800">1. App details</p>
          <div className="flex items-center gap-4">
            {iconUrl
              ? <img src={iconUrl} alt="App icon" className="w-16 h-16 rounded-2xl border border-slate-200" />
              : <div className="w-16 h-16 rounded-2xl border border-dashed border-slate-300 grid place-items-center text-slate-400"><Smartphone className="w-6 h-6" /></div>}
            <label className={`inline-flex items-center gap-2 text-sm px-3 h-9 rounded-md border border-slate-300 ${d.saved ? "cursor-pointer hover:bg-slate-50" : "opacity-50 cursor-not-allowed"}`}>
              <Upload className="w-4 h-4" /> {icon.isPending ? "Uploading…" : "Upload icon"}
              <input type="file" accept="image/png,image/jpeg" className="hidden" disabled={!d.saved || icon.isPending}
                     onChange={(e) => { const file = e.target.files?.[0]; if (file) icon.mutate(file); e.target.value = ""; }} />
            </label>
            <span className="text-xs text-slate-500">{d.saved ? "Square, 1024 × 1024 PNG best" : "Save the details first"}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <L t="App name (on the phone and Play Store)" hint="Up to 30 characters"><Input value={f.app_name} maxLength={30} onChange={set("app_name")} className="h-9" /></L>
            <L t="Short name" hint="Shown under the icon on the phone"><Input value={f.short_name} maxLength={12} onChange={set("short_name")} className="h-9" /></L>
            <L t="Package name" hint={d.package_locked ? "Locked: the Play Store ties the app to it" : "Cannot change after the first build"}>
              <Input value={f.package_name} disabled={d.package_locked} onChange={set("package_name")} className="h-9 font-mono" />
            </L>
            <L t="Tagline"><Input value={f.tagline} maxLength={80} onChange={set("tagline")} className="h-9" /></L>
            <L t="Main colour"><div className="flex gap-2"><input type="color" value={f.primary_color} onChange={set("primary_color")} className="h-9 w-12 rounded border border-slate-300" /><Input value={f.primary_color} onChange={set("primary_color")} className="h-9 font-mono" /></div></L>
            <L t="Second colour"><div className="flex gap-2"><input type="color" value={f.secondary_color} onChange={set("secondary_color")} className="h-9 w-12 rounded border border-slate-300" /><Input value={f.secondary_color} onChange={set("secondary_color")} className="h-9 font-mono" /></div></L>
            <L t="School's Play developer account email"><Input value={f.play_account_email} onChange={set("play_account_email")} className="h-9" /></L>
            <L t="Play Store link (once live)"><Input value={f.play_url} onChange={set("play_url")} className="h-9" /></L>
          </div>
          <L t="Notes"><textarea value={f.notes} onChange={set("notes")} rows={2} className={`${field} h-auto py-1.5`} /></L>
          <p className="text-xs text-slate-500">Update channel: <span className="font-mono">{d.channel}</span></p>
          <div className="flex gap-2 flex-wrap">
            <Button onClick={() => save.mutate()} disabled={save.isPending} className={primary}>{save.isPending ? "Saving…" : "Save details"}</Button>
            {d.saved && !d.built && !d.legacy && (
              <Button variant="outline" className="text-red-600" disabled={remove.isPending || busy}
                      onClick={() => { if (window.confirm(`Delete the app setup of ${d.school_name}? The school itself is not touched.`)) remove.mutate(); }}>
                <Trash2 className="w-4 h-4 mr-1" /> Delete app setup
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className={`${card} p-4 space-y-3`}>
            <p className="font-medium text-slate-800">2. Build</p>
            <p className="text-sm text-slate-500">Test APK installs straight on a phone. Store AAB is the file you upload to the Play Store.</p>
            <div className="flex gap-2 flex-wrap">
              <Button variant="outline" disabled={d.legacy || !d.has_icon || busy || build.isPending} onClick={() => build.mutate("preview")}><Hammer className="w-4 h-4 mr-1" /> Build test APK</Button>
              <Button className={primary} disabled={d.legacy || !d.has_icon || busy || build.isPending} onClick={() => build.mutate("production")}><Hammer className="w-4 h-4 mr-1" /> Build store AAB</Button>
              <Button variant="outline" disabled={d.legacy || !d.built || update.isPending} onClick={() => setUpdating(true)}
                      title={d.built ? "Send the latest app code to this app only" : "Needs one finished build first"}>
                <RefreshCw className="w-4 h-4 mr-1" /> Push update
              </Button>
            </div>
            {d.legacy && <p className="text-xs text-amber-700">This app is already live on the Play Store and is still built by hand, so it is not built or updated from here yet.</p>}
            {!d.legacy && !d.has_icon && <p className="text-xs text-amber-700">Save the details and upload an icon to build.</p>}
            {!d.legacy && d.firebase && !d.checklist.find((c: Any) => c.key === "firebase")?.done &&
              <p className="text-xs text-amber-700">Add {d.package_name} as an Android app in Firebase and upload the new google-services.json on the Apps page before building.</p>}
            {!d.legacy && !d.firebase && <p className="text-xs text-slate-500">Firebase is not set up yet: this build will not get push notifications.</p>}
            {busy && <p className="text-xs text-sky-700">A build is running. This page refreshes by itself.</p>}
          </div>

          <div className={`${card} p-4`}>
            <p className="font-medium text-slate-800 mb-2">3. A-to-Z checklist</p>
            <ul className="space-y-1.5">
              {d.checklist.map((c: Any) => (
                <li key={c.key} className="flex items-start justify-between gap-2">
                  <button type="button" disabled={c.auto || c.key === "details" || !d.saved || tick.isPending}
                          onClick={() => tick.mutate({ key: c.key, done: !c.done })}
                          className="flex gap-2 items-start text-left text-sm disabled:cursor-default">
                    {c.done ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /> : <Circle className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />}
                    <span className={c.done ? "text-slate-500 line-through" : "text-slate-800"}>{c.label}</span>
                    {(c.auto || c.key === "details") && <span className="text-[10px] uppercase tracking-wide text-slate-400 mt-0.5">auto</span>}
                  </button>
                  {c.link && !c.done && (
                    <span className="flex gap-1 shrink-0">
                      {c.key === "keystore" && (
                        <button type="button" title="Copy the command" aria-label="Copy the keystore command"
                                onClick={() => navigator.clipboard.writeText(`npm run school-keystore -- ${d.package_name}`).then(() => toast.success("Command copied: run it in the app folder"))}
                                className="inline-flex items-center gap-1 text-xs text-slate-600 border border-slate-200 rounded-md px-1.5 h-7 hover:bg-slate-50">
                          <Copy className="w-3 h-3" /> Command
                        </button>
                      )}
                      {["firebase", "fcm_key", "play_app"].includes(c.key) && (
                        <button type="button" title={`Copy ${d.package_name}`} aria-label={`Copy package name ${d.package_name}`}
                                onClick={() => navigator.clipboard.writeText(d.package_name).then(() => toast.success("Package name copied"))}
                                className="inline-flex items-center text-slate-500 border border-slate-200 rounded-md px-1.5 h-7 hover:bg-slate-50">
                          <Copy className="w-3 h-3" />
                        </button>
                      )}
                      <Open href={c.link}>Open</Open>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <PushCard tenantId={tenantId} />
        </div>
      </div>

      <div className={card}>
        <p className="font-medium text-slate-800 px-4 pt-4">Builds and updates</p>
        <Jobs jobs={d.jobs} onCancel={(id) => cancel.mutate(id)} />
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
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [msg, setMsg] = useState("");
  const { data, isLoading } = useQuery({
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

      {open ? <AppDetail tenantId={open} onClose={() => setOpen(null)} /> : isLoading || !data ? (
        <div className={`${card} h-64 animate-pulse bg-slate-50`} />
      ) : (
        <>
          <SetupCard setup={data.setup} />
          <FirebaseCard firebase={data.firebase} links={data.links} />
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                <tr>{["School", "App", "Package", "Setup", "Last job", ""].map((h, i) => <th key={i} className="text-left font-medium px-4 py-2 whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.apps.map((a: Any) => (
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
