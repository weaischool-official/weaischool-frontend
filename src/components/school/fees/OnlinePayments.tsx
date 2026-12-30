"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Loader2, MessageCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

// Backend: routers/online_fees.py
interface Payment { id: string; student: string; amount: number; status: string; is_test: boolean; created_at: string; expires_at: string; payment_id: string | null; receipt_no: string | null }
interface Settings { ready: boolean; on: boolean; test: boolean; key_id: string; webhook_secret: string; webhook_url: string; payments: Payment[] }

const input = "w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const btnPrimary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 text-sm font-medium text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 text-sm font-medium text-slate-700 disabled:opacity-50";
const card = "bg-white border border-slate-200 rounded-xl shadow-sm";
const field = "block text-sm text-slate-700 font-medium space-y-1.5";
const rupees = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const when = (d: string) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const STATUS: Record<string, [string, string]> = {
  created: ["Not paid yet", "bg-amber-50 text-amber-800 ring-amber-200"],
  paid: ["Paid", "bg-emerald-50 text-emerald-700 ring-emerald-200"],
  expired: ["Link expired", "bg-slate-100 text-slate-600 ring-slate-200"],
  cancelled: ["Link closed", "bg-slate-100 text-slate-600 ring-slate-200"],
};
const errText = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
};
const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Copied"), () => toast.error("Could not copy"));

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-700">{label}</p>
      <div className="mt-1.5 flex gap-2">
        <code className="flex-1 min-w-0 break-all rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-800 ring-1 ring-slate-200">{value}</code>
        <button type="button" className={btnSecondary} onClick={() => copy(value)} aria-label={`Copy ${label}`}><Copy className="w-4 h-4" /></button>
      </div>
    </div>
  );
}

