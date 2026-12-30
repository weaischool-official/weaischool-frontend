"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Loader2, UserPlus, CheckCircle2, X, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import Link from "next/link";
import api from "@/lib/api";
import { useAuthStore } from "@/store/authStore";

const SUGGESTED_SUBJECTS = [
  "Mathematics", "Science", "English", "Hindi", "Social Studies", 
  "Physics", "Chemistry", "Biology", "Computer Science", 
  "Physical Education", "Dance", "Music", "Art & Craft"
];

function generateEmployeeId(): string {
  return `EMP${Date.now().toString().slice(-4)}${Math.floor(Math.random() * 10)}`;
}

export default function AddTeacherSmartPage() {
  const router = useRouter();
  const params = useParams();
  const slug = params.slug as string;

  // Form State
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    phone: "",
    email: "",
    gender: "male",
    date_of_birth: "",
    joining_date: new Date().toLocaleDateString("en-CA"),
    aadhaar_number: "",
    qualification: "",
    experience: "",
    address: "",
    employee_id: "",
    kind: typeof window !== "undefined" && window.location.search === "?kind=principal" ? "principal" : "teaching", // teaching / administrative (office) / support / principal
    designation: "",
    monthly: "",
    password: "", // principal only: their login is made with the staff record
  });

  // Smart Subjects State
  const [subjects, setSubjects] = useState<string[]>([]);
  const [subjectInput, setSubjectInput] = useState("");

  // The admin adding themselves as principal: their login is connected, no second one is made
  const myEmail = useAuthStore((s) => (s.user?.role === "SCHOOL_ADMIN" ? s.user.email : "")) || "";
  const mine = !!myEmail && form.email.trim().toLowerCase() === myEmail.toLowerCase();

  // Client side ID generation
  useEffect(() => {
    setForm((prev) => ({ ...prev, employee_id: generateEmployeeId() }));
  }, []);

  const updateField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  // --- Subject Logic ---
  const handleAddSubject = (subjectToAdd: string) => {
    const cleanSub = subjectToAdd.trim();
    if (cleanSub && !subjects.includes(cleanSub)) {
      setSubjects([...subjects, cleanSub]);
    }
    setSubjectInput("");
  };

  const handleRemoveSubject = (subjectToRemove: string) => {
    setSubjects(subjects.filter((s) => s !== subjectToRemove));
  };

  const handleSubjectKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddSubject(subjectInput);
    }
  };

  // Filter suggestions based on input
  const filteredSuggestions = SUGGESTED_SUBJECTS.filter(
    (s) =>
      s.toLowerCase().includes(subjectInput.toLowerCase()) &&
      !subjects.includes(s)
  );

  // --- API Mutation ---
  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const { data: staff } = await api.post("/staff", payload);
      if (form.kind !== "principal") return { id: staff.id };
      try {
        await api.post(`/staff/${staff.id}/login`, { email: payload.email, password: mine ? "" : form.password, principal: true });
        return { id: staff.id, login: true };
      } catch (e: any) {
        return { id: staff.id, loginError: e?.response?.data?.error?.message || e?.response?.data?.detail || "Could not make the login." };
      }
    },
    onSuccess: ({ id, login, loginError }) => {
      if (loginError) {
        // The person is saved: their page has the Login card to try again
        toast.error(`Staff saved, but there is no login yet: ${typeof loginError === "string" ? loginError : "check the email and password."} Tick Principal login in the Login card on this page and try again.`, { duration: 12000 });
        router.push(`/school/${slug}/staff/${id}`);
        return;
      }
      toast.success(login ? "Principal added. This email and its password open the app and the website." : "Staff added successfully! 🎉");
      router.push(`/school/${slug}/staff`);
    },
    onError: (err: any) => {
      const msg =
        err.response?.data?.detail ||
        err.response?.data?.message ||
        "Failed to add staff. Check if Phone/Aadhaar is already used.";
      toast.error(typeof msg === "string" ? msg : "Validation error occurred.");
    },
  });

  const handleSubmit = () => {
    // Validations
    const isTeacher = form.kind === "teaching";
    if (!form.first_name || !form.phone || !form.date_of_birth || (isTeacher && subjects.length === 0)) {
      toast.error(isTeacher ? "Please fill Name, Phone, DOB, and add at least one Subject." : "Please fill Name, Phone and DOB.");
      return;
    }
    if (form.phone.length !== 10) {
      toast.error("Phone number must be exactly 10 digits.");
      return;
    }
    if (form.aadhaar_number && form.aadhaar_number.length !== 12) {
      toast.error("Aadhaar number must be exactly 12 digits.");
      return;
    }

    if (form.kind === "principal" && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) || (!mine && form.password.length < 8))) {
      toast.error("A principal needs a login email and a password of at least 8 characters.");
      return;
    }

    // Backend payload construction
    const payload = {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim() || undefined,
      email: form.email.trim() || undefined,
      phone: form.phone,
      gender: form.gender,
      date_of_birth: form.date_of_birth,
      employee_id: form.employee_id,
      joining_date: form.joining_date || undefined,
      staff_type: isTeacher ? "teaching" : form.kind === "support" ? "support" : "non_teaching",
      gross_salary: form.monthly ? Number(form.monthly) : undefined,
      employment_type: "permanent",
      aadhaar_number: form.aadhaar_number || undefined,
      highest_qualification: form.qualification || undefined,
      experience_years: parseInt(form.experience) || 0,
      address_line1: form.address.trim() || undefined,
      extras: isTeacher
        ? {
            designation: form.designation.trim() || "Teacher",
            role: "teacher",
            category: "teaching",
            subjects: subjects.join(", "), // Array to comma separated string
          }
        : {
            designation: form.designation.trim() || (form.kind === "support" ? "Support staff" : form.kind === "principal" ? "Principal" : "Office staff"),
            category: form.kind === "principal" ? "administrative" : form.kind,
          },
    };

    createMutation.mutate(payload);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 mt-4 pb-12">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <Link href={`/school/${slug}/staff`}>
            <Button aria-label="Back to staff" variant="outline" size="icon" className="h-9 w-9 bg-white border-slate-300">
              <ArrowLeft className="w-4 h-4 text-foreground" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
              <UserPlus className="w-6 h-6 text-indigo-600" />
              Add New Staff
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Teacher, principal, office staff (clerk, accountant) or support staff (peon, driver, guard).
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 1: Personal Details */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-5">
        <h2 className="text-lg font-semibold text-foreground border-b border-slate-200 pb-2 mb-4">
          Personal Information
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <Label htmlFor="staff-13" className="text-slate-700">First Name <span className="text-red-600">*</span></Label>
            <Input id="staff-13"
              placeholder="e.g. Priya"
              value={form.first_name}
              onChange={(e) => updateField("first_name", e.target.value)}
              className="bg-white border-slate-300 text-foreground focus:border-indigo-500"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-12" className="text-slate-700">Last Name</Label>
            <Input id="staff-12"
              placeholder="e.g. Sharma"
              value={form.last_name}
              onChange={(e) => updateField("last_name", e.target.value)}
              className="bg-white border-slate-300 text-foreground focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-2">
            <Label htmlFor="staff-11" className="text-slate-700">Date of Birth <span className="text-red-600">*</span></Label>
            <Input id="staff-11"
              type="date"
              max={new Date().toISOString().split("T")[0]}
              value={form.date_of_birth}
              onChange={(e) => updateField("date_of_birth", e.target.value)}
              className="bg-white border-slate-300 text-foreground"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-10" className="text-slate-700">Gender <span className="text-red-600">*</span></Label>
            <Select value={form.gender} onValueChange={(val) => updateField("gender", val ?? "")}>
              <SelectTrigger id="staff-10" className="bg-white border-slate-300 text-foreground">
                <SelectValue placeholder="Select">{(v: string) => v.charAt(0).toUpperCase() + v.slice(1)}</SelectValue>
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-300 text-foreground">
                <SelectItem value="male">Male</SelectItem>
                <SelectItem value="female">Female</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-9" className="text-slate-700">Aadhaar Number</Label>
            <Input id="staff-9"
              placeholder="12-digit number"
              maxLength={12}
              value={form.aadhaar_number}
              onChange={(e) => updateField("aadhaar_number", e.target.value.replace(/\D/g, ""))}
              className="bg-white border-slate-300 text-foreground"
            />
          </div>
        </div>
      </div>

      {/* SECTION 2: Professional & Subjects (SMART AREA) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-5">
        <h2 className="text-lg font-semibold text-foreground border-b border-slate-200 pb-2 mb-4">
          Professional Details & Assignment
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-2">
            <Label htmlFor="joining-date" className="text-slate-700">Joining date</Label>
            <Input
              id="joining-date"
              type="date"
              value={form.joining_date}
              onChange={(e) => updateField("joining_date", e.target.value)}
              className="bg-white border-slate-300 text-foreground"
            />
            <p className="text-xs text-slate-500">Salary can be paid from this month on.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-8" className="text-slate-700">Staff type <span className="text-red-600">*</span></Label>
            <select id="staff-8"
              value={form.kind}
              onChange={(e) => updateField("kind", e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-foreground"
            >
              <option value="teaching">Teacher</option>
              <option value="principal">Principal / Admin (whole school)</option>
              <option value="administrative">Office (clerk, accountant)</option>
              <option value="support">Support (peon, driver, guard)</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-7" className="text-slate-700">Designation</Label>
            <Input id="staff-7"
              placeholder={form.kind === "teaching" ? "e.g. PRT, TGT" : form.kind === "support" ? "e.g. Driver, Peon" : form.kind === "principal" ? "Principal" : "e.g. Clerk, Accountant"}
              maxLength={100}
              value={form.designation}
              onChange={(e) => updateField("designation", e.target.value)}
              className="bg-white border-slate-300 text-foreground"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-6" className="text-slate-700">Monthly salary (₹)</Label>
            <Input id="staff-6"
              placeholder="e.g. 15000"
              inputMode="numeric"
              maxLength={8}
              value={form.monthly}
              onChange={(e) => updateField("monthly", e.target.value.replace(/\D/g, ""))}
              className="bg-white border-slate-300 text-foreground"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <Label htmlFor="staff-5" className="text-slate-700">Highest Qualification (Degree)</Label>
            <Input id="staff-5"
              placeholder="e.g. B.Ed, M.Sc Mathematics"
              value={form.qualification}
              onChange={(e) => updateField("qualification", e.target.value)}
              className="bg-white border-slate-300 text-foreground"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-4" className="text-slate-700">Experience (in Years)</Label>
            <Input id="staff-4"
              placeholder="e.g. 5"
              maxLength={2}
              value={form.experience}
              onChange={(e) => updateField("experience", e.target.value.replace(/\D/g, ""))}
              className="bg-white border-slate-300 text-foreground"
            />
          </div>
        </div>

        {form.kind === "principal" && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 space-y-4">
            <div className="text-sm text-slate-700 space-y-1">
              <p><b>Login for the app and the website.</b> It opens the whole school, like your own login: students, staff, fees, everything.</p>
              <p>Are you the principal yourself? Write your own admin email: the same login and password then work in the app and on the website. For someone else, write their own email.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <Label htmlFor="login-email" className="text-slate-700">Login email <span className="text-red-600">*</span></Label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="principal@school.com"
                  autoComplete="off"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  className="bg-white border-slate-300 text-foreground"
                />
              </div>
              <div className="space-y-2">
                {mine ? <p className="text-sm text-slate-700 md:pt-7">This is your own login. Your password stays the same.</p> : <>
                <Label htmlFor="login-password" className="text-slate-700">Starting password <span className="text-red-600">*</span></Label>
                <PasswordInput
                  id="login-password"
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  className="h-9 w-full rounded-md bg-white border border-slate-300 px-3 text-sm text-foreground"
                />
                </>}
              </div>
            </div>
          </div>
        )}

        {/* SMART SUBJECTS INPUT (teachers only) */}
        {form.kind === "teaching" && (
        <div className="pt-4">
          <Label className="text-slate-700 flex items-center justify-between mb-2">
            <span>Subjects Taught <span className="text-red-600">*</span></span>
            <span className="text-xs text-slate-500 font-normal">Press Enter to add custom subject</span>
          </Label>
          
          <div className="p-4 bg-white border border-slate-300 rounded-xl space-y-4">
            
            {/* Selected Subject Chips */}
            {subjects.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {subjects.map((sub, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600/20 border border-indigo-500/30 text-indigo-700 text-sm font-medium rounded-lg">
                    {sub}
                    <button type="button" aria-label={`Remove ${sub}`} onClick={() => handleRemoveSubject(sub)} className="hover:bg-indigo-600/40 p-0.5 rounded-full transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Input Field */}
            <div className="flex gap-2">
              <Input
                aria-label="Subject"
                placeholder="Type a subject... (e.g. Mathematics, Dance)"
                value={subjectInput}
                onChange={(e) => setSubjectInput(e.target.value)}
                onKeyDown={handleSubjectKeyDown}
                className="bg-white border-slate-300 text-foreground flex-1"
              />
              <Button 
                variant="secondary" 
                onClick={() => handleAddSubject(subjectInput)}
                disabled={!subjectInput.trim()}
                className="bg-slate-100 hover:bg-slate-200 text-foreground"
              >
                <Plus className="w-4 h-4 mr-1" /> Add
              </Button>
            </div>

            {/* Suggestions Chips */}
            {subjectInput && filteredSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                <span className="text-xs text-slate-500 w-full mb-1">Suggestions:</span>
                {filteredSuggestions.map((sub, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleAddSubject(sub)}
                    className="text-xs px-3 py-1.5 bg-slate-100 border border-slate-300 rounded-full text-slate-700 hover:bg-indigo-600 hover:text-white hover:border-indigo-500 transition-colors"
                  >
                    + {sub}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        )}

      </div>

      {/* SECTION 3: Contact & Address */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-5">
        <h2 className="text-lg font-semibold text-foreground border-b border-slate-200 pb-2 mb-4">
          Contact & Address
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <Label htmlFor="staff-3" className="text-slate-700">Mobile Number <span className="text-red-600">*</span></Label>
            <Input id="staff-3"
              placeholder="10-digit mobile number"
              maxLength={10}
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value.replace(/\D/g, ""))}
              className="bg-white border-slate-300 text-foreground"
            />
          </div>
          {form.kind !== "principal" && (
            <div className="space-y-2">
              <Label htmlFor="staff-2" className="text-slate-700">Email Address (Optional)</Label>
              <Input id="staff-2"
                type="email"
                placeholder="teacher@school.com"
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                className="bg-white border-slate-300 text-foreground"
              />
            </div>
          )}
        </div>
        
        <div className="space-y-2">
          <Label htmlFor="staff-1" className="text-slate-700">Full Address</Label>
          <Input id="staff-1"
            placeholder="e.g. 123, School Lane, ABC City"
            value={form.address}
            onChange={(e) => updateField("address", e.target.value)}
            className="bg-white border-slate-300 text-foreground"
          />
        </div>
      </div>

      {/* FOOTER */}
      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-6 py-4 shadow-xl sticky bottom-4 z-10">
        <div className="text-sm text-slate-500">
          Employee ID: <span className="text-slate-700 font-mono font-medium ml-1">{form.employee_id}</span>
        </div>
        <div className="flex gap-3">
          <Link href={`/school/${slug}/staff`}>
            <Button variant="outline" className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-foreground">
              Cancel
            </Button>
          </Link>
          <Button
            onClick={handleSubmit}
            disabled={createMutation.isPending}
            className="bg-indigo-600 hover:bg-indigo-700 text-white min-w-[150px] shadow-sm"
          >
            {createMutation.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...</>
            ) : (
              <><CheckCircle2 className="w-4 h-4 mr-2" /> Add Staff</>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}