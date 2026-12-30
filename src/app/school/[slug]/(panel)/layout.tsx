"use client";

import { Fragment, useState, useEffect, useSyncExternalStore } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { tenantApi } from "@/lib/api";
import { anyLoadFailed, forgetLoadFailures, onLoadFailures } from "@/lib/loadFailures";
import { branchesQuery } from "@/lib/branches";
import { PANEL_ROLES, useAuthStore } from "@/store/authStore";
import { PAGE_MODULES, pageOn, useModules } from "@/lib/modules";
import { Header } from "@/components/layout/Header";
import { usePhoneMenu } from "@/components/layout/usePhoneMenu";
import { OwnerCodeDialog } from "@/components/superadmin/OwnerCodeDialog";
import { ReasonDialog } from "@/components/shared/ReasonDialog";
import { BookOpenCheck,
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
  Landmark,
  Loader2,
  MessageSquareText, MessageSquareWarning,
  CalendarOff,
  ClipboardList,
  ClipboardCheck,
  CalendarHeart, CalendarDays,
  Wallet,
  Printer,
  Boxes,
  ShoppingBag,
  Banknote,
  BarChart3,
  ShieldCheck,
  Sparkles,
  Replace,
  DoorOpen,
  NotebookPen,
  LibraryBig,
  Building2,
} from "lucide-react";

const navItems = [
  { href: "dashboard", label: "Dashboard", icon: LayoutDashboard, section: "main" },
  { href: "students", label: "Students", icon: GraduationCap, section: "main" },
  { href: "admissions", label: "Admissions", icon: ClipboardList, section: "main" },
  { href: "staff", label: "Staff", icon: Users, section: "main" },
  { href: "classes", label: "Classes", icon: BookOpen, section: "main" },
  { href: "print", label: "Print & Certificates", icon: Printer, section: "main" },
  { href: "udise", label: "UDISE+", icon: Landmark, section: "compliance", badge: "NEW" },
  { href: "fees", label: "Fees", icon: IndianRupee, section: "finance" },
  { href: "expenses", label: "Expenses", icon: Wallet, section: "finance" },
  { href: "salaries", label: "Salary", icon: Banknote, section: "finance" },
  { href: "sales", label: "Item Sales", icon: ShoppingBag, section: "finance" },
  { href: "inventory", label: "Inventory", icon: Boxes, section: "finance" },
  { href: "finance-reports", label: "Finance Reports", icon: BarChart3, section: "finance" },
  { href: "attendance", label: "Attendance", icon: CalendarCheck, section: "operations" },
  { href: "exams", label: "Exams & Results", icon: FileText, section: "operations" },
  { href: "syllabus", label: "Syllabus", icon: BookOpenCheck, section: "operations", admin: true },
  { href: "homework", label: "Homework", icon: NotebookPen, section: "operations", admin: true },
  { href: "lesson-plans", label: "Lesson Plans", icon: ClipboardCheck, section: "operations", admin: true },
  { href: "ai", label: "AI Assistant", icon: Sparkles, section: "operations", admin: true },
  { href: "timetable", label: "Timetable", icon: Clock, section: "operations" },
  { href: "substitutes", label: "Substitutes", icon: Replace, section: "operations", admin: true },
  { href: "notices", label: "Notices", icon: Bell, section: "operations" },
  { href: "messages", label: "SMS & WhatsApp", icon: MessageSquareText, section: "operations", admin: true },
  { href: "complaints", label: "Complaints", icon: MessageSquareWarning, section: "operations" },
  { href: "leaves", label: "Leaves", icon: CalendarOff, section: "operations" },
  { href: "gate", label: "Gate Register", icon: DoorOpen, section: "operations" },
  { href: "holidays", label: "Holidays", icon: CalendarDays, section: "operations" },
  { href: "events", label: "Events", icon: CalendarHeart, section: "operations", admin: true },
  { href: "transport", label: "Transport", icon: Bus, section: "operations" },
  { href: "library", label: "Library", icon: LibraryBig, section: "operations" },
  { href: "branches", label: "Branches", icon: Building2, section: "management", admin: true },
  { href: "staff-access", label: "Management", icon: ShieldCheck, section: "management", admin: true },
  { href: "settings", label: "Settings", icon: Settings, section: "settings" , admin: true },
];

