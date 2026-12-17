"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { authApi } from "@/lib/api";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Device, DeviceIcon, DeviceRow } from "./devices";

type Sessions = { phone: number; computer: number; sessions: Device[] };

// Header badge: on how many phones and computers this login is signed in; opens the list to sign devices out
export function DeviceMenu() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["my-sessions"],
    queryFn: () => authApi.sessions().then((r) => r.data as Sessions),
    refetchOnWindowFocus: true,
    staleTime: 0, // never show another login's or an old count
    refetchOnMount: "always",
  });
  const done = (msg: string) => {
    qc.invalidateQueries({ queryKey: ["my-sessions"] });
    qc.invalidateQueries({ queryKey: ["security"] });
    toast.success(msg);
  };
  const fail = (e: any) => toast.error(e?.response?.data?.detail || "Could not sign out the device");
  const one = useMutation({ mutationFn: (sid: string) => authApi.signOutDevice(sid), onSuccess: () => done("Device signed out"), onError: fail });
  const others = useMutation({
    mutationFn: () => authApi.signOutOtherDevices().then((r) => r.data as { signed_out: number }),
    onSuccess: (d) => done(`${d.signed_out} device(s) signed out`),
    onError: fail,
  });

  if (!data) return null;
  const otherCount = data.sessions.filter((s) => !s.current).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex items-center gap-3 h-9 px-2.5 rounded-lg text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        aria-label={`Signed in on ${data.phone} phone(s) and ${data.computer} computer(s)`}
        title="Devices where you are signed in"
      >
        <span className="flex items-center gap-1 text-sm font-medium">
          <DeviceIcon kind="phone" /> {data.phone}
        </span>
        <span className="flex items-center gap-1 text-sm font-medium">
          <DeviceIcon kind="computer" /> {data.computer}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-96 max-w-[calc(100vw-2rem)]">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-slate-500 font-normal">
            Signed in on {data.phone} phone(s) and {data.computer} computer(s)
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <div className="px-2 max-h-80 overflow-y-auto divide-y divide-slate-100">
          {data.sessions.map((d) => (
            <DeviceRow key={d.id} d={d} busy={one.isPending} onSignOut={() => one.mutate(d.id)} />
          ))}
        </div>
        {otherCount > 0 && (
          <>
            <DropdownMenuSeparator />
            <button
              type="button"
              onClick={() => others.mutate()}
              disabled={others.isPending}
              className="w-full text-left px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-md disabled:opacity-50"
            >
              Sign out all other devices ({otherCount})
            </button>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
