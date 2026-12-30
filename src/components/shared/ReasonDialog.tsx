"use client";

// Our own box in place of window.prompt for actions that need a reason. One <ReasonDialog /> stands in each panel layout.
import { useEffect, useRef, useState } from "react";

type Ask = { question: string; min: number; discount?: { value: number; max: number } };
type Answer = { reason: string; discount: number };
let show: ((ask: Ask) => Promise<Answer | null>) | null = null;

/** null = cancelled. min: fewest letters the server takes. */
export const askReason = async (question: string, min = 1): Promise<string | null> => (await show?.({ question, min }))?.reason ?? null;
/** The same box with the discount amount in it. */
export const askDiscount = async (question: string, value: number, max: number): Promise<Answer | null> => (await show?.({ question, min: 1, discount: { value, max } })) ?? null;

const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 aria-invalid:border-red-500";
const open = (el: HTMLDialogElement | null) => { if (el && !el.open) el.showModal(); };

export function ReasonDialog() {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [tried, setTried] = useState(false);
  const resolver = useRef<((a: Answer | null) => void) | null>(null);

  useEffect(() => {
    show = (a) => new Promise((resolve) => {
      resolver.current = resolve;
      setReason("");
      setAmount(a.discount?.value ? String(a.discount.value) : "");
      setTried(false);
      setAsk(a);
    });
    return () => { show = null; };
  }, []);

  if (!ask) return null;
  const { discount, min } = ask;
  const amountError = !discount ? "" : amount.trim() === "" || !(Number(amount) >= 0) ? "Enter the discount amount (0 removes it)."
    : Number(amount) > discount.max ? `The discount can be ₹${discount.max.toLocaleString("en-IN")} at most.` : "";
  const reasonError = reason.trim().length >= min ? "" : min > 1 ? `Write at least ${min} letters.` : "Write a reason.";

  const done = (el: Element, answer: Answer | null) => {
    el.closest("dialog")?.close(); // gives the focus back to the button that opened it
    setAsk(null);
    resolver.current?.(answer);
    resolver.current = null;
  };
  const submit = (form: HTMLFormElement) => {
    if (!amountError && !reasonError) return done(form, { reason: reason.trim(), discount: Number(amount) });
    setTried(true);
    form.querySelector<HTMLElement>(amountError ? "#reason-amount" : "#reason-text")?.focus();
  };

  return (
    // like OwnerCodeDialog: above any open form; Esc closes only this box
    <dialog ref={open} aria-labelledby="reason-title" onCancel={(e) => { e.preventDefault(); done(e.currentTarget, null); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(e.currentTarget, null); } }}
      className="m-auto w-full max-w-md bg-transparent p-4 backdrop:bg-black/40">
      <form noValidate onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }} className="space-y-4 rounded-2xl bg-white p-5 shadow-xl">
        <h2 id="reason-title" className="break-words text-base font-semibold text-slate-900">{ask.question}</h2>
        {discount && (
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">Discount amount (₹)
            <input id="reason-amount" autoFocus type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)}
              className={field} aria-invalid={tried && !!amountError} aria-describedby="reason-amount-error" />
            <span id="reason-amount-error" role="alert" className="block text-sm font-normal text-red-600 empty:hidden">{tried && amountError}</span>
          </label>
        )}
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Reason{min > 1 && ` (at least ${min} letters)`}
          <textarea id="reason-text" autoFocus={!discount} rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
            className={field} aria-invalid={tried && !!reasonError} aria-describedby="reason-text-error" />
          <span id="reason-text-error" role="alert" className="block text-sm font-normal text-red-600 empty:hidden">{tried && reasonError}</span>
        </label>
        <div className="flex gap-2">
          <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">Continue</button>
          <button type="button" onClick={(e) => done(e.currentTarget, null)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Go back</button>
        </div>
      </form>
    </dialog>
  );
}
