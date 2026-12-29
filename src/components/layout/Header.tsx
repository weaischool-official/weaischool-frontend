// ============================================================
// WEAISCHOOL TEC — Top Header Bar
// User info + Smart Logout (School Panel aware)
// ============================================================

"use client";

import { useRouter, useParams } from "next/navigation";
import { KeyRound, LogOut, User, ChevronDown } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { authApi } from "@/lib/api";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getInitials } from "@/lib/utils";
import { toast } from "sonner";
import { authStorage } from "@/lib/authStorage";
import { DeviceMenu } from "@/components/security/DeviceMenu";
import { BranchSwitcher } from "@/components/school/BranchSwitcher";

export function Header({ leading }: { leading?: React.ReactNode } = {}) {
  const router = useRouter();
  const params = useParams();
  const slug = params?.slug as string;

  const { user, logout } = useAuthStore();

  // Smart Logout handler
  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore API logout errors
    } finally {
      // 1. Wipe all local storage session tokens
      if (typeof window !== "undefined") {
        authStorage.removeItem("access_token");
        authStorage.removeItem("token");
        authStorage.removeItem("userToken");
        authStorage.removeItem("refresh_token");
        authStorage.removeItem("user");
        authStorage.removeItem("weaischool-admin-auth");
      }

      // 2. Wipe AuthStore memory
      logout();

      toast.success("Logged out successfully");

      // 3. Dynamic Redirect
      if (slug) {
        router.replace(`/school/${slug}/login`);
      } else {
        router.replace("/login");
      }
    }
  };

  const name = user?.first_name || user?.full_name || "Admin";

  const welcome = (
    <p className="flex-1 basis-0 text-sm text-slate-500 truncate">
      Welcome back, <span className="text-slate-900 font-medium">{name}</span>
    </p>
  );

  return (
    <header className="min-h-16 bg-white border-b border-slate-200 flex flex-wrap items-center gap-x-3 gap-y-2 px-4 sm:px-6 lg:px-8 max-sm:has-[[data-branch]]:py-3">
      {leading}
      {slug ? <BranchSwitcher fallback={welcome} /> : welcome}

      <div className="flex items-center gap-2 ml-auto">
      <DeviceMenu />
      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-2 text-slate-700 hover:bg-slate-100 h-9 pl-1.5 pr-2.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          <Avatar className="w-7 h-7">
            <AvatarFallback className="bg-indigo-100 text-indigo-700 text-xs font-semibold">
              {user?.first_name ? getInitials(user.first_name) : "A"}
            </AvatarFallback>
          </Avatar>
          <span className="text-sm font-medium hidden sm:block">{name}</span>
          <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-slate-500 font-normal">My account</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <div className="px-2 py-1.5 text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span className="truncate">{user?.email}</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500 pl-5">Role: {({ SUPER_ADMIN: "Super admin", SCHOOL_ADMIN: "School admin", NON_TEACHING_STAFF: "Management" } as Record<string, string>)[user?.role ?? ""] ?? user?.role ?? "Admin"}</p>
          </div>
          <DropdownMenuSeparator />
          {/* The Super Admin changes it with the emailed code on the sign-in page */}
          {slug && user?.role !== "SUPER_ADMIN" && (
            <DropdownMenuItem className="cursor-pointer" onClick={() => router.push(`/school/${slug}/change-password`)}>
              <KeyRound className="w-4 h-4 mr-2" />
              Change password
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            className="text-red-600 focus:bg-red-50 focus:text-red-700 cursor-pointer"
            onClick={handleLogout}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Always visible, so nobody has to find it inside the account menu */}
      <button
        onClick={handleLogout}
        className="flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
      >
        <LogOut className="w-4 h-4" aria-hidden="true" />
        <span className="hidden sm:inline">Log out</span>
        <span className="sr-only sm:hidden">Log out</span>
      </button>
      </div>
    </header>
  );
}
