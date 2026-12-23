"use client";

import { useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authApi } from "@/lib/api";

const EMPTY = { current: "", next: "", again: "" };
const FIELDS = [
  ["current", "Current password", "current-password"],
  ["next", "New password (at least 8 characters)", "new-password"],
  ["again", "Confirm new password", "new-password"],
] as const;

export default function ChangePasswordPage() {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.next.length < 8) return setError("New password must be at least 8 characters.");
    if (form.next !== form.again) return setError("The two new passwords do not match.");
    setError("");
    setBusy(true);
    try {
      await authApi.changePassword(form.current, form.next);
      setForm(EMPTY);
      toast.success("Password changed. Your other devices are signed out.");
    } catch (err) {
      setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Could not change the password. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
        <KeyRound className="w-6 h-6 text-indigo-600" /> Change password
      </h1>
      <form onSubmit={save} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        {FIELDS.map(([k, label, auto]) => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`cp-${k}`} className="text-slate-700 text-sm">{label}</Label>
            <Input id={`cp-${k}`} type="password" autoComplete={auto} required maxLength={128} className="h-10"
              value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          </div>
        ))}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white font-medium">
          {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Change password
        </Button>
        <p className="text-xs text-slate-500">You stay signed in here. Every other device is signed out.</p>
      </form>
    </div>
  );
}
