"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bus, Loader2, MapPin, Pencil, Plus, Route as RouteIcon, Search, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

// ─── Shapes from backend /transport (routers/transport.py) ───
interface Vehicle {
  id: string; name: string; vehicle_number: string; vehicle_type: string; capacity: number; status: string;
  driver_name: string | null; driver_phone: string | null; driver_license: string | null;
  conductor_name: string | null; conductor_phone: string | null;
  insurance_expiry: string | null; fitness_expiry: string | null; permit_expiry: string | null; puc_expiry: string | null;
  gps_device_id: string | null; notes: string | null; routes: string | null; documents_expiring: boolean;
  live: { lat: number; lng: number; speed_kmh: number; fix_at: string; age_sec: number; offline: boolean } | null;
}
interface Stop {
  id: string; stop_name: string; stop_order: number; landmark: string | null; morning_pickup_time: string | null;
  evening_drop_time: string | null; monthly_fare: number | null; lat: number | null; lng: number | null; students: number;
}
interface RouteRow {
  id: string; name: string; vehicle_id: string | null; vehicle_number: string; vehicle_name: string;
  morning_start_time: string | null; evening_start_time: string | null; is_active: boolean; notes: string | null;
  stops: Stop[]; students: number;
}
interface StudentRow {
  id: string; name: string; admission_number: string; class_name: string; section_name: string;
  route_id: string | null; route_name: string | null; stop_id: string | null; stop_name: string | null; pickup_type: string | null;
}

const TYPES: Record<string, string> = { bus: "Bus", mini_bus: "Mini bus", van: "Van", auto: "Auto", car: "Car", other: "Other" };
const STATUS: Record<string, string> = { active: "Active", inactive: "Not in use", maintenance: "In repair" };
const PICKUP: Record<string, string> = { both: "Pickup and drop", pickup_only: "Pickup only", drop_only: "Drop only" };
const DOCS: [keyof Vehicle, string][] = [["insurance_expiry", "Insurance"], ["fitness_expiry", "Fitness"], ["permit_expiry", "Permit"], ["puc_expiry", "PUC"]];

const err = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown; error?: { message?: string } } } })?.response?.data;
  return typeof d?.detail === "string" ? d.detail : d?.error?.message || fallback;
};
const niceDate = (d?: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const input = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const iconBtn = "p-2 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const label = "text-sm text-slate-700 font-medium space-y-1.5 min-w-0";

/** "26.8467, 80.9462" or a Google Maps link (…@26.84,80.94… / …q=26.84,80.94…) → [lat, lng]; "" → [null, null]. */
function parsePoint(s: string): [number | null, number | null] | "bad" {
  const t = s.trim();
  if (!t) return [null, null];
  const m = t.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/) || t.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return "bad";
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : "bad";
}
const mapLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;
const ago = (sec: number) => (sec < 60 ? "just now" : sec < 3600 ? `${Math.floor(sec / 60)} min ago` : sec < 86400 ? `${Math.floor(sec / 3600)} h ago` : `${Math.floor(sec / 86400)} days ago`);

function LiveCell({ v, onMap }: { v: Vehicle; onMap?: () => void }) {
  if (!v.gps_device_id) return <span className="text-slate-400">—</span>;
  if (!v.live) return <span className="text-slate-400">No signal yet</span>;
  const { live } = v;
  const [text, tone] = live.offline ? ["GPS offline", "bg-red-50 text-red-700 ring-red-200"]
    : live.speed_kmh >= 5 ? [`Moving · ${Math.round(live.speed_kmh)} km/h`, "bg-green-50 text-green-700 ring-green-200"]
    : ["Stopped", "bg-slate-100 text-slate-700 ring-slate-200"];
  return (
    <div>
      <span className={`inline-block rounded-md ring-1 px-1.5 py-0.5 text-xs ${tone}`}>{text}</span>
      <p className="text-xs text-slate-500 mt-1">
        {ago(live.age_sec)}{onMap ? <> · <button type="button" className="text-indigo-700 hover:underline" onClick={onMap}>Map</button></> : null}
      </p>
    </div>
  );
}