const sectionLabels: Record<string, string> = {
  main: "MAIN",
  compliance: "GOVERNMENT",
  finance: "FINANCE",
  operations: "OPERATIONS",
  management: "MANAGEMENT",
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

  const { isAuthenticated, _hasHydrated, checkAuth, user, logout } = useAuthStore();
  const [authReady, setAuthReady] = useState(false);

  const [sidebarOpen, setSidebarOpen] = usePhoneMenu();
  const [tenantLoaded, setTenantLoaded] = useState(false);
  const [tenantError, setTenantError] = useState("");

  const basePath = `/school/${slug}`;

  // A page whose data did not come says so on top, instead of only showing "nothing here"
  const loadFailed = useSyncExternalStore(onLoadFailures, anyLoadFailed, () => false);
  const [tries, setTries] = useState(0);
  useEffect(() => forgetLoadFailures, [pathname]);

  useEffect(() => {
    if (!_hasHydrated) return;

    const hasToken = checkAuth();

    if (!isAuthenticated && !hasToken) {
      console.warn(`[SchoolPanel] No session found for school "${slug}" -> redirecting`);
      router.replace(`/school/${slug}/login`);
      return;
    }
    if (user?.role && !PANEL_ROLES.includes(user.role)) {
      logout();
      router.replace(`/school/${slug}/login`);
      return;
    }

    setAuthReady(true);
  }, [_hasHydrated, isAuthenticated, checkAuth, router, slug, user?.role, logout]);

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

  // Office staff (management logins) never see Staff Access / Settings; the admin-only modules (Exams, Salary…)
  // show for them only when the school admin ticked them (the switches from /auth/modules say so)
  const isOfficeStaff = user?.role === "NON_TEACHING_STAFF";
  // Modules the Super Admin switched off for this school are not listed or opened
  const { data: modules, isError: modulesFailed } = useModules(undefined, authReady);
  const { data: branches } = useQuery({ ...branchesQuery, enabled: authReady });
  const currentPage = pathname?.slice(basePath.length + 1).split("/")[0] || "";
  // A page tied to a module waits for the switches, so a switched-off page never calls its API.
  // If the switches cannot load, open it anyway (the backend still refuses switched-off modules).
  const pageReady = !PAGE_MODULES[currentPage] || !!modules || modulesFailed;
  // Typing the address of an admin-only page (Management, Settings) must not open it for office staff either
  const adminOnlyPage = navItems.some((i) => i.href === currentPage && "admin" in i && i.admin);
  const groupedItems = navItems.reduce((acc, item) => {
    if (isOfficeStaff && "admin" in item && item.admin) return acc;
    if (!pageOn(modules, item.href)) return acc;
    if (item.href === "branches" && !(branches?.can_manage && (branches.limit > 0 || branches.items.length > 1))) return acc;
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {} as Record<string, typeof navItems>);

  if (!_hasHydrated || !authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          <p className="text-sm">Verifying session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 h-screen z-50 w-64 bg-sidebar text-white transform transition-[translate,visibility] duration-200 flex flex-col ${
          sidebarOpen ? "translate-x-0" : "invisible -translate-x-full lg:visible lg:translate-x-0"
        }`}
      >
        <div className="h-16 flex items-center gap-3 px-5 border-b border-white/10 flex-shrink-0">
          <div className="h-9 w-9 rounded-lg bg-indigo-600 grid place-items-center flex-shrink-0">
            <School className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white truncate capitalize">
              {branches?.current.is_branch ? branches.current.name : slug.replace(/-/g, " ")}
            </p>
            <p className="text-xs text-slate-400">{user?.role === "NON_TEACHING_STAFF" ? "Management" : "School admin"}</p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-5 overflow-y-auto">
          {Object.entries(groupedItems).map(([section, items]) => (
            <div key={section}>
              <p className="text-[11px] font-semibold text-slate-500 uppercase px-3 mb-1.5 tracking-wider">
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
                          ? "bg-indigo-600 text-white"
                          : "text-slate-300 hover:text-white hover:bg-white/5"
                      }`}
                    >
                      <Icon className={`w-[18px] h-[18px] flex-shrink-0 ${isActive ? "text-white" : "text-slate-400"}`} aria-hidden="true" />
                      <span className="flex-1">{item.label}</span>
                      {item.badge && (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold rounded-md ${
                            "bg-white/10 text-slate-200"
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

      </aside>

      <main className="flex-1 min-w-0 flex flex-col" inert={sidebarOpen}>
        <div className="sticky top-0 z-30">
          <Header
            leading={
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 -ml-2 text-slate-500 hover:text-slate-900"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            }
          />
        </div>

        <div className="pages flex-1 p-4 sm:p-6 lg:p-8">
          {loadFailed ? (
            <div role="alert" className="mx-auto mb-4 flex max-w-7xl flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p className="min-w-0 flex-1"><b className="font-semibold">Some of this page could not load.</b> What you see below may be missing or wrong. Your data is safe.</p>
              <button type="button" onClick={() => { forgetLoadFailures(); setTries(tries + 1); }}
                className="rounded-lg border border-red-300 bg-white px-4 py-2 font-medium text-red-800 hover:bg-red-100">Try again</button>
            </div>
          ) : null}
          {tenantError ? (
            <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center max-w-xl mx-auto mt-10">
              <p className="text-red-700 font-semibold mb-2">{tenantError}</p>
              <Link
                href={`/school/${slug}/login`}
                className="inline-block mt-4 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium"
              >
                Back to sign in
              </Link>
            </div>
          ) : tenantLoaded && pageReady ? (
            pageOn(modules, currentPage) && !(isOfficeStaff && adminOnlyPage) ? <Fragment key={tries}>{children}</Fragment> : (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-xl mx-auto mt-10">
                {isOfficeStaff ? (
                  <>
                    <p className="text-slate-900 font-semibold mb-2">You do not have access to this page</p>
                    <p className="text-sm text-slate-500">Please ask your school admin.</p>
                  </>
                ) : (
                  <>
                    <p className="text-slate-900 font-semibold mb-2">This module is not part of your school&apos;s plan</p>
                    <p className="text-sm text-slate-500">Please contact support to turn it on.</p>
                  </>
                )}
                <Link href={`${basePath}/dashboard`} className="inline-block mt-4 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium">
                  Back to Dashboard
                </Link>
              </div>
            )
          ) : (
            <div className="flex items-center justify-center py-20">
              <div className="flex flex-col items-center gap-3 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                <span className="animate-pulse text-sm">
                  Loading school data...
                </span>
              </div>
            </div>
          )}
        </div>
      </main>
      <OwnerCodeDialog />
      <ReasonDialog />
    </div>
  );
}