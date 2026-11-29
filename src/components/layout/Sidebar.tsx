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
  Settings,
  LogOut,
  ShieldAlert,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { authApi } from "@/lib/api";
import { toast } from "sonner";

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
    title: "God Mode",
    href: "/god-mode",
    icon: Terminal,
  },
  {
    title: "Settings",
    href: "/settings",
    icon: Settings,
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuthStore();

  const handleSuperAdminLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore API errors
    } finally {
      if (typeof window !== "undefined") {
        localStorage.removeItem("access_token");
        localStorage.removeItem("token");
        localStorage.removeItem("userToken");
        localStorage.removeItem("refresh_token");
        localStorage.removeItem("user");
        localStorage.removeItem("weaischool-admin-auth");
      }
      logout();
      toast.success("Super Admin Logged Out");
      router.replace("/login");
    }
  };

  return (
    <aside className="w-64 bg-sidebar text-white flex flex-col h-screen flex-shrink-0">
      {/* Platform branding */}
      <div className="h-16 flex items-center gap-3 px-5 border-b border-white/10">
        <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center">
          <ShieldAlert className="w-5 h-5 text-white" aria-hidden="true" />
        </div>
        <div>
          <p className="font-semibold text-white text-sm leading-tight">WeAISchool</p>
          <p className="text-xs text-slate-400">Super admin</p>
        </div>
      </div>

      {/* Main navigation */}
      <nav className="flex-1 p-3 overflow-y-auto">
        <p className="text-[11px] font-semibold text-slate-500 uppercase px-3 mt-2 mb-1.5 tracking-wider">Platform</p>
        <div className="space-y-0.5">
          {mainNavItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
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
        <div className="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400 ring-4 ring-emerald-400/20" aria-hidden="true" />
          Backend online
        </div>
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
  );
}
