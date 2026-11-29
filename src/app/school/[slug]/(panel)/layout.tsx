"use client";

import { useState, useEffect } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { tenantApi } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { Header } from "@/components/layout/Header";
import {
  LayoutDashboard,
  GraduationCap,
  Users,
  BookOpen,
  IndianRupee,
  CalendarCheck,
  FileText,
  Clock,
  Bell,
  Bus,
  Settings,
  Menu,
  X,
  School,
  LogOut,
  Landmark,
  Loader2,
  MessageSquareWarning,
  CalendarOff,
  CalendarDays,
} from "lucide-react";

const navItems = [
  { href: "dashboard", label: "Dashboard", icon: LayoutDashboard, section: "main", tone: "from-indigo-500 to-violet-500" },
  { href: "students", label: "Students", icon: GraduationCap, section: "main", tone: "from-sky-500 to-blue-600" },
  { href: "staff", label: "Staff", icon: Users, section: "main", tone: "from-violet-500 to-purple-600" },
  { href: "classes", label: "Classes", icon: BookOpen, section: "main", tone: "from-teal-400 to-emerald-600" },
  { href: "udise", label: "UDISE+", icon: Landmark, section: "compliance", badge: "NEW", tone: "from-fuchsia-500 to-purple-600" },
  { href: "fees", label: "Fees", icon: IndianRupee, section: "operations", tone: "from-emerald-400 to-green-600" },
  { href: "attendance", label: "Attendance", icon: CalendarCheck, section: "operations", tone: "from-amber-400 to-orange-500" },
  { href: "exams", label: "Exams & Results", icon: FileText, section: "operations", tone: "from-pink-500 to-rose-600" },
  { href: "timetable", label: "Timetable", icon: Clock, section: "operations", tone: "from-cyan-400 to-sky-600" },
  { href: "notices", label: "Notices", icon: Bell, section: "operations", tone: "from-orange-400 to-red-500" },
  { href: "complaints", label: "Complaints", icon: MessageSquareWarning, section: "operations", tone: "from-rose-400 to-pink-600" },
  { href: "leaves", label: "Staff Leaves", icon: CalendarOff, section: "operations", tone: "from-lime-400 to-green-600" },
  { href: "holidays", label: "Holidays", icon: CalendarDays, section: "operations", tone: "from-red-400 to-rose-600" },
  { href: "transport", label: "Transport", icon: Bus, section: "operations", tone: "from-yellow-400 to-amber-500" },
  { href: "settings", label: "Settings", icon: Settings, section: "settings", tone: "from-slate-400 to-slate-600" },
];

// tone class -> hex, for the page title icon tile (CSS vars --mod-from / --mod-to)
const HEX: Record<string, string> = {"from-indigo-500": "#6366f1", "to-violet-500": "#8b5cf6", "from-sky-500": "#0ea5e9", "to-blue-600": "#2563eb", "from-violet-500": "#8b5cf6", "to-purple-600": "#9333ea", "from-teal-400": "#2dd4bf", "to-emerald-600": "#059669", "from-fuchsia-500": "#d946ef", "from-emerald-400": "#34d399", "to-green-600": "#16a34a", "from-amber-400": "#fbbf24", "to-orange-500": "#f97316", "from-pink-500": "#ec4899", "to-rose-600": "#e11d48", "from-cyan-400": "#22d3ee", "to-sky-600": "#0284c7", "from-orange-400": "#fb923c", "to-red-500": "#ef4444", "from-rose-400": "#fb7185", "to-pink-600": "#db2777", "from-lime-400": "#a3e635", "from-red-400": "#f87171", "from-yellow-400": "#facc15", "to-amber-500": "#f59e0b", "from-slate-400": "#94a3b8", "to-slate-600": "#475569"};

const sectionLabels: Record<string, string> = {
  main: "MAIN",
  compliance: "GOVERNMENT",
  operations: "OPERATIONS",
  settings: "SYSTEM",
};

