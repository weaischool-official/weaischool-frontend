// ============================================================
// WEAISCHOOL TEC — Super Admin Dashboard Layout (FULL RESTORED)
// Includes Sidebar + Header + Hydration-Safe 30-Day Session Guard
// ============================================================

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { usePhoneMenu } from "@/components/layout/usePhoneMenu";
import { Loader2, Menu } from "lucide-react";
import { authStorage } from "@/lib/authStorage";
import { PageGate } from "@/components/superadmin/PageGate";
import { OwnerCodeDialog } from "@/components/superadmin/OwnerCodeDialog";
import { ReasonDialog } from "@/components/shared/ReasonDialog";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { isAuthenticated, user, _hasHydrated, checkAuth, logout } = useAuthStore();
  const [isChecking, setIsChecking] = useState(true);
  const [menuOpen, setMenuOpen] = usePhoneMenu();

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Direct physical inspection of localStorage to prevent hydration race conditions
    const token =
      authStorage.getItem("access_token") ||
      authStorage.getItem("token") ||
      authStorage.getItem("userToken");

    const hasToken = Boolean(
      token && token !== "undefined" && token !== "null" && token.length > 10
    );

    if (!hasToken) {
      console.warn("[SuperAdmin Layout] No token found in storage -> redirecting to login");
      router.replace("/login");
    } else if (!_hasHydrated) {
      return; // wait for the saved user, then check the role
    } else if (user?.role !== "SUPER_ADMIN") {
      // a school login (admin / management) must never open the Super Admin panel
      logout();
      router.replace("/login");
    } else {
      checkAuth();
      setIsChecking(false);
    }
  }, [router, checkAuth, _hasHydrated, user?.role, logout]);

  // Loading spinner while rehydrating session from disk
  if (isChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-foreground">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
          <p className="text-sm text-slate-500">Verifying session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-canvas overflow-hidden">
      {/* Super Admin Sidebar Navigation */}
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden" inert={menuOpen}>
        {/* Top Header Bar */}
        <Header
          leading={
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-500 hover:text-slate-900"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          }
        />

        {/* Dynamic Page Content */}
        <main className="pages flex-1 overflow-y-auto bg-canvas p-4 sm:p-6 lg:p-8">
          <PageGate>{children}</PageGate>
        </main>
        <OwnerCodeDialog />
        <ReasonDialog />
      </div>
    </div>
  );
}