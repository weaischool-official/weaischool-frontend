// ============================================================
// WEAISCHOOL TEC — Super Admin Sidebar Navigation
// Includes Dashboard Links, Backend Status, and Clear Logout
// ============================================================

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  School,
  Terminal,
  History,
  IndianRupee,
  Settings,
  LogOut,
  Smartphone,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useQuery } from "@tanstack/react-query";
import { authApi, healthApi } from "@/lib/api";
import { toast } from "sonner";
import { authStorage } from "@/lib/authStorage";
import { canOpen, sectionFor, useSaSections } from "@/lib/saAccess";

const mainNavItems = [
  {
    title: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Schools",
    href: "/schools",
    icon: School,
  },
  {
    title: "Apps",
    href: "/apps",
    icon: Smartphone,
  },
  {
    title: "Finance",
    href: "/finance",
    icon: IndianRupee,
  },
  {
    title: "AI",
    href: "/ai",
    icon: Sparkles,
  },
  {
    title: "Activity Log",
    href: "/activity",
    icon: History,
  },
  {
    title: "God Mode",
    href: "/god-mode",
    icon: Terminal,
  },
  {
    title: "Members",
    href: "/members",
    icon: Users,
  },
  {
    title: "Settings",
    href: "/settings",
    icon: Settings,
  },
];

export function Sidebar({ open = false, onClose }: { open?: boolean; onClose?: () => void } = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuthStore();
  const { data: sections } = useSaSections();
  // One lost answer (server restarting, internet gone for a moment) must not leave the light red: ask again every 5 seconds
  // until it answers, and at once when the person comes back to this tab (a hidden tab does not ask).
  // Some browser blockers stop only the /health address: then an ordinary request decides.
  const health = useQuery({
    queryKey: ["backend-health"], queryFn: () => healthApi.check().catch(() => authApi.me()).then(() => true), retry: 2, staleTime: 0,
    refetchInterval: (q) => (q.state.status === "error" ? 5_000 : 60_000), refetchOnWindowFocus: true,
  });

  const light = (
    <>
      <span className={`w-2 h-2 rounded-full ring-4 ${health.isError ? "bg-rose-400 ring-rose-400/20" : health.isSuccess ? "bg-emerald-400 ring-emerald-400/20" : "bg-slate-400 ring-slate-400/20"}`} aria-hidden="true" />
      {health.isError ? "Not answering, trying again…" : health.isSuccess ? "Backend online" : "Checking backend…"}
    </>
  );

  const handleSuperAdminLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore API errors
    } finally {
      if (typeof window !== "undefined") {
        authStorage.removeItem("access_token");
        authStorage.removeItem("token");
        authStorage.removeItem("userToken");
        authStorage.removeItem("refresh_token");
        authStorage.removeItem("user");
        authStorage.removeItem("weaischool-admin-auth");
      }
      logout();
      toast.success("Super Admin Logged Out");
      router.replace("/login");
    }
  };

  return (
    <>
    {open && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={onClose} aria-hidden="true" />}
    <aside
      className={`fixed md:static inset-y-0 left-0 z-50 w-64 bg-sidebar text-white flex flex-col h-screen flex-shrink-0 transform transition-[translate,visibility] duration-200 md:visible md:translate-x-0 ${
        open ? "translate-x-0" : "invisible -translate-x-full"
      }`}
    >
      {/* Platform branding */}
      <div className="h-16 flex items-center gap-3 px-5 border-b border-white/10">
        {/* eslint-disable-next-line @next/next/no-img-element -- 6 KB, already the right size */}
        <img src="/weai-logo.webp" alt="" width={40} height={40} className="w-10 h-10 rounded-lg ring-1 ring-white/15" />
        <div className="flex-1">
          <p className="font-semibold text-white text-sm leading-tight">WeAISchool</p>
          <p className="text-xs text-slate-400">Super admin</p>
        </div>
        <button type="button" onClick={onClose} className="md:hidden p-1 text-slate-400 hover:text-white" aria-label="Close menu">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main navigation */}
      <nav className="flex-1 p-3 overflow-y-auto">
        <p className="text-[11px] font-semibold text-slate-500 uppercase px-3 mt-2 mb-1.5 tracking-wider">Platform</p>
        <div className="space-y-0.5">
          {mainNavItems.filter((item) => sections !== undefined && canOpen(sections, sectionFor(item.href))).map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive ? "bg-indigo-600 text-white" : "text-slate-300 hover:text-white hover:bg-white/5"
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${isActive ? "text-white" : "text-slate-400"}`} aria-hidden="true" />
                <span>{item.title}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Bottom: backend status and logout */}
      <div className="p-3 border-t border-white/10 space-y-1">
        {sections === null ? ( // the owner: God Mode says what is wrong and what to do
          <Link href="/god-mode" onClick={onClose} title="Open the server check" className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/5">{light}</Link>
        ) : <div className="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-400">{light}</div>}
        <button
          type="button"
          onClick={handleSuperAdminLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
        >
          <LogOut className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Log out</span>
        </button>
      </div>
    </aside>
    </>
  );
}
