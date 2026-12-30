"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { authApi } from "@/lib/api";
import { LoadError } from "@/components/shared/LoadError";
import { Device, DeviceRow } from "./devices";

type Security = {
  max_devices: number;
  max_allowed: number;
  users: { id: string; email: string; name: string; role: string; sessions: Device[]; protected?: boolean }[];
};

const ROLE: Record<string, string> = { SUPER_ADMIN: "Super admin", SCHOOL_ADMIN: "School admin", NON_TEACHING_STAFF: "Management" };

// Settings > Security: the device limit for panel logins, and every panel login's devices
export function SecuritySettings({ scope }: { scope: "platform" | "school" }) {
  const qc = useQueryClient();
  const { data, isError, refetch } = useQuery({
    queryKey: ["security"],
    queryFn: () => authApi.security().then((r) => r.data as Security),
  });
  const [limit, setLimit] = useState(0);
  useEffect(() => { if (data) setLimit(data.max_devices); }, [data]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["security"] });
    qc.invalidateQueries({ queryKey: ["my-sessions"] });
  };
  const fail = (e: any) => toast.error(e?.response?.data?.detail || "Something went wrong");
  const save = useMutation({
    mutationFn: () => authApi.setDeviceLimit(limit),
    onSuccess: () => { refresh(); toast.success(limit ? `Limit set to ${limit} device(s) per login` : "Device limit removed"); },
    onError: fail,
  });
  const signOut = useMutation({
    mutationFn: ({ user, sid }: { user: string; sid: string }) => authApi.signOutUserDevice(user, sid),
    onSuccess: () => { refresh(); toast.success("Device signed out"); },
    onError: fail,
  });

  const who = scope === "platform" ? "Super Admin login" : "school admin and management login";
  const options = Array.from({ length: data?.max_allowed ?? 20 }, (_, i) => i + 1);

  return (
    <section id="security" className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-indigo-50 grid place-items-center">
          <ShieldCheck className="w-5 h-5 text-indigo-600" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Security</h2>
          <p className="text-sm text-slate-500">Devices where each {who} is signed in, and how many are allowed.</p>
        </div>
      </div>

      {isError && !data ? <LoadError onRetry={refetch} /> : !data ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
          >
            <div className="space-y-1">
              <label htmlFor="device-limit" className="text-sm font-medium text-slate-700">Devices allowed per login</label>
              <select
                id="device-limit"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="block h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value={0}>No limit</option>
                {options.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <button
              type="submit"
              disabled={save.isPending || limit === data.max_devices}
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50"
            >
              {save.isPending ? "Saving…" : "Save"}
            </button>
            <p className="w-full text-xs text-slate-500">
              Checked at every sign in: when a login is already on this many devices, its oldest device is signed out.
              Phones and computers count together. Teacher and parent app logins are not limited.
            </p>
          </form>

          <div className="space-y-4">
            {data.users.map((u) => (
              <div key={u.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-slate-900">{u.name || u.email}</p>
                  <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">{ROLE[u.role] ?? u.role}</span>
                  <span className="text-xs text-slate-500">{u.email}</span>
                  <span className="ml-auto text-xs text-slate-500">{u.sessions.length} device(s)</span>
                </div>
                {u.sessions.length === 0 ? (
                  <p className="text-sm text-slate-500 mt-2">Not signed in anywhere.</p>
                ) : (
                  <div className="mt-1 divide-y divide-slate-100">
                    {u.sessions.map((d) => (
                      <DeviceRow key={d.id} d={d} busy={signOut.isPending} onSignOut={u.protected ? undefined : () => signOut.mutate({ user: u.id, sid: d.id })} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
