"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authApi } from "@/lib/api";

// Forgot password: email code, then a new password. With `slug` it is for the staff of that school, without it for the Super Admin.
export default function ForgotPassword({ slug, onDone }: { slug?: string; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const message = (err: unknown) =>
    (err as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ||
    "Something went wrong. Please try again.";

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Enter a valid email.");
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.forgotPassword(email.trim(), slug);
      setChallengeId(res.data.challenge_id);
      setResendIn(res.data.resend_in ?? 60);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!challengeId) return;
    setError(null);
    try {
      const res = await authApi.resendResetCode(challengeId);
      setResendIn(res.data?.resend_in ?? 60);
      toast.success("A new code has been sent");
    } catch (err) {
      setError(message(err));
    }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code from the email.");
    if (pw.length < 8) return setError("Password must be at least 8 characters.");
    if (pw !== pw2) return setError("The two passwords do not match.");
    setError(null);
    setBusy(true);
    try {
      await authApi.resetPassword(challengeId, code, pw);
      toast.success("Password changed. Please sign in with the new password.");
      onDone();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={challengeId ? reset : sendCode} className="space-y-4" noValidate>
      <p className="text-sm font-medium text-slate-800">Reset your password</p>
      {error && (
        <Alert variant="destructive" className="bg-red-50 border-red-200 text-red-700">
          <AlertDescription className="text-sm">{error}</AlertDescription>
        </Alert>
      )}
      {!challengeId ? (
        <div className="space-y-1.5">
          <Label htmlFor="fp-email" className="text-slate-700 text-sm">Email</Label>
          <p className="text-xs text-slate-500">We will email you a 6-digit code.</p>
          <Input id="fp-email" type="email" autoComplete="email" className="h-10" autoFocus
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            If <span className="font-medium text-slate-700">{email.trim()}</span> has a login, a code has been sent to it. It is valid for 10 minutes.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="fp-code" className="text-slate-700 text-sm">Code</Label>
            <Input id="fp-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456"
              className="h-10 text-center tracking-[0.4em] text-lg" autoFocus
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-pw" className="text-slate-700 text-sm">New password</Label>
            <Input id="fp-pw" type="password" autoComplete="new-password" className="h-10"
              value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fp-pw2" className="text-slate-700 text-sm">Confirm new password</Label>
            <Input id="fp-pw2" type="password" autoComplete="new-password" className="h-10"
              value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </div>
        </>
      )}
      <Button type="submit" className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white font-medium" disabled={busy}>
        {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
        {challengeId ? "Set new password" : "Send code"}
      </Button>
      <div className="flex items-center justify-between text-xs">
        <button type="button" onClick={onDone} className="text-slate-500 hover:text-slate-800">Back to sign in</button>
        {challengeId && (
          <button type="button" onClick={resend} disabled={resendIn > 0}
            className="text-indigo-600 hover:text-indigo-800 disabled:text-slate-400">
            {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
          </button>
        )}
      </div>
    </form>
  );
}
