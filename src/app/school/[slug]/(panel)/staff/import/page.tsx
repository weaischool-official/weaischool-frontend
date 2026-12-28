"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { FileImport } from "@/components/school/FileImport";

export default function StaffImportPage() {
  const slug = useParams()?.slug as string;
  const router = useRouter();
  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <Link href={`/school/${slug}/staff`} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="w-4 h-4" /> Back to Staff</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Add staff from a file</h1>
        <p className="text-sm text-slate-500 mt-1">For moving in from another system, up to 500 people at a time. No logins are made; give a login later on the staff member&apos;s page.</p>
      </div>
      <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 space-y-4">
        <ul className="text-sm text-slate-600 list-disc pl-5 space-y-1">
          <li>Needed: <b>first_name</b>, <b>phone</b> and <b>staff_type</b> (teaching, non_teaching, management or support). The rest can stay empty.</li>
          <li>Leave <b>employee_id</b> empty to get a number automatically.</li>
          <li>Dates as DD/MM/YYYY. A new department or designation is added for you.</li>
        </ul>
        <FileImport
          path={{ template: "/staff/import/template", check: "/staff/import/check", save: "/staff/import" }}
          file="staff_import_template.csv"
          columns={[["first_name", "First name"], ["last_name", "Last name"], ["phone", "Phone"], ["staff_type", "Type"], ["department", "Department"], ["designation", "Designation"], ["joining_date", "Joined"], ["monthly_salary", "Salary (₹)"]]}
          note={(c) => [c.new_departments?.length ? `New departments: ${c.new_departments.join(", ")}.` : "", c.new_designations?.length ? `New designations: ${c.new_designations.join(", ")}.` : ""].join(" ").trim()}
          save={(c) => `Add ${c.rows.length} staff`}
          onSaved={(n) => { toast.success(`${n} staff added`); router.push(`/school/${slug}/staff`); }}
        />
      </section>
    </div>
  );
}