export default function SchoolPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const slug = (params?.slug as string) || "ppps";

  const { isAuthenticated, _hasHydrated, checkAuth, user } = useAuthStore();
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const [authReady, setAuthReady] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tenantLoaded, setTenantLoaded] = useState(false);
  const [tenantError, setTenantError] = useState("");

  const basePath = `/school/${slug}`;

  useEffect(() => {
    if (!_hasHydrated) return;

    const hasToken = checkAuth();

    if (!isAuthenticated && !hasToken) {
      console.warn(`[SchoolPanel] No session found for school "${slug}" -> redirecting`);
      router.replace(`/school/${slug}/login`);
      return;
    }

    setAuthReady(true);
  }, [_hasHydrated, isAuthenticated, checkAuth, router, slug]);

  useEffect(() => {
    if (!slug || !authReady) return;

    const cachedId = localStorage.getItem(`tenant_id_${slug}`);
    if (cachedId) {
      setTenantLoaded(true);
      return;
    }

    tenantApi
      .list(1, 100, slug)
      .then((res) => {
        const tenants = res.data?.items || res.data?.data || res.data || [];
        const list = Array.isArray(tenants) ? tenants : [];
        const found = list.find((t: { slug?: string }) => t.slug === slug) as { id?: string } | undefined;

        if (found?.id) {
          localStorage.setItem(`tenant_id_${slug}`, found.id);
          localStorage.setItem("tenant_id", found.id);
          localStorage.setItem("tenantId", found.id);
          setTenantLoaded(true);
        } else {
          setTenantError("School not found!");
          setTenantLoaded(true);
        }
      })
      .catch(() => {
        setTenantError("");
        setTenantLoaded(true);
      });
  }, [slug, authReady]);

  // Keep the active sidebar item visible when it is far down the list
  useEffect(() => {
    document.querySelector('aside [aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname, authReady]);

  const activeTone = navItems.find((i) => pathname?.startsWith(`${basePath}/${i.href}`))?.tone || "";
  const [toneFrom, toneTo] = activeTone.split(" ");
  const moduleStyle = {
    "--mod-from": HEX[toneFrom] || "#6366f1",
    "--mod-to": HEX[toneTo] || "#8b5cf6",
  } as React.CSSProperties;

  const groupedItems = navItems.reduce((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {} as Record<string, typeof navItems>);

  if (!_hasHydrated || !authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <p className="text-sm">Verifying session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed md:sticky top-0 left-0 h-screen z-50 w-64 bg-sidebar text-white transform transition-transform duration-200 flex flex-col ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="h-16 flex items-center gap-3 px-5 border-b border-white/10 flex-shrink-0">
          <div className="h-9 w-9 rounded-xl bg-brand grid place-items-center flex-shrink-0 ring-1 ring-white/20">
            <School className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white truncate capitalize">
              {slug.replace(/-/g, " ")}
            </p>
            <p className="text-xs text-indigo-200">School admin</p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="md:hidden p-1 text-indigo-200 hover:text-white"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-5 overflow-y-auto">
          {Object.entries(groupedItems).map(([section, items]) => (
            <div key={section}>
              <p className="text-[11px] font-semibold text-indigo-300/80 uppercase px-3 mb-1.5 tracking-wider">
                {sectionLabels[section]}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const fullPath = `${basePath}/${item.href}`;
                  const isActive =
                    pathname === fullPath || pathname?.startsWith(fullPath + "/");
                  const Icon = item.icon;
                  
                  return (
                    <Link
                      key={item.href}
                      href={fullPath}
                      onClick={() => setSidebarOpen(false)}
                      aria-current={isActive ? "page" : undefined}
                      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-white/15 text-white shadow-sm ring-1 ring-white/15"
                          : "text-indigo-100/80 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      <span className={`w-7 h-7 rounded-lg grid place-items-center flex-shrink-0 bg-gradient-to-br ${item.tone} shadow-sm`}>
                        <Icon className="w-4 h-4 text-white" aria-hidden="true" />
                      </span>
                      <span className="flex-1">{item.label}</span>
                      {item.badge && (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold rounded-md ${
                            "bg-fuchsia-400/25 text-fuchsia-100"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Super Admin visiting a school can go back; logout lives in the header menu */}
        {isSuperAdmin && (
          <div className="p-3 border-t border-white/10 flex-shrink-0">
            <Link
              href="/dashboard"
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-indigo-100/80 hover:text-white hover:bg-white/10 transition-colors font-medium"
            >
              <LogOut className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>Back to Super Admin</span>
            </Link>
          </div>
        )}
      </aside>

      <main className="flex-1 min-w-0 flex flex-col" style={moduleStyle}>
        <div className="sticky top-0 z-30">
          <Header
            leading={
              <button
                onClick={() => setSidebarOpen(true)}
                className="md:hidden p-2 -ml-2 text-slate-500 hover:text-slate-900"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            }
          />
        </div>

        <div className="flex-1 p-4 sm:p-6 lg:p-8">
          {tenantError ? (
            <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center max-w-xl mx-auto mt-10">
              <p className="text-red-700 font-semibold mb-2">{tenantError}</p>
              <Link
                href="/dashboard"
                className="inline-block mt-4 px-5 py-2 bg-brand hover:brightness-110 text-white rounded-lg text-sm font-medium"
              >
                Back to Dashboard
              </Link>
            </div>
          ) : tenantLoaded ? (
            children
          ) : (
            <div className="flex items-center justify-center py-20">
              <div className="flex flex-col items-center gap-3 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                <span className="animate-pulse text-sm">
                  Loading school data...
                </span>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}