type Tab = "buses" | "routes" | "students";

export default function TransportPage() {
  const [tab, setTab] = useState<Tab>("buses");
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [routes, setRoutes] = useState<RouteRow[] | null>(null);

  const load = useCallback(async () => {
    try {
      const [v, r] = await Promise.all([api.get("/transport/vehicles"), api.get("/transport/routes")]);
      setVehicles(v.data.data);
      setRoutes(r.data.data);
    } catch (e) {
      toast.error(err(e, "Could not load transport"));
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Live bus status refreshes while the Buses tab is open.
  useEffect(() => {
    if (tab !== "buses") return;
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [tab, load]);

  const tabs: [Tab, string, React.ElementType, number | undefined][] = [
    ["buses", "Buses", Bus, vehicles?.length], ["routes", "Routes & stops", RouteIcon, routes?.length],
    ["students", "Students", Users, routes?.reduce((n, r) => n + r.students, 0)],
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><Bus className="w-6 h-6" />Transport</h1>
        <p className="text-sm text-slate-500 mt-1">Buses, routes with their stops, and which stop each student uses. Parents see their child&apos;s bus and stop in the app.</p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist">
        {tabs.map(([k, name, Icon, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`inline-flex items-center gap-2 h-10 rounded-lg px-4 text-sm font-medium border ${tab === k ? "bg-indigo-600 border-indigo-600 text-white" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"}`}>
            <Icon className="w-4 h-4" />{name}{n !== undefined ? <span className={`text-xs ${tab === k ? "text-indigo-100" : "text-slate-400"}`}>{n}</span> : null}
          </button>
        ))}
      </div>

      {!vehicles || !routes ? (
        <div className="py-16 text-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-600 inline" /></div>
      ) : tab === "buses" ? (
        <Buses vehicles={vehicles} onChange={load} />
      ) : tab === "routes" ? (
        <Routes routes={routes} vehicles={vehicles} onChange={load} />
      ) : (
        <Students routes={routes} onChange={load} />
      )}
    </div>
  );
}

// ─── Buses ───

function Buses({ vehicles, onChange }: { vehicles: Vehicle[]; onChange: () => void }) {
  const [editing, setEditing] = useState<Vehicle | "new" | null>(null);
  const [mapId, setMapId] = useState<string | null>(null);
  const mapBus = vehicles.find((v) => v.id === mapId && v.live); // follows the 30 s reload
  const remove = async (v: Vehicle) => {
    if (!confirm(`Remove ${v.name} (${v.vehicle_number})? Its routes stay, without a bus.`)) return;
    try {
      await api.delete(`/transport/vehicles/${v.id}`);
      toast.success("Bus removed");
      onChange();
    } catch (e) {
      toast.error(err(e, "Could not remove the bus"));
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button type="button" className={btnPrimary} onClick={() => setEditing("new")}><Plus className="w-4 h-4" />Add bus</button></div>
      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left font-medium px-4 py-3">Bus</th>
                <th className="text-left font-medium px-4 py-3">Driver</th>
                <th className="text-left font-medium px-4 py-3">Routes</th>
                <th className="text-left font-medium px-4 py-3">GPS device</th>
                <th className="text-left font-medium px-4 py-3">Live</th>
                <th className="text-left font-medium px-4 py-3">Documents</th>
                <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vehicles.length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-slate-500">No buses yet. Add the school&apos;s first bus.</td></tr>
              ) : vehicles.map((v) => (
                <tr key={v.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{v.name}</p>
                    <p className="text-slate-500">{v.vehicle_number} · {TYPES[v.vehicle_type] || v.vehicle_type} · {v.capacity} seats</p>
                    {v.status !== "active" ? <span className="mt-1 inline-block rounded-md bg-amber-50 text-amber-800 ring-1 ring-amber-200 px-1.5 py-0.5 text-xs">{STATUS[v.status] || v.status}</span> : null}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{v.driver_name || "—"}{v.driver_phone ? <p className="text-slate-500">{v.driver_phone}</p> : null}</td>
                  <td className="px-4 py-3 text-slate-700 max-w-[200px]">{v.routes || <span className="text-slate-400">Not on a route</span>}</td>
                  <td className="px-4 py-3 text-slate-700 font-mono text-xs">{v.gps_device_id || <span className="font-sans text-slate-400">Not added</span>}</td>
                  <td className="px-4 py-3"><LiveCell v={v} onMap={() => setMapId(v.id)} /></td>
                  <td className="px-4 py-3">
                    {v.documents_expiring ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-red-50 text-red-700 ring-1 ring-red-200 px-1.5 py-0.5 text-xs"><AlertTriangle className="w-3.5 h-3.5" />Expiring soon</span>
                    ) : DOCS.some(([k]) => v[k]) ? <span className="text-slate-500 text-xs">OK</span> : <span className="text-slate-400 text-xs">Not added</span>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button type="button" className={iconBtn} aria-label={`Edit ${v.name}`} onClick={() => setEditing(v)}><Pencil className="w-4 h-4" /></button>
                    <button type="button" className={iconBtn} aria-label={`Remove ${v.name}`} onClick={() => remove(v)}><Trash2 className="w-4 h-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {mapBus?.live ? (
        <Modal title={`${mapBus.name} · ${mapBus.vehicle_number}`} onClose={() => setMapId(null)} wide>
          <div className="p-6 space-y-3">
            <LiveCell v={mapBus} />
            {/* shortcut: key-free Google embed (pin only); switch to the Maps JavaScript API once the school's Google key exists. */}
            <iframe title={`Location of ${mapBus.name}`} className="w-full h-80 rounded-lg border border-slate-200"
              referrerPolicy="no-referrer-when-downgrade" src={`https://maps.google.com/maps?q=${mapBus.live.lat},${mapBus.live.lng}&z=15&output=embed`} />
            <a className="text-sm text-indigo-700 hover:underline" href={mapLink(mapBus.live.lat, mapBus.live.lng)} target="_blank" rel="noreferrer">Open in Google Maps</a>
          </div>
        </Modal>
      ) : null}
      {editing ? <BusModal v={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChange(); }} /> : null}
    </div>
  );
}

function BusModal({ v, onClose, onSaved }: { v: Vehicle | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: v?.name || "", vehicle_number: v?.vehicle_number || "", vehicle_type: v?.vehicle_type || "bus", capacity: String(v?.capacity ?? 40),
    status: v?.status || "active", driver_name: v?.driver_name || "", driver_phone: v?.driver_phone || "", driver_license: v?.driver_license || "",
    conductor_name: v?.conductor_name || "", conductor_phone: v?.conductor_phone || "", gps_device_id: v?.gps_device_id || "",
    insurance_expiry: v?.insurance_expiry || "", fitness_expiry: v?.fitness_expiry || "", permit_expiry: v?.permit_expiry || "",
    puc_expiry: v?.puc_expiry || "", notes: v?.notes || "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (v) await api.patch(`/transport/vehicles/${v.id}`, f);
      else await api.post("/transport/vehicles", f);
      toast.success(v ? "Bus saved" : "Bus added");
      onSaved();
    } catch (x) {
      toast.error(err(x, "Could not save the bus"));
      setSaving(false);
    }
  };
  const text = (k: keyof typeof f, name: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={label}>{name}<input className={`${input} w-full`} value={f[k]} onChange={set(k)} {...extra} /></label>
  );
  return (
    <Modal title={v ? `Edit ${v.name}` : "Add bus"} onClose={onClose} wide>
      <form onSubmit={save}>
        <div className="p-6 grid sm:grid-cols-2 gap-4">
          {text("name", "Bus name", { required: true, maxLength: 100, placeholder: "Bus 1" })}
          {text("vehicle_number", "Bus number", { required: true, maxLength: 20, placeholder: "UP32 AB 1234" })}
          <label className={label}>Type
            <select className={`${input} w-full`} value={f.vehicle_type} onChange={set("vehicle_type")}>{Object.entries(TYPES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          </label>
          {text("capacity", "Seats", { type: "number", min: 1, max: 200, required: true })}
          <label className={label}>Status
            <select className={`${input} w-full`} value={f.status} onChange={set("status")}>{Object.entries(STATUS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          </label>
          {text("gps_device_id", "GPS device ID / IMEI (optional)", { maxLength: 20, pattern: "[A-Za-z0-9]{5,20}", title: "5 to 20 letters or digits", inputMode: "numeric" })}
          {text("driver_name", "Driver name", { maxLength: 200 })}
          {text("driver_phone", "Driver phone", { maxLength: 15, inputMode: "tel" })}
          {text("driver_license", "Driving licence no", { maxLength: 50 })}
          {text("conductor_name", "Conductor / attendant name", { maxLength: 200 })}
          {text("conductor_phone", "Conductor phone", { maxLength: 15, inputMode: "tel" })}
          <div className="hidden sm:block" />
          {DOCS.map(([k, n]) => <React.Fragment key={k}>{text(k as keyof typeof f, `${n} expiry`, { type: "date" })}</React.Fragment>)}
          <label className={`${label} sm:col-span-2`}>Notes (optional)<input maxLength={1000} className={`${input} w-full`} value={f.notes} onChange={set("notes")} /></label>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
          <button type="submit" className={btnPrimary} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Save bus</button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Routes and stops ───

function Routes({ routes, vehicles, onChange }: { routes: RouteRow[]; vehicles: Vehicle[]; onChange: () => void }) {
  const [editing, setEditing] = useState<RouteRow | "new" | null>(null);
  const [stopFor, setStopFor] = useState<{ route: RouteRow; stop: Stop | null } | null>(null);
  const del = async (url: string, what: string, ok: string) => {
    if (!confirm(`Remove ${what}?`)) return;
    try {
      await api.delete(url);
      toast.success(ok);
      onChange();
    } catch (e) {
      toast.error(err(e, "Could not remove it"));
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button type="button" className={btnPrimary} onClick={() => setEditing("new")}><Plus className="w-4 h-4" />Add route</button></div>
      {routes.length === 0 ? (
        <div className={`${card} py-10 text-center text-slate-500`}>No routes yet. Add a route, then its stops in order.</div>
      ) : routes.map((r) => (
        <section key={r.id} className={card} aria-label={r.name}>
          <div className="flex flex-wrap items-start justify-between gap-3 p-4 border-b border-slate-100">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">{r.name}{!r.is_active ? <span className="ml-2 text-xs font-normal text-amber-700">Not running</span> : null}</h2>
              <p className="text-sm text-slate-500">
                {r.vehicle_number ? `${r.vehicle_name} · ${r.vehicle_number}` : "No bus"} · Morning {r.morning_start_time || "—"} · Evening {r.evening_start_time || "—"} · {r.students} student(s)
              </p>
            </div>
            <div className="flex gap-1">
              <button type="button" className={btnSecondary} onClick={() => setStopFor({ route: r, stop: null })}><Plus className="w-4 h-4" />Add stop</button>
              <button type="button" className={iconBtn} aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}><Pencil className="w-4 h-4" /></button>
              <button type="button" className={iconBtn} aria-label={`Remove ${r.name}`} onClick={() => del(`/transport/routes/${r.id}`, `route ${r.name} and its stops`, "Route removed")}><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead className="text-slate-500 text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left font-medium px-4 py-2 w-12">No</th>
                  <th className="text-left font-medium px-4 py-2">Stop</th>
                  <th className="text-left font-medium px-4 py-2">Pickup</th>
                  <th className="text-left font-medium px-4 py-2">Drop</th>
                  <th className="text-right font-medium px-4 py-2">Fare / month</th>
                  <th className="text-left font-medium px-4 py-2">Map point</th>
                  <th className="text-right font-medium px-4 py-2">Students</th>
                  <th className="px-4 py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {r.stops.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-500">No stops yet.</td></tr>
                ) : r.stops.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2 text-slate-500">{s.stop_order}</td>
                    <td className="px-4 py-2 text-slate-900">{s.stop_name}{s.landmark ? <p className="text-xs text-slate-500">{s.landmark}</p> : null}</td>
                    <td className="px-4 py-2 text-slate-700">{s.morning_pickup_time || "—"}</td>
                    <td className="px-4 py-2 text-slate-700">{s.evening_drop_time || "—"}</td>
                    <td className="px-4 py-2 text-right text-slate-700">{s.monthly_fare != null ? `₹${s.monthly_fare.toLocaleString("en-IN")}` : "—"}</td>
                    <td className="px-4 py-2">
                      {s.lat != null && s.lng != null ? (
                        <a className="inline-flex items-center gap-1 text-indigo-700 hover:underline" href={mapLink(s.lat, s.lng)} target="_blank" rel="noreferrer"><MapPin className="w-3.5 h-3.5" />Open</a>
                      ) : <span className="text-xs text-amber-700">Not set</span>}
                    </td>
                    <td className="px-4 py-2 text-right text-slate-700">{s.students}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <button type="button" className={iconBtn} aria-label={`Edit ${s.stop_name}`} onClick={() => setStopFor({ route: r, stop: s })}><Pencil className="w-4 h-4" /></button>
                      <button type="button" className={iconBtn} aria-label={`Remove ${s.stop_name}`} onClick={() => del(`/transport/stops/${s.id}`, `stop ${s.stop_name}`, "Stop removed")}><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {editing ? <RouteModal r={editing === "new" ? null : editing} vehicles={vehicles} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChange(); }} /> : null}
      {stopFor ? <StopModal route={stopFor.route} s={stopFor.stop} onClose={() => setStopFor(null)} onSaved={() => { setStopFor(null); onChange(); }} /> : null}
    </div>
  );
}

function RouteModal({ r, vehicles, onClose, onSaved }: { r: RouteRow | null; vehicles: Vehicle[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: r?.name || "", vehicle_id: r?.vehicle_id || "", morning_start_time: r?.morning_start_time || "",
    evening_start_time: r?.evening_start_time || "", is_active: r?.is_active ?? true, notes: r?.notes || "" });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (r) await api.patch(`/transport/routes/${r.id}`, f);
      else await api.post("/transport/routes", f);
      toast.success(r ? "Route saved" : "Route added. Now add its stops.");
      onSaved();
    } catch (x) {
      toast.error(err(x, "Could not save the route"));
      setSaving(false);
    }
  };
  return (
    <Modal title={r ? `Edit ${r.name}` : "Add route"} onClose={onClose}>
      <form onSubmit={save}>
        <div className="p-6 grid sm:grid-cols-2 gap-4">
          <label className={`${label} sm:col-span-2`}>Route name<input required maxLength={200} placeholder="Route 1 - Civil Lines" className={`${input} w-full`} value={f.name} onChange={set("name")} /></label>
          <label className={`${label} sm:col-span-2`}>Bus
            <select className={`${input} w-full`} value={f.vehicle_id} onChange={set("vehicle_id")}>
              <option value="">No bus yet</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.vehicle_number}</option>)}
            </select>
          </label>
          <label className={label}>Morning trip starts<input type="time" className={`${input} w-full`} value={f.morning_start_time} onChange={set("morning_start_time")} /></label>
          <label className={label}>Evening trip starts<input type="time" className={`${input} w-full`} value={f.evening_start_time} onChange={set("evening_start_time")} /></label>
          <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="w-4 h-4" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} />Route is running
          </label>
          <label className={`${label} sm:col-span-2`}>Notes (optional)<input maxLength={1000} className={`${input} w-full`} value={f.notes} onChange={set("notes")} /></label>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
          <button type="submit" className={btnPrimary} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Save route</button>
        </div>
      </form>
    </Modal>
  );
}

function StopModal({ route, s, onClose, onSaved }: { route: RouteRow; s: Stop | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    stop_name: s?.stop_name || "", stop_order: String(s?.stop_order ?? (route.stops.length ? Math.max(...route.stops.map((x) => x.stop_order)) + 1 : 1)),
    landmark: s?.landmark || "", morning_pickup_time: s?.morning_pickup_time || "", evening_drop_time: s?.evening_drop_time || "",
    monthly_fare: s?.monthly_fare != null ? String(s.monthly_fare) : "", point: s?.lat != null && s?.lng != null ? `${s.lat}, ${s.lng}` : "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const point = parsePoint(f.point);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (point === "bad") return toast.error("Map point: paste a Google Maps link or type latitude, longitude");
    setSaving(true);
    const { point: _p, ...rest } = f;
    const body = { ...rest, lat: point[0], lng: point[1] };
    try {
      if (s) await api.patch(`/transport/stops/${s.id}`, body);
      else await api.post(`/transport/routes/${route.id}/stops`, body);
      toast.success(s ? "Stop saved" : "Stop added");
      onSaved();
    } catch (x) {
      toast.error(err(x, "Could not save the stop"));
      setSaving(false);
    }
  };
  return (
    <Modal title={s ? `Edit ${s.stop_name}` : `Add stop on ${route.name}`} onClose={onClose}>
      <form onSubmit={save}>
        <div className="p-6 grid sm:grid-cols-2 gap-4">
          <label className={label}>Stop name<input required maxLength={200} className={`${input} w-full`} value={f.stop_name} onChange={set("stop_name")} /></label>
          <label className={label}>Stop number (order)<input required type="number" min={1} max={500} className={`${input} w-full`} value={f.stop_order} onChange={set("stop_order")} /></label>
          <label className={`${label} sm:col-span-2`}>Landmark (optional)<input maxLength={200} className={`${input} w-full`} value={f.landmark} onChange={set("landmark")} /></label>
          <label className={label}>Morning pickup<input type="time" className={`${input} w-full`} value={f.morning_pickup_time} onChange={set("morning_pickup_time")} /></label>
          <label className={label}>Evening drop<input type="time" className={`${input} w-full`} value={f.evening_drop_time} onChange={set("evening_drop_time")} /></label>
          <label className={label}>Fare per month (₹, optional)<input type="number" min={0} step="1" className={`${input} w-full`} value={f.monthly_fare} onChange={set("monthly_fare")} /></label>
          <div className="hidden sm:block" />
          <label className={`${label} sm:col-span-2`}>Map point
            <input className={`${input} w-full`} value={f.point} onChange={set("point")} placeholder="Paste a Google Maps link, or 26.8467, 80.9462" />
            <span className="block text-xs font-normal text-slate-500">
              In Google Maps, long-press the stop, copy the numbers shown (or share the link) and paste here. Used for the &quot;bus is near your stop&quot; alert to parents.
              {point !== "bad" && point[0] != null ? <> <a className="text-indigo-700 hover:underline" href={mapLink(point[0], point[1]!)} target="_blank" rel="noreferrer">Check on map</a></> : null}
              {point === "bad" ? <span className="text-red-600"> Could not read a point from this.</span> : null}
            </span>
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
          <button type="submit" className={btnPrimary} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Save stop</button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Students ───

function Students({ routes, onChange }: { routes: RouteRow[]; onChange: () => void }) {
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [onlyAssigned, setOnlyAssigned] = useState(false);
  const [rows, setRows] = useState<StudentRow[] | null>(null);
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    api.get("/classes").then((r) => {
      const d = r.data?.data ?? r.data;
      setClasses((Array.isArray(d) ? d : d?.items || []).map((c: { id: string; name: string }) => ({ id: c.id, name: c.name })));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const res = await api.get("/transport/students", { params: { q, class_id: classId || undefined, route_id: routeId || undefined, only_assigned: onlyAssigned } });
        if (!stale) { setRows(res.data.data); setYear(res.data.year); }
      } catch (e) {
        if (!stale) toast.error(err(e, "Could not load students"));
      }
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [q, classId, routeId, onlyAssigned, reloadKey]);

  const stops = routes.flatMap((r) => r.stops.map((s) => ({ ...s, route: r.name })));
  const save = async (s: StudentRow, stopId: string, pickup: string) => {
    setBusy(s.id);
    try {
      if (stopId) await api.post("/transport/assign", { student_id: s.id, stop_id: stopId, pickup_type: pickup || "both" });
      else await api.delete(`/transport/assignments/${s.id}`);
      toast.success(stopId ? `${s.name}: stop saved` : `${s.name} removed from the bus`);
      setReloadKey((k) => k + 1);
      onChange();
    } catch (e) {
      toast.error(err(e, "Could not save"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {stops.length === 0 ? <p className="rounded-lg bg-amber-50 text-amber-800 ring-1 ring-amber-200 px-3 py-2 text-sm">Add a route with stops first, then give students their stop here.</p> : null}
      <div className={`${card} p-4 flex flex-wrap items-end gap-3`}>
        <label className={`${label} flex-1 basis-48`}>Search
          <span className="relative block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
            <input className={`${input} w-full pl-9`} value={q} maxLength={60} placeholder="Name or admission no" onChange={(e) => setQ(e.target.value)} />
          </span>
        </label>
        <label className={label}>Class
          <select className={`${input} w-full`} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">All classes</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className={label}>Route
          <select className={`${input} w-full`} value={routeId} onChange={(e) => setRouteId(e.target.value)}>
            <option value="">All</option>{routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="inline-flex items-center gap-2 h-10 text-sm text-slate-700">
          <input type="checkbox" className="w-4 h-4" checked={onlyAssigned} onChange={(e) => setOnlyAssigned(e.target.checked)} />Only students on a bus
        </label>
      </div>
      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left font-medium px-4 py-3">Student</th>
                <th className="text-left font-medium px-4 py-3">Class</th>
                <th className="text-left font-medium px-4 py-3">Stop {year ? <span className="normal-case">({year})</span> : null}</th>
                <th className="text-left font-medium px-4 py-3">Uses bus for</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!rows ? (
                <tr><td colSpan={4} className="py-10 text-center"><Loader2 className="w-5 h-5 animate-spin text-indigo-600 inline" /></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={4} className="py-10 text-center text-slate-500">No students found.</td></tr>
              ) : rows.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2"><p className="text-slate-900">{s.name}</p><p className="text-xs text-slate-500">{s.admission_number}</p></td>
                  <td className="px-4 py-2 text-slate-700">{[s.class_name, s.section_name].filter(Boolean).join(" - ") || "—"}</td>
                  <td className="px-4 py-2">
                    <select aria-label={`Stop for ${s.name}`} className={`${input} w-full max-w-xs`} disabled={busy === s.id || stops.length === 0}
                      value={s.stop_id || ""} onChange={(e) => save(s, e.target.value, s.pickup_type || "both")}>
                      <option value="">Not on a bus</option>
                      {routes.map((r) => (
                        <optgroup key={r.id} label={r.name}>{r.stops.map((st) => <option key={st.id} value={st.id}>{st.stop_order}. {st.stop_name}</option>)}</optgroup>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-2">
                    {s.stop_id ? (
                      <select aria-label={`Bus use for ${s.name}`} className={`${input} w-full max-w-[180px]`} disabled={busy === s.id}
                        value={s.pickup_type || "both"} onChange={(e) => save(s, s.stop_id!, e.target.value)}>
                        {Object.entries(PICKUP).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                      </select>
                    ) : <span className="text-slate-400">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows && rows.length === 300 ? <p className="px-4 py-3 text-xs text-slate-500 border-t border-slate-100">Showing the first 300. Search or pick a class to see others.</p> : null}
      </div>
    </div>
  );
}

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`bg-white rounded-xl shadow-xl w-full ${wide ? "max-w-2xl" : "max-w-lg"} max-h-[90vh] overflow-y-auto`}>
        <div className="flex items-center justify-between gap-3 px-6 pt-5">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
