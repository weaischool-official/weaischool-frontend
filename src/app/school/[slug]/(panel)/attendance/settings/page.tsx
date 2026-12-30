"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft, Copy, CreditCard, Hand, Loader2, Plus, RefreshCw, Save, Search, Settings, Trash2, Upload, Zap,
} from "lucide-react";
import api from "@/lib/api";

type Kind = "student" | "staff";
type Tab = "mode" | "readers" | "cards" | "taps";

interface AttSettings {
  student_mode: "manual" | "device";
  staff_mode: "manual" | "device";
  school_start_time: string;
  late_threshold_minutes: number;
  auto_absent_enabled: boolean;
  auto_absent_time: string;
  remind_attendance_at: string; // HH:MM, "" = off
  remind_homework_at: string;
}
interface Reader {
  id: string; name: string; location: string; device_token: string; is_active: boolean; last_ping: string | null;
}
interface CardRow { id: string; person_id: string; name: string; code: string; group_name: string; card_no: string }
interface Person { id: string; name: string; code: string; group_name: string; card_no: string | null }
interface Tap {
  id: string; time: string; card_no: string; person_name: string; person_type: string | null;
  device_name: string; is_processed: boolean; error: string;
}

const inputCls =
  "rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";
const btnCls =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40";
const ghostCls =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40";

const errMsg = (e: any, fallback: string) => {
  const d = e?.response?.data;
  const detail = Array.isArray(d?.detail) ? d.detail[0]?.msg : d?.detail;
  return d?.error?.message || detail || fallback;
};

