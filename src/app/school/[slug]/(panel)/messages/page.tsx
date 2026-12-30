"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Loader2, MessageSquareText, Send } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { byClassOrder } from "@/lib/classOrder";

// Backend: routers/messages.py
interface Kind { key: string; label: string; when: string; sms: string; whatsapp: string; auto: boolean; ready: boolean; example: string; text_dlt: string; text_msg91: string; text_whatsapp: string }
interface Settings { has_key: boolean; on: boolean; whatsapp_number: string; language: string; kinds: Kind[] }
interface LogRow { id: string; channel: string; kind: string; name: string; phone: string; body: string; status: string; error: string | null; created_at: string }
interface Log { items: LogRow[]; total: number; month: Record<string, number> }

const input = "w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const field = "block text-sm text-slate-700 font-medium space-y-1.5";
const CHANNEL: Record<string, string> = { sms: "SMS", whatsapp: "WhatsApp" };
const STATUS: Record<string, [string, string]> = {
  sent: ["Sent", "bg-emerald-50 text-emerald-700 ring-emerald-200"],
  failed: ["Failed", "bg-red-50 text-red-700 ring-red-200"],
  pending: ["Not confirmed", "bg-amber-50 text-amber-800 ring-amber-200"],
};
const errText = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
};
const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Copied"), () => toast.error("Could not copy"));

export default function MessagesPage() {
  const [tab, setTab] = useState<"log" | "setup">("log");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [failed, setFailed] = useState("");
  const [log, setLog] = useState<Log | null>(null);
  const [page, setPage] = useState(1);

  const loadLog = useCallback(() => {
    api.get("/messages", { params: { page } }).then((r) => setLog(r.data.data)).catch((e) => setFailed(errText(e, "Could not load the messages. Refresh the page.")));
  }, [page]);
  useEffect(loadLog, [loadLog]);
  useEffect(() => {
    api.get("/messages/settings").then((r) => { setSettings(r.data.data); if (!r.data.data.has_key) setTab("setup"); })
      .catch((e) => setFailed(errText(e, "Could not load. Refresh the page.")));
  }, []);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><MessageSquareText className="w-6 h-6" />SMS &amp; WhatsApp</h1>
        <p className="mt-1 text-sm text-slate-500">Messages to parents from the school&apos;s own MSG91 account. App notifications stay free and work without this.</p>
      </div>
      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {([["log", "Messages"], ["setup", "Setup"]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === k ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-900"}`}>{label}</button>
        ))}
      </div>
      {failed ? <p className={`${card} p-6 text-sm text-red-700`}>{failed}</p> : !settings ? <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>
        : tab === "setup" ? <Setup settings={settings} onSaved={setSettings} onSent={loadLog} /> : (
          <>
            <Notice ready={!!settings.kinds.find((k) => k.key === "notice")?.ready} onSent={() => { setPage(1); loadLog(); }} />
            <LogList log={log} page={page} setPage={setPage} kinds={settings.kinds} />
          </>
        )}
    </div>
  );
}

function Notice({ ready, onSent }: { ready: boolean; onSent: () => void }) {
  const [title, setTitle] = useState("");
  const [classId, setClassId] = useState("");
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (ready) api.get("/classes").then((r) => {
      const list = r.data.items || r.data.data?.items || r.data.data || r.data;
      if (Array.isArray(list)) setClasses([...list].sort(byClassOrder));
    }).catch(() => toast.error("Could not load the classes"));
  }, [ready]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const n = (await api.get("/messages/notice", { params: { class_id: classId || undefined } })).data.data;
      if (!n.messages) return toast.error("No parent with a mobile number found.");
      if (!confirm(`Send “${title.trim()}” to ${n.parents} parents by ${n.channels.map((c: string) => CHANNEL[c]).join(" and ")}? ${n.messages} messages, charged to the school's MSG91 account.${n.no_phone ? ` ${n.no_phone} students have no mobile number.` : ""}`)) return;
      const r = await api.post("/messages/notice", { title, class_id: classId || null });
      toast.success(r.data.message);
      setTitle("");
      onSent();
    } catch (e2) {
      toast.error(errText(e2, "Could not send"));
      onSent();
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className={`${card} p-5`} onSubmit={send}>
      <h2 className="font-semibold text-slate-900">Send a notice to parents</h2>
      <p className="mt-0.5 text-sm text-slate-500">{ready ? "Only a short title can go by SMS. Write the full notice in Notices, so parents can read it in the app." : "Not ready yet: save the “New notice” template in Setup and switch messages on."}</p>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <label className={field}>Title ({title.trim().length}/30)
          <input className={input} required minLength={3} maxLength={30} disabled={!ready} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="School closed tomorrow" />
        </label>
        <label className={field}>To
          <select className={input} disabled={!ready} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">Whole school</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <button type="submit" className={btnPrimary} disabled={!ready || busy}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}Send</button>
      </div>
    </form>
  );
}

