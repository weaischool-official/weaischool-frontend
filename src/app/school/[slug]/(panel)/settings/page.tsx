"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Building2, CalendarClock, ChevronRight, History, Settings } from "lucide-react";
import { ApprovalCodes } from "@/components/security/ApprovalCodes";
import { SecuritySettings } from "@/components/security/SecuritySettings";

export default function SchoolSettingsPage() {
  const { slug } = useParams() as { slug: string };
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
        <Settings className="w-6 h-6 text-indigo-600" /> School Settings
      </h1>
      <Link href={`/school/${slug}/settings/profile`}
        className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 hover:border-indigo-300 hover:bg-indigo-50/40">
        <div className="h-11 w-11 rounded-xl bg-indigo-50 grid place-items-center"><Building2 className="w-5 h-5 text-indigo-600" /></div>
        <div className="flex-1">
          <p className="font-semibold text-slate-900">School profile</p>
          <p className="text-sm text-slate-500">Name, logo, principal's signature, address and affiliation number printed on report cards, receipts and slips.</p>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400" />
      </Link>
      <Link href={`/school/${slug}/settings/session-change`}
        className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 hover:border-indigo-300 hover:bg-indigo-50/40">
        <div className="h-11 w-11 rounded-xl bg-indigo-50 grid place-items-center"><CalendarClock className="w-5 h-5 text-indigo-600" /></div>
        <div className="flex-1">
          <p className="font-semibold text-slate-900">Session change</p>
          <p className="text-sm text-slate-500">Start the new academic year: promote students by result, pass-outs, TC, new roll numbers.</p>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400" />
      </Link>
      <Link href={`/school/${slug}/settings/change-log`}
        className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 hover:border-indigo-300 hover:bg-indigo-50/40">
        <div className="h-11 w-11 rounded-xl bg-indigo-50 grid place-items-center"><History className="w-5 h-5 text-indigo-600" /></div>
        <div className="flex-1">
          <p className="font-semibold text-slate-900">Change log</p>
          <p className="text-sm text-slate-500">Who added, edited or deleted something in the panel or the app, and when.</p>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400" />
      </Link>
      <ApprovalCodes />
      <SecuritySettings scope="school" />
    </div>
  );
}
