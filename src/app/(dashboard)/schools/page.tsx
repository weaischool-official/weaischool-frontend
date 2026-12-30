// ============================================================
// WEAISCHOOL TEC — Schools List Page (PRODUCTION READY v2)
// Full CRUD with beautiful UI, search, pagination, actions
// ============================================================

"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import {
  Building2,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Pause,
  Play,
  MoreVertical,
  Filter,
  Download,
  RefreshCw,
  Users,
  GraduationCap,
  MapPin,
  Loader2,
} from "lucide-react";
import { platformApi, tenantApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { EmptyState } from "@/components/shared/EmptyState";
import { formatDate, getStatusColor, schoolLoginUrl } from "@/lib/utils";
import { Tenant } from "@/types";

// ═══════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════

interface TenantsListResponse {
  items: Tenant[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
  has_next?: boolean;
  has_prev?: boolean;
}

type StatusFilter = "ALL" | "ACTIVE" | "SUSPENDED";

// ═══════════════════════════════════════════════════════════
// SCHOOLS PAGE
// ═══════════════════════════════════════════════════════════

export default function SchoolsPage() {
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const PER_PAGE = 10;

  // ─── Fetch schools ───
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["schools", page, search, statusFilter],
    queryFn: () =>
      tenantApi
        .list(page, PER_PAGE, search || undefined, statusFilter === "ALL" ? undefined : statusFilter.toLowerCase())
        .then((r) => r.data as TenantsListResponse),
  });

  // Real plan and counts per school (Finance billing: plan, active students)
  const { data: billing } = useQuery({
    queryKey: ["platform-billing", "list"],
    queryFn: () => platformApi.billing().then((r) => r.data.schools as { tenant_id: string; plan_name: string | null; students: number }[]),
  });
  const bill = Object.fromEntries((billing ?? []).map((b) => [b.tenant_id, b]));

  // Status filter runs on the server, so paging and totals stay right
  const filteredItems = data?.items || [];

  // ─── Suspend mutation ───
  const suspendMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => tenantApi.suspend(id, reason),
    onSuccess: () => {
      toast.success("School suspended successfully");
      queryClient.invalidateQueries(); // every page that counts or lists schools
    },
    onError: (err: unknown) => {
      const axErr = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(
        axErr?.response?.data?.error?.message || "Failed to suspend school"
      );
    },
  });

  // ─── Activate mutation ───
  const activateMutation = useMutation({
    mutationFn: (id: string) => tenantApi.activate(id),
    onSuccess: () => {
      toast.success("School activated successfully");
      queryClient.invalidateQueries(); // every page that counts or lists schools
    },
    onError: (err: unknown) => {
      const axErr = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(
        axErr?.response?.data?.error?.message || "Failed to activate school"
      );
    },
  });

  // ─── Search handler ───
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  };

  const handleClearSearch = () => {
    setSearch("");
    setSearchInput("");
    setPage(1);
  };

  // ─── Status change handler ───
  const handleStatusChange = (
    school: Tenant,
    action: "suspend" | "activate"
  ) => {
    if (action === "suspend") {
      const reason = window.prompt(`Why suspend "${school.school_name}"? Its users will be logged out and cannot log in. (at least 10 letters)`);
      if (reason === null) return;
      if (reason.trim().length < 10) {
        toast.error("Write a reason of at least 10 letters.");
        return;
      }
      suspendMutation.mutate({ id: school.id, reason: reason.trim() });
    } else {
      if (confirm(`Activate "${school.school_name}"?`)) {
        activateMutation.mutate(school.id);
      }
    }
  };

  // ═══════════════════════════════════════════════════════════
  // UI
  // ═══════════════════════════════════════════════════════════

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
            Schools
            {isFetching && (
              <RefreshCw className="w-4 h-4 text-indigo-700 animate-spin" />
            )}
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {data?.total ?? 0} total school{(data?.total ?? 0) !== 1 ? "s" : ""}{" "}
            registered
            {statusFilter !== "ALL" &&
              ` • ${data?.total ?? 0} ${statusFilter.toLowerCase()}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => refetch()}
            disabled={isFetching}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300"
          >
            <RefreshCw
              className={`w-4 h-4 mr-2 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Link href="/schools/new">
            <Button className="bg-indigo-600 hover:bg-indigo-700 shadow-sm">
              <Plus className="w-4 h-4 mr-2" />
              Add School
            </Button>
          </Link>
        </div>
      </div>

      {/* ─── Search & Filters ─── */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Search */}
        <form onSubmit={handleSearch} className="flex gap-2 w-full sm:w-auto sm:flex-1 sm:max-w-md">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <Input
              placeholder="Search by school name or slug..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9 bg-white border-slate-300 text-foreground placeholder:text-slate-500"
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            className="bg-slate-200 hover:bg-slate-300 text-foreground border-slate-300"
          >
            Search
          </Button>
          {search && (
            <Button
              type="button"
              variant="ghost"
              onClick={handleClearSearch}
              className="text-slate-500 hover:text-foreground"
            >
              Clear
            </Button>
          )}
        </form>

        {/* Status Filter */}
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 h-9 px-3 rounded-lg border border-slate-300 text-sm transition-colors">
            <Filter className="w-4 h-4" />
            Status: {statusFilter}
          </DropdownMenuTrigger>
          <DropdownMenuContent className="bg-slate-100 border-slate-300">
            {(["ALL", "ACTIVE", "SUSPENDED"] as StatusFilter[]).map((s) => (
              <DropdownMenuItem
                key={s}
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
                className="text-slate-700 focus:bg-slate-200 focus:text-foreground cursor-pointer"
              >
                {s === statusFilter && "✓ "}
                {s}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* ─── Schools Table ─── */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="p-12">
            <LoadingSpinner fullPage message="Loading schools..." />
          </div>
        ) : isError ? (
          <div className="p-8 text-center">
            <p className="text-red-700 font-medium">Error loading schools</p>
            <p className="text-slate-500 text-sm mt-1">
              Could not reach the server. Try again.
            </p>
            <Button
              onClick={() => refetch()}
              className="mt-4 bg-indigo-600 hover:bg-indigo-700"
            >
              Retry
            </Button>
          </div>
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={search || statusFilter !== "ALL" ? "No results found" : "No schools yet"}
            description={
              search
                ? `No school found for "${search}"`
                : statusFilter !== "ALL"
                  ? `No ${statusFilter.toLowerCase()} schools`
                  : "Get started by adding your first school"
            }
            action={
              !search && statusFilter === "ALL" ? (
                <Link href="/schools/new">
                  <Button className="bg-indigo-600 hover:bg-indigo-700">
                    <Plus className="w-4 h-4 mr-2" />
                    Add First School
                  </Button>
                </Link>
              ) : null
            }
          />
        ) : (
          <>
            {/* Table Header */}
            <div className="hidden lg:grid grid-cols-12 gap-4 px-6 py-3 bg-slate-100 border-b border-slate-200 text-slate-500 text-xs uppercase tracking-wider font-medium">
              <div className="col-span-3">School</div>
              <div className="col-span-2">Location</div>
              <div className="col-span-1">Board</div>
              <div className="col-span-2">Plan</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-1 text-right">Students</div>
              <div className="col-span-1 text-right">Actions</div>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-slate-200">
              {filteredItems.map((school: Tenant) => {
                const status = String(school.status).toUpperCase();
                const isActive = status === "ACTIVE" || status === "TRIAL"; // both can be suspended
                const isSuspended = status === "SUSPENDED";

                return (
                  <div
                    key={school.id}
                    className="flex flex-wrap lg:grid lg:grid-cols-12 gap-x-4 gap-y-2 lg:gap-4 px-6 py-4 hover:bg-slate-100 transition-colors items-center"
                  >
                    {/* School Info */}
                    <div className="w-full min-w-0 lg:col-span-3">
                      <Link
                        href={`/schools/${school.id}`}
                        className="flex items-center gap-3 group"
                      >
                        <div className="w-10 h-10 rounded-lg bg-indigo-600/20 flex items-center justify-center flex-shrink-0">
                          <Building2 className="w-5 h-5 text-indigo-700" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-foreground font-medium text-sm group-hover:text-indigo-700 transition-colors truncate">
                            {school.school_name}
                          </p>
                          <p className="text-slate-500 text-xs mt-0.5 truncate">
                            {school.parent_name ? `Branch of ${school.parent_name}` : school.slug} • {formatDate(school.created_at)}
                          </p>
                        </div>
                      </Link>
                    </div>

                    {/* Location */}
                    <div className="lg:col-span-2 flex items-center gap-1 text-slate-700 text-sm">
                      <MapPin className="w-3.5 h-3.5 text-slate-500" />
                      <span className="truncate">
                        {school.city || "—"}
                      </span>
                    </div>

                    {/* Board */}
                    <div className="lg:col-span-1">
                      <span className="text-slate-700 text-sm">
                        {school.board_type}
                      </span>
                    </div>

                    {/* Plan */}
                    <div className="lg:col-span-2 min-w-0">
                      <Badge title={bill[school.id]?.plan_name ?? undefined} className={`max-w-full justify-start ${bill[school.id]?.plan_name ? "bg-indigo-100 text-indigo-800" : "bg-amber-100 text-amber-800"}`}>
                        <span className="truncate">{billing ? bill[school.id]?.plan_name || "No plan" : "…"}</span>
                      </Badge>
                    </div>

                    {/* Status */}
                    <div className="lg:col-span-2">
                      <Badge className={getStatusColor(status as never)}>
                        {status}
                      </Badge>
                    </div>

                    {/* Students */}
                    <div className="lg:col-span-1 text-right">
                      <span className="text-slate-700 text-sm">
                        {billing ? bill[school.id]?.students ?? 0 : "…"}<span className="lg:hidden"> students</span>
                      </span>
                    </div>

                    {/* Actions */}
                    <div className="ml-auto lg:ml-0 lg:col-span-1 flex justify-end">
                      <DropdownMenu>
                        <DropdownMenuTrigger aria-label={`Actions for ${school.school_name}`} className="w-8 h-8 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-foreground transition-colors">
                          <MoreVertical className="w-4 h-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          className="bg-slate-100 border-slate-300 w-48"
                        >
                          <Link href={`/schools/${school.id}`}>
                            <DropdownMenuItem className="text-slate-700 focus:bg-slate-200 focus:text-foreground cursor-pointer">
                              <Eye className="w-4 h-4 mr-2" />
                              View Details
                            </DropdownMenuItem>
                          </Link>

                          <a
                            href={schoolLoginUrl(school.slug)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <DropdownMenuItem className="text-slate-700 focus:bg-slate-200 focus:text-foreground cursor-pointer">
                              <ExternalLink className="w-4 h-4 mr-2" />
                              Visit School
                            </DropdownMenuItem>
                          </a>

                          <DropdownMenuSeparator className="bg-slate-200" />

                          {isActive && (
                            <DropdownMenuItem
                              onClick={() => handleStatusChange(school, "suspend")}
                              className="text-yellow-700 focus:bg-yellow-50 focus:text-yellow-700 cursor-pointer"
                              disabled={suspendMutation.isPending}
                            >
                              {suspendMutation.isPending ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              ) : (
                                <Pause className="w-4 h-4 mr-2" />
                              )}
                              Suspend
                            </DropdownMenuItem>
                          )}

                          {isSuspended && (
                            <DropdownMenuItem
                              onClick={() => handleStatusChange(school, "activate")}
                              className="text-green-700 focus:bg-green-50 focus:text-green-700 cursor-pointer"
                              disabled={activateMutation.isPending}
                            >
                              {activateMutation.isPending ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              ) : (
                                <Play className="w-4 h-4 mr-2" />
                              )}
                              Activate
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            {data && data.total_pages > 1 && (
              <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 flex-wrap gap-3">
                <p className="text-slate-500 text-sm">
                  Showing {(page - 1) * PER_PAGE + 1}–
                  {Math.min(page * PER_PAGE, data.total)} of {data.total} schools
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPage(page - 1)}
                    disabled={page === 1}
                    className="text-slate-500 hover:text-foreground disabled:opacity-30"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    Prev
                  </Button>
                  <div className="flex items-center gap-1 px-3 bg-slate-100 rounded-lg">
                    <span className="text-slate-500 text-sm">Page</span>
                    <span className="text-foreground text-sm font-medium">
                      {page}
                    </span>
                    <span className="text-slate-500 text-sm">of</span>
                    <span className="text-foreground text-sm font-medium">
                      {data.total_pages}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPage(page + 1)}
                    disabled={page === data.total_pages}
                    className="text-slate-500 hover:text-foreground disabled:opacity-30"
                  >
                    Next
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ─── Info Footer ─── */}
      <div className="text-center text-slate-500 text-xs">
        Click any school to view full details, edit, or manage
      </div>
    </div>
  );
}