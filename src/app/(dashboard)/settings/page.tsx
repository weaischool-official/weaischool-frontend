"use client";

import { Settings } from "lucide-react";
import { SecuritySettings } from "@/components/security/SecuritySettings";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-200 flex items-center justify-center">
          <Settings className="w-5 h-5 text-slate-700" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
          <p className="text-slate-500 text-sm">Platform configuration</p>
        </div>
      </div>

      <SecuritySettings scope="platform" />
    </div>
  );
}