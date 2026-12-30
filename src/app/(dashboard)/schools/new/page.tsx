"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fieldError, platformApi, tenantApi } from "@/lib/api";
import { formatIndianNumber, schoolLoginUrl } from "@/lib/utils";
import { toast } from "sonner";
import {
  ArrowLeft,
  Save,
  Loader2,
  School,
  MapPin,
  Phone,
  Mail,
  User,
  Lock,
  Check,
  Crown,
} from "lucide-react";
import Link from "next/link";

const BOARD_TYPES = ["CBSE", "ICSE", "STATE", "IB", "IGCSE"];
interface Plan { id: string; name: string; tier: string; rate_per_student: number; description: string; is_active: boolean; modules: string[] }
const rs = (n: number) => `₹${formatIndianNumber(n)}`;
const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
  "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Delhi", "Jammu & Kashmir", "Ladakh", "Chandigarh", "Puducherry",
  "Andaman & Nicobar Islands", "Dadra & Nagar Haveli and Daman & Diu", "Lakshadweep",
];

export default function NewSchoolPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    // School Info
    school_name: "",
    school_code: "",
    slug: "",
    board_type: "CBSE",
    plan_id: "",
    billing_cycle: "yearly",
    rate_per_student: "",
    city: "",
    state: "",
    phone: "",
    email: "",
    // Admin Info
    admin_first_name: "",
    admin_last_name: "",
    admin_email: "",
    admin_password: "",
    admin_phone: "",
  });

  const { data: plans } = useQuery({
    queryKey: ["platform-plans"],
    queryFn: () => platformApi.plans().then((r) => r.data.plans as Plan[]),
    select: (all) => all.filter((p) => p.is_active), // the saved list is shared with Finance, which shows every plan
  });
  const pickPlan = (p: Plan) =>
    setForm((prev) => ({ ...prev, plan_id: p.id, rate_per_student: p.rate_per_student ? String(p.rate_per_student) : prev.rate_per_student }));

  // Auto-generate slug from school name, until the slug is typed by hand
  const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 30);
  const handleSchoolNameChange = (name: string) =>
    setForm((prev) => ({ ...prev, school_name: name, slug: prev.slug === slugOf(prev.school_name) ? slugOf(name) : prev.slug }));

  // Auto-generate school code
  const generateSchoolCode = () => {
    const name = form.school_name.trim();
    if (!name) {
      toast.error("Enter the school name first.");
      return;
    }
    const code =
      (name
        .split(" ")
        .map((w) => w[0])
        .join("")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "") // a Hindi name has no such letters: SCH
        .slice(0, 4) || "SCH") +
      Math.floor(1000 + Math.random() * 9000);
    setForm((prev) => ({ ...prev, school_code: code }));
  };

  // Step 2: the code emailed to the school admin. A changed admin email needs a new code
  const [sent, setSent] = useState<{ id: string; email: string } | null>(null);
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);
  const adminEmail = form.admin_email.trim().toLowerCase();
  const codeStep = sent !== null && sent.email === adminEmail;

  const createMutation = useMutation({
    mutationFn: async (data: typeof form) => {
      const body = {
        // An empty admin phone is left out (the API reads "" as a wrong number on older servers)
        ...data, admin_phone: data.admin_phone.trim() || undefined, rate_per_student: data.rate_per_student === "" ? undefined : Number(data.rate_per_student),
      };
      if (codeStep) {
        await tenantApi.create({ ...body, challenge_id: sent.id, code });
        return true;
      }
      const r = await tenantApi.emailCode(body);
      setSent({ id: r.data.challenge_id, email: adminEmail });
      setCode("");
      setResendIn(r.data.resend_in ?? 60);
      return false;
    },
    onSuccess: (created) => {
      if (!created) {
        toast.success("Code sent to the school admin's email. Ask them for it.");
        return;
      }
      queryClient.invalidateQueries(); // every page that counts or lists schools
      toast.success("School created successfully! 🎉");
      router.push("/schools");
    },
    onError: (err: unknown) => {
      // The API answers {error: {message, details: {errors: [{field, message}]}}} (older routes: {detail})
      const data = (err as { response?: { data?: {
        detail?: string | Array<{ msg: string }>;
        error?: { message?: string; details?: { errors?: { field: string; message: string }[] } };
      } } })?.response?.data;
      const fieldErrors = data?.error?.details?.errors?.map(fieldError);
      const detail = data?.detail;
      toast.error(
        fieldErrors?.length ? fieldErrors.join(" · ")
          : Array.isArray(detail) ? detail.map((d) => d.msg).join(", ")
          : detail || data?.error?.message?.replace(/^\d{3}: /, "") || "Could not create the school.",
      );
    },
  });

  const resend = async () => {
    try {
      const r = await tenantApi.resendEmailCode(sent!.id);
      setResendIn(r.data.resend_in ?? 60);
      toast.success("A new code has been sent");
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || "Could not send the code");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Basic validation
    if (!form.plan_id) {
      toast.error("Choose a plan for the school.");
      return;
    }
    if (form.admin_password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (!/^\d{10}$/.test(form.phone)) {
      toast.error("Phone number must be 10 digits.");
      return;
    }

    if (codeStep && !/^\d{6}$/.test(code)) {
      toast.error("Enter the 6-digit code the school admin got by email.");
      return;
    }

    createMutation.mutate(form);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <Link
          href="/schools"
          className="inline-flex items-center gap-2 text-slate-500 hover:text-foreground transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Schools
        </Link>
        <div className="flex items-center gap-4">
          <div className="p-3 bg-indigo-500/10 rounded-xl">
            <School className="w-6 h-6 text-indigo-700" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Add New School</h1>
            <p className="text-slate-500 text-sm mt-1">
              Add a new school to the platform
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* School Info */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-indigo-500/10 rounded-lg">
              <School className="w-5 h-5 text-indigo-700" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              School Information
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
                onChange={(e) => handleSchoolNameChange(e.target.value)}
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
              <div className="flex gap-2">
                <input
                  id="school_code"
                  name="school_code"
                  value={form.school_code}
                  onChange={handleChange}
                  required
                  placeholder="STM001"
                  className="flex-1 min-w-0 px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                />
                <button
                  type="button"
                  onClick={generateSchoolCode}
                  className="px-4 py-3 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-700 rounded-xl text-sm font-medium transition-all"
                >
                  Auto
                </button>
              </div>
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
                onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "") }))}
                required
                minLength={2}
                maxLength={30}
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

            {/* City */}
            <div className="space-y-2">
              <label htmlFor="city" className="text-sm font-medium text-slate-700">
                <MapPin className="w-4 h-4 inline mr-1" />
                City <span className="text-red-700">*</span>
              </label>
              <input
                id="city"
                name="city"
                value={form.city}
                onChange={handleChange}
                required
                placeholder="Bangalore"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* State */}
            <div className="space-y-2">
              <label htmlFor="state" className="text-sm font-medium text-slate-700">
                State <span className="text-red-700">*</span>
              </label>
              <select
                id="state"
                name="state"
                value={form.state}
                onChange={handleChange}
                required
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

            {/* Phone */}
            <div className="space-y-2">
              <label htmlFor="phone" className="text-sm font-medium text-slate-700">
                <Phone className="w-4 h-4 inline mr-1" />
                School Phone <span className="text-red-700">*</span>
              </label>
              <input
                id="phone"
                name="phone"
                value={form.phone}
                onChange={handleChange}
                required
                placeholder="9100000000"
                maxLength={10}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
              <p className="text-xs text-slate-500">10 digits only, no +91</p>
            </div>

            {/* Email */}
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium text-slate-700">
                <Mail className="w-4 h-4 inline mr-1" />
                School Email <span className="text-red-700">*</span>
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
          </div>
        </div>

        {/* Plan: no trial, the school starts on the chosen plan */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Plan <span className="text-red-700">*</span></h2>
            <p className="text-sm text-slate-500 mt-1">The school starts on this plan with its modules. You can switch any module later on the school&apos;s page.</p>
          </div>
          {plans && plans.length === 0 && (
            <p className="text-sm text-amber-700">No plans yet. Make them in <Link href="/finance" className="underline">Finance → Plans</Link> first.</p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" role="radiogroup" aria-label="Plan">
            {(plans ?? []).map((p) => {
              const picked = form.plan_id === p.id;
              return (
                <button key={p.id} type="button" role="radio" aria-checked={picked} onClick={() => pickPlan(p)}
                  className={`text-left rounded-xl border-2 p-5 transition-colors ${picked ? "border-indigo-600 bg-indigo-50/40" : "border-slate-200 hover:border-slate-300"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                      {p.tier === "advanced" && <Crown className="w-4 h-4 text-amber-500" aria-hidden="true" />}{p.name}
                    </span>
                    {picked && <Check className="w-5 h-5 text-indigo-600" aria-hidden="true" />}
                  </div>
                  <p className="mt-2 text-sm text-slate-700">
                    {p.rate_per_student ? `${rs(p.rate_per_student)} per student / month` : <span className="text-slate-500">You set the rate below</span>}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{p.modules.length} modules{p.description ? ` · ${p.description}` : ""}</p>
                </button>
              );
            })}
          </div>
          {form.plan_id && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="billing_cycle">School pays</label>
                <select id="billing_cycle" name="billing_cycle" value={form.billing_cycle} onChange={handleChange}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="yearly">Yearly</option><option value="monthly">Monthly</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="rate_per_student">Rate per student per month (₹)</label>
                <input id="rate_per_student" name="rate_per_student" type="number" min={0} step="0.01" value={form.rate_per_student} onChange={handleChange}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                <p className="text-xs text-slate-500">Monthly bill = active students × this rate. You can change it later in Finance → Schools.</p>
              </div>
            </div>
          )}
        </div>

        {/* Admin Info */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-indigo-500/10 rounded-lg">
              <User className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                School Admin (Principal)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                This person manages the school panel
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* First Name */}
            <div className="space-y-2">
              <label htmlFor="admin_first_name" className="text-sm font-medium text-slate-700">
                First Name <span className="text-red-700">*</span>
              </label>
              <input
                id="admin_first_name"
                name="admin_first_name"
                value={form.admin_first_name}
                onChange={handleChange}
                required
                placeholder="Rajesh"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* Last Name */}
            <div className="space-y-2">
              <label htmlFor="admin_last_name" className="text-sm font-medium text-slate-700">
                Last Name <span className="text-red-700">*</span>
              </label>
              <input
                id="admin_last_name"
                name="admin_last_name"
                value={form.admin_last_name}
                onChange={handleChange}
                required
                placeholder="Kumar"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* Admin Email */}
            <div className="space-y-2">
              <label htmlFor="admin_email" className="text-sm font-medium text-slate-700">
                <Mail className="w-4 h-4 inline mr-1" />
                Admin Email <span className="text-red-700">*</span>
              </label>
              <input
                id="admin_email"
                name="admin_email"
                type="email"
                value={form.admin_email}
                onChange={handleChange}
                required
                placeholder="principal@school.com"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* Admin Phone */}
            <div className="space-y-2">
              <label htmlFor="admin_phone" className="text-sm font-medium text-slate-700">
                <Phone className="w-4 h-4 inline mr-1" />
                Admin Phone
              </label>
              <input
                id="admin_phone"
                name="admin_phone"
                value={form.admin_phone}
                onChange={handleChange}
                placeholder="9100000000"
                maxLength={10}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            {/* Password */}
            <div className="md:col-span-2 space-y-2">
              <label htmlFor="admin_password" className="text-sm font-medium text-slate-700">
                <Lock className="w-4 h-4 inline mr-1" />
                Admin Password <span className="text-red-700">*</span>
              </label>
              <input
                id="admin_password"
                name="admin_password"
                type="text"
                value={form.admin_password}
                onChange={handleChange}
                required
                minLength={8}
                placeholder="Strong@Password123"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-foreground placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all font-mono"
              />
              <p className="text-xs text-slate-500">
                At least 8 characters, with letters and numbers
              </p>
            </div>
          </div>
        </div>

        {codeStep && (
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-6">
            <p className="flex-1 min-w-[240px] text-sm text-slate-700">
              We emailed a 6-digit code to <b>{sent.email}</b>. Ask the school admin for it. It is valid for 10 minutes.
              The school&apos;s approval codes will also go to this email.
            </p>
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="Code" aria-label="Code from the school admin's email" autoFocus
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="w-36 px-4 py-3 bg-white border border-slate-300 rounded-xl text-center tracking-[0.3em] focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <button type="button" onClick={resend} disabled={resendIn > 0} className="text-sm text-indigo-600 hover:text-indigo-800 disabled:text-slate-500">
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </button>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="flex items-center gap-2 px-8 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all shadow-sm"
          >
            {createMutation.isPending ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                {codeStep ? "Creating School..." : "Sending code..."}
              </>
            ) : (
              <>
                <Save className="w-5 h-5" />
                {codeStep ? "Verify code and create school" : "Send code to admin's email"}
              </>
            )}
          </button>

          <Link
            href="/schools"
            className="px-8 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-foreground font-semibold rounded-xl transition-all"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}