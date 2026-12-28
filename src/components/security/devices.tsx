"use client";

import { Laptop, Smartphone } from "lucide-react";

export type Device = {
  id: string;
  kind: "phone" | "computer";
  label: string;
  ip: string;
  created_at: string;
  last_seen: string;
  current: boolean;
};

export function DeviceIcon({ kind, className = "w-4 h-4" }: { kind: Device["kind"]; className?: string }) {
  return kind === "phone" ? <Smartphone className={className} aria-hidden="true" /> : <Laptop className={className} aria-hidden="true" />;
}

export function when(iso: string) {
  return iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";
}

// One device row: icon, name, signed-in time, and a Sign out button (none for this device)
export function DeviceRow({ d, onSignOut, busy }: { d: Device; onSignOut?: () => void; busy?: boolean }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="h-8 w-8 rounded-lg bg-slate-100 grid place-items-center text-slate-600 flex-shrink-0">
        <DeviceIcon kind={d.kind} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-800 truncate">
          {d.label}
          {d.current && <span className="ml-2 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">This device</span>}
        </p>
        <p className="text-xs text-slate-500 truncate">
          Signed in {when(d.created_at)} · last active {when(d.last_seen)}{d.ip ? ` · ${d.ip}` : ""}
        </p>
      </div>
      {!d.current && onSignOut && (
        <button
          type="button"
          onClick={onSignOut}
          disabled={busy}
          className="text-xs font-medium text-red-600 hover:bg-red-50 px-2 py-1 rounded-md disabled:opacity-50"
        >
          Sign out
        </button>
      )}
    </div>
  );
}