function LogList({ log, page, setPage, kinds }: { log: Log | null; page: number; setPage: (n: number) => void; kinds: Kind[] }) {
  if (!log) return <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>;
  const pages = Math.max(1, Math.ceil(log.total / 50));
  return (
    <section className={`${card} overflow-hidden`}>
      <div className="px-5 py-4">
        <h2 className="font-semibold text-slate-900">Messages</h2>
        <p className="mt-0.5 text-sm text-slate-500">This month: {log.month.sms || 0} SMS, {log.month.whatsapp || 0} WhatsApp. “Sent” means MSG91 took the message; delivery is shown in your MSG91 panel.</p>
      </div>
      {log.items.length === 0 ? <p className="px-5 pb-6 text-sm text-slate-500">No message sent yet.</p> : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {log.items.map((m) => {
            const [label, tone] = STATUS[m.status] || STATUS.pending;
            return (
              <li key={m.id} className="px-5 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="flex-1 min-w-40 font-medium text-slate-900">{m.name} <span className="font-normal text-slate-500">· {m.phone}</span></span>
                  <span className="text-xs text-slate-500">{kinds.find((k) => k.key === m.kind)?.label || m.kind} · {CHANNEL[m.channel] || m.channel} · {new Date(m.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${tone}`}>{label}</span>
                </div>
                <p className="mt-1 text-slate-600">{m.body}</p>
                {m.error ? <p className="mt-1 text-xs text-red-700">{m.error}</p> : null}
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 ? (
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-600">
          <button type="button" className={btnSecondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</button>
          Page {page} of {pages}
          <button type="button" className={btnSecondary} disabled={page >= pages} onClick={() => setPage(page + 1)}>Older</button>
        </div>
      ) : null}
    </section>
  );
}

function Setup({ settings, onSaved, onSent }: { settings: Settings; onSaved: (s: Settings) => void; onSent: () => void }) {
  const [key, setKey] = useState("");
  const [password, setPassword] = useState("");
  const [f, setF] = useState(settings);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState("");
  const setKind = (k: string, v: Partial<Kind>) => setF({ ...f, kinds: f.kinds.map((x) => (x.key === k ? { ...x, ...v } : x)) });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    try {
      const r = await api.put("/messages/settings", {
        auth_key: key, password, on: f.on, whatsapp_number: f.whatsapp_number, language: f.language,
        kinds: Object.fromEntries(f.kinds.map((k) => [k.key, { sms: k.sms, whatsapp: k.whatsapp, auto: k.auto }])),
      });
      onSaved(r.data.data);
      setF(r.data.data);
      setKey("");
      setPassword("");
      toast.success(r.data.message);
    } catch (e2) {
      toast.error(errText(e2, "Could not save"));
    } finally {
      setBusy("");
    }
  };
  const test = async (k: Kind) => {
    setBusy(k.key);
    try {
      toast.success((await api.post("/messages/test", { kind: k.key, phone })).data.message);
    } catch (e) {
      toast.error(errText(e, "Could not send"));
    } finally {
      setBusy("");
      onSent();
    }
  };

  return (
    <form className="space-y-6" onSubmit={save}>
      <section className={`${card} p-5 space-y-4`}>
        <div>
          <h2 className="font-semibold text-slate-900">1. MSG91 account</h2>
          <p className="mt-0.5 text-sm text-slate-500">The school opens its own account on msg91.com and pays MSG91 for each message.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className={field}>Auth key
            <input className={input} type="password" autoComplete="new-password" required={!settings.has_key} placeholder={settings.has_key ? "Saved. Fill only to change it" : ""} value={key} onChange={(e) => setKey(e.target.value.trim())} />
          </label>
          <label className={field}>WhatsApp number (optional)
            <input className={input} inputMode="tel" placeholder="919876543210" value={f.whatsapp_number} onChange={(e) => setF({ ...f, whatsapp_number: e.target.value })} />
          </label>
          <label className={field}>WhatsApp template language
            <input className={input} value={f.language} onChange={(e) => setF({ ...f, language: e.target.value.trim() })} />
          </label>
        </div>
        {key ? (
          <label className={`${field} sm:max-w-xs`}>Your login password (to change the key)
            <input className={input} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        ) : null}
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={f.on} onChange={(e) => setF({ ...f, on: e.target.checked })} />Messages are on
        </label>
      </section>

      <section className={`${card} p-5 space-y-4`}>
        <div>
          <h2 className="font-semibold text-slate-900">2. Templates</h2>
          <p className="mt-0.5 text-sm text-slate-500">Copy each text exactly, get it approved (SMS: on a DLT portal, then in MSG91; WhatsApp: in MSG91, type Utility), then enter its template here. A message goes out on every channel you fill, so filling both sends two.</p>
        </div>
        {f.kinds.map((k) => (
          <div key={k.key} className="rounded-lg border border-slate-200 p-4 space-y-3">
            <div>
              <h3 className="font-medium text-slate-900">{k.label}</h3>
              <p className="mt-0.5 text-sm text-slate-600">{k.example}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {([["DLT text", k.text_dlt], ["MSG91 SMS text", k.text_msg91], ["WhatsApp text", k.text_whatsapp]] as const).map(([label, t]) => (
                <button key={label} type="button" title={t} onClick={() => copy(t)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Copy className="w-3.5 h-3.5" />{label}</button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className={field}>MSG91 SMS template id
                <input className={input} value={k.sms} onChange={(e) => setKind(k.key, { sms: e.target.value.trim() })} />
              </label>
              <label className={field}>WhatsApp template name
                <input className={input} value={k.whatsapp} onChange={(e) => setKind(k.key, { whatsapp: e.target.value.trim() })} />
              </label>
            </div>
            {k.when ? (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={k.auto} disabled={!k.sms && !k.whatsapp} onChange={(e) => setKind(k.key, { auto: e.target.checked })} />
                Send by itself when: {k.when.charAt(0).toLowerCase() + k.when.slice(1)}
              </label>
            ) : <p className="text-sm text-slate-500">You send it from the Messages tab.</p>}
          </div>
        ))}
        <button type="submit" className={btnPrimary} disabled={!!busy}>{busy === "save" ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Save</button>
      </section>

      <section className={`${card} p-5`}>
        <h2 className="font-semibold text-slate-900">3. Try it</h2>
        <p className="mt-0.5 text-sm text-slate-500">Sends one real message with made-up details to your own number. Save first.</p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className={`${field} w-56`}>Your mobile number
            <input className={input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {settings.kinds.filter((k) => k.ready).map((k) => (
            <button key={k.key} type="button" className={btnSecondary} disabled={!!busy || phone.replace(/\D/g, "").length < 10} onClick={() => test(k)}>
              {busy === k.key ? <Loader2 className="w-4 h-4 animate-spin" /> : null}{k.label}
            </button>
          ))}
          {settings.kinds.some((k) => k.ready) ? null : <p className="pb-2.5 text-sm text-slate-500">No template is ready yet.</p>}
        </div>
      </section>
    </form>
  );
}