/** Fees → Online payments (school admin): Razorpay keys and the list of online payments. */
export function OnlinePayments({ onOpenReceipt, onChanged }: { onOpenReceipt: (no: string) => void; onChanged: () => void }) {
  const [data, setData] = useState<Settings | null>(null);
  const [failed, setFailed] = useState("");
  const [f, setF] = useState({ key_id: "", key_secret: "", password: "", on: true });
  const [busy, setBusy] = useState("");

  const show = useCallback((d: Settings) => { setData(d); setF({ key_id: "", key_secret: "", password: "", on: d.ready ? d.on : true }); }, []);
  useEffect(() => {
    api.get("/fees/online/settings").then((r) => show(r.data.data)).catch((e) => setFailed(errText(e, "Could not load. Refresh the page.")));
  }, [show]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    try {
      const r = await api.put("/fees/online/settings", f);
      show(r.data.data);
      toast.success(r.data.message);
      onChanged();
    } catch (e2) {
      toast.error(errText(e2, "Could not save"));
    } finally {
      setBusy("");
    }
  };
  const check = async () => {
    setBusy("check");
    try {
      const r = await api.post("/fees/online/check");
      setData(r.data.data);
      toast.success(r.data.message);
      onChanged();
    } catch (e) {
      toast.error(errText(e, "Could not check"));
    } finally {
      setBusy("");
    }
  };

  if (failed) return <p className={`${card} p-6 text-sm text-red-700`}>{failed}</p>;
  if (!data) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <form className={`${card} p-5 space-y-4`} onSubmit={save}>
        <div>
          <h3 className="font-semibold text-slate-900">Razorpay account of the school</h3>
          <p className="mt-0.5 text-sm text-slate-500">Parents pay by UPI, card or net banking. The money goes from Razorpay to the school&apos;s own bank account, and the receipt is made by itself.</p>
        </div>
        <p role="status" className={`rounded-lg px-3 py-2 text-sm ring-1 ${!data.ready || !data.on ? "bg-slate-50 text-slate-700 ring-slate-200" : data.test ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-emerald-50 text-emerald-800 ring-emerald-200"}`}>
          {!data.ready ? "Not set up yet." : !data.on ? "Switched off. Parents cannot pay online." :
            data.test ? "Test keys: no real money moves. Parents do not see the Pay button. You can try it with a pay link from Collect fee." : "On. Parents see “Pay online” in the app."}
        </p>
        <label className={field}>Key Id
          <input className={input} autoComplete="off" spellCheck={false} placeholder={data.key_id || "rzp_live_…"} value={f.key_id} onChange={(e) => setF({ ...f, key_id: e.target.value.trim() })} required={!data.ready || !!f.key_secret} />
        </label>
        <label className={field}>Key Secret
          <input className={input} type="password" autoComplete="new-password" placeholder={data.ready ? "Saved. Fill only to change it" : ""} value={f.key_secret} onChange={(e) => setF({ ...f, key_secret: e.target.value.trim() })} required={!data.ready || !!f.key_id} />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={f.on} onChange={(e) => setF({ ...f, on: e.target.checked })} />
          Online payment is on
        </label>
        <label className={field}>Your login password
          <input className={input} type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <span className="block text-xs font-normal text-slate-500">Asked every time, because these keys decide where the fee money goes.</span>
        </label>
        <button type="submit" className={btnPrimary} disabled={!!busy}>{busy === "save" ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Save</button>
      </form>

      <section className={`${card} p-5 space-y-4 h-fit`}>
        <div>
          <h3 className="font-semibold text-slate-900">Webhook</h3>
          <p className="mt-0.5 text-sm text-slate-500">Razorpay tells us here that a fee was paid. Without it receipts still come, but up to 10 minutes late.</p>
        </div>
        {data.ready ? (
          <>
            <p className="text-sm text-slate-700">In Razorpay open Account &amp; Settings → Webhooks → Add new webhook, paste both lines, and tick the event <b>payment_link.paid</b>.</p>
            <CopyRow label="Webhook URL" value={data.webhook_url} />
            <CopyRow label="Secret" value={data.webhook_secret} />
          </>
        ) : <p className="text-sm text-slate-500">Save the keys first.</p>}
      </section>

      <section className={`${card} overflow-hidden lg:col-span-2`}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
          <h3 className="font-semibold text-slate-900">Online payments</h3>
          <button type="button" className={btnSecondary} onClick={check} disabled={!!busy || !data.ready}>
            <RefreshCw className={`w-4 h-4 ${busy === "check" ? "animate-spin" : ""}`} />Check now
          </button>
        </div>
        {data.payments.length === 0 ? <p className="px-5 pb-6 text-sm text-slate-500">No online payment yet.</p> : (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {data.payments.map((p) => {
              const [label, tone] = STATUS[p.status] || [p.status, STATUS.expired[1]];
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
                  <span className="flex-1 min-w-40 font-medium text-slate-900">{p.student}{p.is_test ? <span className="ml-2 text-xs font-normal text-amber-800">Test</span> : null}</span>
                  <span className="text-xs text-slate-500">{when(p.created_at)}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${tone}`}>{label}</span>
                  {p.receipt_no ? <button type="button" className="text-indigo-700 font-medium hover:underline" onClick={() => onOpenReceipt(p.receipt_no!)}>{p.receipt_no}</button> : null}
                  <span className="w-24 text-right font-semibold text-slate-900">{rupees(p.amount)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Collect fee → a link the office sends to the parent, for the amount typed in the payment form. */
export function PayLink({ studentId, name, phone, amount, test }: { studentId: string; name: string; phone: string; amount: string; test: boolean }) {
  const [link, setLink] = useState<{ url: string; amount: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    if (!(Number(amount) > 0)) return toast.error("Enter the amount first");
    setBusy(true);
    try {
      setLink((await api.post("/fees/online/link", { student_id: studentId, amount })).data.data);
    } catch (e) {
      toast.error(errText(e, "Could not make the link"));
    } finally {
      setBusy(false);
    }
  };
  const digits = phone.replace(/\D/g, "").slice(-10);
  const text = link ? `Dear Parent, please pay the school fee of ${rupees(link.amount)} for ${name} here: ${link.url}` : "";
  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">Parent is not here? Send a link to pay the amount above online.{test ? " Test keys: no real money." : ""}</p>
        <button type="button" className={btnSecondary} onClick={make} disabled={busy}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Make pay link</button>
      </div>
      {link ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
          <p className="flex-1 min-w-48 text-sm text-slate-800"><b>{rupees(link.amount)}</b> · <span className="break-all">{link.url}</span><span className="block text-xs text-slate-500">Works for 3 days. The receipt comes by itself after payment.</span></p>
          <button type="button" className={btnSecondary} onClick={() => copy(text)}><Copy className="w-4 h-4" />Copy</button>
          <a className={btnSecondary} target="_blank" rel="noopener noreferrer" href={`https://wa.me/${digits.length === 10 ? `91${digits}` : ""}?text=${encodeURIComponent(text)}`}><MessageCircle className="w-4 h-4" />WhatsApp</a>
        </div>
      ) : null}
    </div>
  );
}