// School day = India date, whatever the viewer's computer clock zone is
const todayLocal = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export default function AttendanceSettingsPage() {
  const params = useParams();
  const slug = params.slug as string;
  const [tab, setTab] = useState<Tab>("mode");

  const tabs: { id: Tab; label: string }[] = [
    { id: "mode", label: "Mode & timing" },
    { id: "readers", label: "Card readers" },
    { id: "cards", label: "Cards" },
    { id: "taps", label: "Tap log" },
  ];

  return (
    <div className="max-w-5xl mx-auto">
      <Link href={`/school/${slug}/attendance`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-indigo-700 mb-3">
        <ArrowLeft className="w-4 h-4" /> Attendance
      </Link>
      <div className="flex items-start gap-4 mb-6">
        <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
          <Settings className="h-6 w-6 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Attendance settings</h1>
          <p className="text-sm text-slate-500 mt-1">Manual marking always works · turn on a card reader to mark from card taps</p>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 mb-6" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${
              tab === t.id ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-foreground"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "mode" && <ModeTab />}
      {tab === "readers" && <ReadersTab />}
      {tab === "cards" && <CardsTab />}
      {tab === "taps" && <TapsTab />}
    </div>
  );
}

// ── Mode & timing ───────────────────────────────────────────────────────────

function ModeTab() {
  const [s, setS] = useState<AttSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/devices/settings").then((r) => setS(r.data)).catch((e) => toast.error(errMsg(e, "Could not load settings")));
  }, []);

  if (!s) return <Spinner />;
  const anyCard = s.student_mode === "device" || s.staff_mode === "device";

  const save = async () => {
    try {
      setSaving(true);
      const r = await api.put("/devices/settings", s);
      setS(r.data);
      toast.success("Attendance settings saved");
    } catch (e) {
      toast.error(errMsg(e, "Could not save settings"));
    } finally {
      setSaving(false);
    }
  };

  const modeChoice = (field: "student_mode" | "staff_mode", title: string) => (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-semibold text-foreground mb-3">{title}</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {([
          ["manual", Hand, "Manual only", "Teacher / admin marks attendance"],
          ["device", CreditCard, "Card reader + manual", "Card taps mark attendance; manual still works"],
        ] as const).map(([value, Icon, label, hint]) => (
          <label key={value}
            className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${s[field] === value ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}>
            <input type="radio" name={field} className="mt-1 accent-indigo-600" checked={s[field] === value}
              onChange={() => setS({ ...s, [field]: value })} />
            <span>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground"><Icon className="w-4 h-4" />{label}</span>
              <span className="block text-xs text-slate-500 mt-0.5">{hint}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {modeChoice("student_mode", "Students")}
      {modeChoice("staff_mode", "Teachers & staff")}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <h3 className="font-semibold text-foreground">Timing</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs text-slate-500">School starts at
            <input type="time" value={s.school_start_time} className={inputCls}
              onChange={(e) => setS({ ...s, school_start_time: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-500">Late after (minutes)
            <input type="number" min={0} max={240} value={s.late_threshold_minutes} className={inputCls}
              onChange={(e) => setS({ ...s, late_threshold_minutes: Number(e.target.value) })} />
          </label>
        </div>
        <p className="text-xs text-slate-500">
          A tap after {s.school_start_time} + {s.late_threshold_minutes} min is marked <b>Late</b>.
          A tap by someone already marked Absent changes it to Late.
        </p>

        <div className={`rounded-xl border p-4 ${anyCard ? "border-slate-200" : "border-slate-100 opacity-60"}`}>
          <label className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <input type="checkbox" className="accent-indigo-600" disabled={!anyCard} checked={s.auto_absent_enabled}
              onChange={(e) => setS({ ...s, auto_absent_enabled: e.target.checked })} />
            Auto Absent for people who don&apos;t tap
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700">
            Mark Absent at
            <input type="time" aria-label="Mark Absent at" value={s.auto_absent_time} disabled={!anyCard || !s.auto_absent_enabled} className={inputCls}
              onChange={(e) => setS({ ...s, auto_absent_time: e.target.value })} />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Only people with a linked card. Approved leave is marked Leave. Skipped on Sundays, holidays, and on days with no
            card taps at all (reader or internet down). A late tap afterwards still marks them Present / Late.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="font-semibold text-foreground">Automatic reminders to teachers</h3>
        {([
          ["remind_attendance_at", "10:00", "Attendance not marked", "Goes to the class teacher (or the substitute) of each section still open."],
          ["remind_homework_at", "15:30", "No homework today", "Goes to teachers who have a period that day and gave no homework."],
        ] as const).map(([field, start, label, hint]) => (
          <div key={field} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <input type="checkbox" className="accent-indigo-600" checked={!!s[field]}
                  onChange={(e) => setS({ ...s, [field]: e.target.checked ? start : "" })} />
                {label}
              </label>
              {s[field] && (
                <input type="time" required value={s[field]} aria-label={`${label}: time of the reminder`} className={inputCls}
                  onChange={(e) => e.target.value && setS({ ...s, [field]: e.target.value })} />
              )}
            </div>
            <p className="text-xs text-slate-500 mt-2">{hint}</p>
          </div>
        ))}
        <p className="text-xs text-slate-500">
          Sent once a day to the phone app, within a few minutes of the time. Not on Sundays and holidays, and not to teachers who are away.
        </p>
      </div>

      <button onClick={save} disabled={saving} className={btnCls}>
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save settings
      </button>
    </div>
  );
}

// ── Card readers ────────────────────────────────────────────────────────────

function ReadersTab() {
  const [items, setItems] = useState<Reader[] | null>(null);
  const [form, setForm] = useState({ name: "", location: "" });
  const [busy, setBusy] = useState(false);
  const [testCard, setTestCard] = useState<Record<string, string>>({});
  const base = String(api.defaults.baseURL || "").replace(/\/$/, "");

  const load = () => api.get("/devices").then((r) => setItems(r.data)).catch((e) => toast.error(errMsg(e, "Could not load readers")));
  useEffect(() => { load(); }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      await api.post("/devices", form);
      setForm({ name: "", location: "" });
      toast.success("Card reader added — copy its address into the reader");
      load();
    } catch (err) {
      toast.error(errMsg(err, "Could not add reader"));
    } finally {
      setBusy(false);
    }
  };

  const update = async (r: Reader, body: Partial<Reader>) => {
    try {
      await api.patch(`/devices/${r.id}`, body);
      load();
    } catch (e) {
      toast.error(errMsg(e, "Could not update reader"));
    }
  };

  const newToken = async (r: Reader) => {
    if (!confirm(`New address for "${r.name}"? The old address stops working; you must update it in the reader.`)) return;
    try {
      await api.post(`/devices/${r.id}/regenerate-token`);
      toast.success("New address created");
      load();
    } catch (e) {
      toast.error(errMsg(e, "Could not change address"));
    }
  };

  const remove = async (r: Reader) => {
    if (!confirm(`Remove "${r.name}"? Its taps will stop being accepted.`)) return;
    try {
      await api.delete(`/devices/${r.id}`);
      load();
    } catch (e) {
      toast.error(errMsg(e, "Could not remove reader"));
    }
  };

  const test = async (r: Reader) => {
    const card = (testCard[r.id] || "").trim();
    if (!card) return toast.error("Type a card number to test");
    if (!confirm(`Test tap writes real attendance for card ${card} today. Continue?`)) return;
    try {
      const res = await api.post(`/devices/${r.id}/test-tap`, { card_no: card });
      const d = res.data;
      (d.processed ? toast.success : toast.error)(`${d.person_name ? d.person_name + ": " : ""}${d.message}`);
      load();
    } catch (e) {
      toast.error(errMsg(e, "Test tap failed"));
    }
  };

  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Copied"));

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="rounded-2xl border border-slate-200 bg-white p-5 grid gap-3 sm:grid-cols-[2fr_2fr_auto]">
        <input required minLength={2} maxLength={200} aria-label="Reader name" placeholder="Reader name (e.g. Main gate)" value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
        <input maxLength={200} aria-label="Where (optional)" placeholder="Where (optional)" value={form.location}
          onChange={(e) => setForm({ ...form, location: e.target.value })} className={inputCls} />
        <button type="submit" disabled={busy} className={btnCls}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Add reader
        </button>
      </form>

      {!items ? <Spinner /> : items.length === 0 ? (
        <Empty title="No card readers yet" text="Add one above, then enter its address in the reader's cloud / server settings." />
      ) : items.map((r) => {
        const url = `${base}/devices/webhook/${r.device_token}`;
        const lastSeen = r.last_ping ? new Date(r.last_ping) : null;
        const online = lastSeen && Date.now() - lastSeen.getTime() < 15 * 60 * 1000;
        return (
          <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-foreground">{r.name}</h3>
                <p className="text-xs text-slate-500">
                  {r.location || "No location"} ·{" "}
                  <span className={online ? "text-green-700" : ""}>
                    {lastSeen ? `last tap ${lastSeen.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : "no taps yet"}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-sm text-slate-700">
                  <input type="checkbox" className="accent-indigo-600" checked={r.is_active}
                    onChange={(e) => update(r, { is_active: e.target.checked })} /> Active
                </label>
                <button onClick={() => remove(r)} aria-label={`Remove ${r.name}`}
                  className="rounded-lg p-2 text-slate-500 hover:text-rose-700 hover:bg-slate-100"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-1">Reader address (POST, JSON) — keep it secret</p>
              <div className="flex gap-2">
                <code className="flex-1 min-w-0 truncate rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">{url}</code>
                <button type="button" onClick={() => copy(url)} className={ghostCls} aria-label="Copy address"><Copy className="w-4 h-4" /></button>
                <button type="button" onClick={() => newToken(r)} className={ghostCls} aria-label="New address"><RefreshCw className="w-4 h-4" /></button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Body: {"{"}&quot;card_no&quot;: &quot;0012345678&quot;, &quot;punch_time&quot;: &quot;2026-12-01T08:02:00&quot;{"}"} (time optional).
                A specific reader brand may need an adapter.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <input aria-label={`Card number to test on ${r.name}`} placeholder="Card number" value={testCard[r.id] || ""} className={`${inputCls} flex-1 min-w-[160px]`}
                onChange={(e) => setTestCard({ ...testCard, [r.id]: e.target.value })} />
              <button type="button" onClick={() => test(r)} disabled={!r.is_active} className={ghostCls}>
                <Zap className="w-4 h-4" /> Test tap
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Cards ───────────────────────────────────────────────────────────────────

function CardsTab() {
  const [kind, setKind] = useState<Kind>("student");
  const [cards, setCards] = useState<CardRow[] | null>(null);
  const [q, setQ] = useState("");
  const [find, setFind] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null); // null = not searched yet
  const [picked, setPicked] = useState<Person | null>(null);
  const [cardNo, setCardNo] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkResult, setBulkResult] = useState<{ linked: number; failed: number; results: any[] } | null>(null);
  const codeLabel = kind === "student" ? "Admission no." : "Employee ID";

  const load = () =>
    api.get("/devices/cards", { params: { kind, q } }).then((r) => setCards(r.data)).catch((e) => toast.error(errMsg(e, "Could not load cards")));

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, q]);

  useEffect(() => {
    setPicked(null); setPeople(null); setFind(""); setBulkResult(null); setBulkText("");
  }, [kind]);

  useEffect(() => {
    if (!find.trim()) { setPeople(null); return; }
    const t = setTimeout(() => {
      api.get("/devices/people", { params: { kind, q: find } }).then((r) => setPeople(r.data)).catch((e) => { setPeople(null); toast.error(errMsg(e, "Could not search")); });
    }, 250);
    return () => clearTimeout(t);
  }, [find, kind]);

  const link = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picked) return toast.error(`Pick a ${kind === "student" ? "student" : "staff member"} first`);
    try {
      setBusy(true);
      await api.post("/devices/cards", { kind, person_id: picked.id, card_no: cardNo.trim() });
      toast.success(`Card ${cardNo.trim()} linked to ${picked.name}`);
      setPicked(null); setCardNo(""); setFind("");
      load();
    } catch (err) {
      toast.error(errMsg(err, "Could not link card"));
    } finally {
      setBusy(false);
    }
  };

  const parsedRows = useMemo(() =>
    bulkText.split(/\r?\n/).map((line) => line.split(/[,\t;]/).map((x) => x.trim().replace(/^"|"$/g, "")))
      .filter((p) => p.length >= 2 && p[0] && p[1])
      .filter((p) => !/admission|employee|code/i.test(p[0]))  // skip a header row
      .map(([code, card_no]) => ({ code, card_no })), [bulkText]);

  const readFile = (f: File | undefined) => {
    if (!f) return;
    f.text().then(setBulkText);
  };

  const bulk = async () => {
    if (parsedRows.length === 0) return toast.error(`Paste lines like: ${codeLabel}, card number`);
    try {
      setBusy(true);
      const r = await api.post("/devices/cards/bulk", { kind, rows: parsedRows });
      setBulkResult(r.data);
      toast.success(`${r.data.linked} linked, ${r.data.failed} failed`);
      load();
    } catch (e) {
      toast.error(errMsg(e, "Bulk upload failed"));
    } finally {
      setBusy(false);
    }
  };

  const unlink = async (c: CardRow) => {
    if (!confirm(`Remove card ${c.card_no} from ${c.name}?`)) return;
    try {
      await api.delete(`/devices/cards/${kind}/${c.id}`);
      load();
    } catch (e) {
      toast.error(errMsg(e, "Could not remove card"));
    }
  };

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
        {(["student", "staff"] as const).map((k) => (
          <button key={k} onClick={() => setKind(k)}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium ${kind === k ? "bg-indigo-600 text-white" : "text-slate-700 hover:bg-slate-50"}`}>
            {k === "student" ? "Students" : "Teachers & staff"}
          </button>
        ))}
      </div>

      <form onSubmit={link} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="font-semibold text-foreground">Link one card</h3>
        {picked ? (
          <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm">
            <span><b>{picked.name}</b> · {picked.code || "—"} · {picked.group_name}
              {picked.card_no ? <span className="text-slate-500"> · current card {picked.card_no} (will be replaced)</span> : null}</span>
            <button type="button" onClick={() => setPicked(null)} className="text-indigo-700 hover:underline">Change</button>
          </div>
        ) : (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input aria-label="Person" placeholder={`Search name or ${codeLabel.toLowerCase()}`} value={find}
              onChange={(e) => setFind(e.target.value)} className={`${inputCls} w-full pl-9`} />
            {people && (
              <div className="absolute z-10 mt-1 w-full max-h-64 overflow-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                {people.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">No one found.</p>}
                {people.map((p) => (
                  <button type="button" key={p.id} onClick={() => { setPicked(p); setPeople(null); }}
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50">
                    <b>{p.name}</b> <span className="text-slate-500">· {p.code || "—"} · {p.group_name}{p.card_no ? ` · card ${p.card_no}` : ""}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <input required maxLength={100} aria-label="Card number" placeholder="Card number (printed on card, or tap it and copy from Tap log)"
            value={cardNo} onChange={(e) => setCardNo(e.target.value)} className={`${inputCls} flex-1 min-w-[220px]`} />
          <button type="submit" disabled={busy || !picked} className={btnCls}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />} Link card
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="font-semibold text-foreground">Link many cards (Excel / CSV)</h3>
        <p className="text-xs text-slate-500">
          One line per person: <b>{codeLabel}, card number</b>. Save Excel as CSV and upload, or paste from Excel.
        </p>
        <textarea aria-label="Cards to link" rows={5} value={bulkText} onChange={(e) => setBulkText(e.target.value)}
          placeholder={kind === "student" ? "ADM-101, 0012345678\nADM-102, 0012345679" : "EMP-1, 0099887766"}
          className={`${inputCls} w-full font-mono`} />
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${ghostCls} cursor-pointer`}>
            <Upload className="w-4 h-4" /> Upload CSV
            <input type="file" accept=".csv,.txt" className="sr-only" onChange={(e) => readFile(e.target.files?.[0])} />
          </label>
          <button type="button" onClick={bulk} disabled={busy || parsedRows.length === 0} className={btnCls}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />} Link {parsedRows.length || ""} {parsedRows.length === 1 ? "card" : "cards"}
          </button>
        </div>
        {bulkResult && bulkResult.failed > 0 && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm">
            <p className="font-semibold text-rose-700 mb-1">{bulkResult.failed} not linked:</p>
            <ul className="space-y-0.5 text-rose-700">
              {bulkResult.results.filter((r) => !r.ok).slice(0, 50).map((r, i) => (
                <li key={i}>{r.code || "(empty)"} · {r.card_no || "(empty)"} — {r.message}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h3 className="font-semibold text-foreground">Linked cards {cards ? `(${cards.length})` : ""}</h3>
          <input aria-label="Search linked cards" placeholder="Search name, code or card" value={q} onChange={(e) => setQ(e.target.value)} className={inputCls} />
        </div>
        {!cards ? <Spinner /> : cards.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No cards linked yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3">Name</th><th className="py-2 pr-3">{codeLabel}</th>
                  <th className="py-2 pr-3">{kind === "student" ? "Class" : "Type"}</th><th className="py-2 pr-3">Card</th><th />
                </tr>
              </thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={c.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium text-foreground">{c.name}</td>
                    <td className="py-2 pr-3 text-slate-700">{c.code || "—"}</td>
                    <td className="py-2 pr-3 text-slate-700">{(kind === "student" ? c.group_name : c.group_name?.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase())) || "—"}</td>
                    <td className="py-2 pr-3 font-mono text-slate-700">{c.card_no}</td>
                    <td className="py-2 text-right">
                      <button onClick={() => unlink(c)} aria-label={`Remove card from ${c.name}`}
                        className="rounded-lg p-1.5 text-slate-500 hover:text-rose-700 hover:bg-slate-100"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Tap log ─────────────────────────────────────────────────────────────────

function TapsTab() {
  const [day, setDay] = useState(todayLocal());
  const [items, setItems] = useState<Tap[] | null>(null);

  const load = () => {
    setItems(null);
    api.get("/devices/taps", { params: { date: day } }).then((r) => setItems(r.data))
      .catch((e) => { setItems([]); toast.error(errMsg(e, "Could not load taps")); });
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [day]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input type="date" aria-label="Day" value={day} max={todayLocal()} onChange={(e) => setDay(e.target.value)} className={inputCls} />
        <button onClick={load} className={ghostCls}><RefreshCw className="w-4 h-4" /> Refresh</button>
        <span className="text-xs text-slate-500">Unknown cards: copy the number and link it in Cards.</span>
      </div>
      {!items ? <Spinner /> : items.length === 0 ? (
        <p className="text-sm text-slate-500 py-6 text-center">No card taps on this day.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-3">Time</th><th className="py-2 pr-3">Card</th><th className="py-2 pr-3">Person</th>
                <th className="py-2 pr-3">Reader</th><th className="py-2">Result</th>
              </tr>
            </thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3 text-slate-700">{t.time}</td>
                  <td className="py-2 pr-3 font-mono text-slate-700">{t.card_no}</td>
                  <td className="py-2 pr-3 text-foreground">{t.person_name || "—"}{t.person_type === "staff" ? " (staff)" : ""}</td>
                  <td className="py-2 pr-3 text-slate-700">{t.device_name || "—"}</td>
                  <td className={`py-2 ${t.is_processed ? "text-green-700" : "text-rose-700"}`}>{t.is_processed ? "Marked" : t.error || "Not applied"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex justify-center py-16">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500/30 border-t-indigo-500" />
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
      <h3 className="text-lg font-semibold text-foreground">{title}</h3>
      <p className="mt-2 text-sm text-slate-500">{text}</p>
    </div>
  );
}
