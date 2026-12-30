"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { tenantApi } from "@/lib/api";
import { toast } from "sonner";
import {
  ArrowLeft,
  Save,
  Loader2,
  School,
  MapPin,
  Phone,
  Mail,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { LoadError } from "@/components/shared/LoadError";
import { schoolLoginUrl } from "@/lib/utils";

const BOARD_TYPES = ["CBSE", "ICSE", "STATE", "IB", "IGCSE"];
const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
  "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Delhi", "Jammu & Kashmir", "Ladakh", "Chandigarh", "Puducherry",
  "Andaman & Nicobar Islands", "Dadra & Nagar Haveli and Daman & Diu", "Lakshadweep",
];

export default function EditSchoolPage() {
  const router = useRouter();
  const params = useParams();
  const queryClient = useQueryClient();
  const schoolId = params.id as string;

  const [form, setForm] = useState({
    school_name: "",
    school_code: "",
    slug: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    board_type: "CBSE",
    status: "ACTIVE",
  });

  // Fetch school data
  const { data: school, isLoading, refetch } = useQuery({
    queryKey: ["school", schoolId],
    queryFn: () => tenantApi.get(schoolId).then((r) => r.data),
  });

  // Fill form when data loads
  useEffect(() => {
    if (school) {
      setForm({
        school_name: school.school_name || "",
        school_code: school.school_code || "",
        slug: school.slug || "",
        email: school.email || "",
        phone: school.phone || "",
        address: school.address || "",
        city: school.city || "",
        state: school.state || "",
        pincode: school.pincode || "",
        board_type: (school.board_type || "CBSE").toUpperCase(),
        status: (school.status || "ACTIVE").toUpperCase(),
      });
    }
  }, [school]);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: async (data: typeof form) => {
      // Only what was changed here: another person's edit of another field stays, and plan/limits are never touched
      const fields = ["school_name", "email", "phone", "address", "city", "state", "pincode", "board_type"] as const;
      const old = (k: (typeof fields)[number]) => (k === "board_type" ? (school?.board_type || "CBSE").toUpperCase() : school?.[k] || "");
      const changed = Object.fromEntries(fields.filter((k) => data[k] !== old(k)).map((k) => [k, data[k]]));
      if (Object.keys(changed).length) await tenantApi.update(schoolId, changed);
    },
    onSuccess: () => {
      queryClient.invalidateQueries(); // every page that counts or lists schools
      toast.success("School updated successfully! ✅");
      router.push(`/schools/${schoolId}`);
    },
    onError: (err: unknown) => {
      const data = (
        err as { response?: { data?: { detail?: unknown; error?: { message?: string } } } }
      )?.response?.data;
      toast.error(
        typeof data?.detail === "string"
          ? data.detail
          : data?.error?.message || "Update failed!"
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate(form);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
        <span className="ml-3 text-slate-500">Loading school data...</span>
      </div>
    );
  }

  if (!school) return <LoadError onRetry={refetch} />; // an empty form here would save blanks over the school

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4 min-w-0">
        <Link
          href={`/schools/${schoolId}`}
          className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Edit School</h1>
          <p className="text-slate-500 text-sm mt-1">
            Update the details of {school?.school_name}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-indigo-500/10 rounded-lg">
              <School className="w-5 h-5 text-indigo-700" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              Basic Information
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* School Name */}
            <div className="md:col-span-2 space-y-2">
              <label htmlFor="school_name" className="text-sm font-medium text-slate-700">
                School Name <span className="text-red-700">*</span>
              </label>
              <input
                id="school_name"
                name="school_name"
                value={form.school_name}
                onChange={handleChange}
                required
                placeholder="St. Mary's Public School"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* School Code */}
            <div className="space-y-2">
              <label htmlFor="school_code" className="text-sm font-medium text-slate-700">
                School Code <span className="text-red-700">*</span>
              </label>
              <input
                id="school_code"
                name="school_code"
                value={form.school_code}
                disabled
                title="Cannot be changed: logins and links use it"
                placeholder="STM001"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* Slug */}
            <div className="space-y-2">
              <label htmlFor="slug" className="text-sm font-medium text-slate-700">
                URL Slug <span className="text-red-700">*</span>
              </label>
              <input
                id="slug"
                name="slug"
                value={form.slug}
                disabled
                title="Cannot be changed: logins and links use it"
                placeholder="stmarys"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
              <p className="text-xs text-slate-500" suppressHydrationWarning>
                School login link: {schoolLoginUrl(form.slug || "yourschool")}
              </p>
            </div>

            {/* Board Type */}
            <div className="space-y-2">
              <label htmlFor="board_type" className="text-sm font-medium text-slate-700">
                Board Type <span className="text-red-700">*</span>
              </label>
              <select
                id="board_type"
                name="board_type"
                value={form.board_type}
                onChange={handleChange}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              >
                {BOARD_TYPES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Contact Info */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-green-500/10 rounded-lg">
              <Phone className="w-5 h-5 text-green-700" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              Contact Information
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Email */}
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium text-slate-700">
                <Mail className="w-4 h-4 inline mr-1" />
                Email <span className="text-red-700">*</span>
              </label>
              <input
                id="email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                required
                placeholder="info@school.com"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* Phone */}
            <div className="space-y-2">
              <label htmlFor="phone" className="text-sm font-medium text-slate-700">
                <Phone className="w-4 h-4 inline mr-1" />
                Phone <span className="text-red-700">*</span>
              </label>
              <input
                id="phone"
                name="phone"
                value={form.phone}
                onChange={handleChange}
                required
                placeholder="9100000000"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* Address */}
            <div className="md:col-span-2 space-y-2">
              <label htmlFor="address" className="text-sm font-medium text-slate-700">
                <MapPin className="w-4 h-4 inline mr-1" />
                Address
              </label>
              <textarea
                id="address"
                name="address"
                value={form.address}
                onChange={handleChange}
                rows={2}
                placeholder="123, MG Road, Near City Mall"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all resize-none"
              />
            </div>

            {/* City */}
            <div className="space-y-2">
              <label htmlFor="city" className="text-sm font-medium text-slate-700">City</label>
              <input
                id="city"
                name="city"
                value={form.city}
                onChange={handleChange}
                placeholder="Bangalore"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* State */}
            <div className="space-y-2">
              <label htmlFor="state" className="text-sm font-medium text-slate-700">State</label>
              <select
                id="state"
                name="state"
                value={form.state}
                onChange={handleChange}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              >
                <option value="">Select State</option>
                {STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Pincode */}
            <div className="space-y-2">
              <label htmlFor="pincode" className="text-sm font-medium text-slate-700">
                Pincode
              </label>
              <input
                id="pincode"
                name="pincode"
                value={form.pincode}
                onChange={handleChange}
                placeholder="560001"
                maxLength={6}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Plan & Limits */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-indigo-500/10 rounded-lg">
              <Settings className="w-5 h-5 text-indigo-600" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              Plan & Settings
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Plan: set in Finance (no trial) */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">Plan and price</p>
              <p className="text-sm text-slate-600">
                Set in <Link href="/finance" className="text-indigo-700 underline">Finance → Schools</Link>.
              </p>
            </div>

            {/* Status */}
            <div className="space-y-2">
              <label htmlFor="status" className="text-sm font-medium text-slate-700">
                Status
              </label>
              <input
                id="status"
                name="status"
                value={form.status}
                disabled
                className="w-full px-4 py-3 bg-slate-100 border border-slate-300 rounded-xl text-slate-500"
              />
              <p className="text-xs text-slate-500">
                Use Suspend / Activate on the school page.
              </p>
            </div>

          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="flex items-center gap-2 px-8 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all shadow-sm"
          >
            {updateMutation.isPending ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-5 h-5" />
                Save Changes
              </>
            )}
          </button>

          <Link
            href={`/schools/${schoolId}`}
            className="px-8 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-foreground font-semibold rounded-xl transition-all"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}