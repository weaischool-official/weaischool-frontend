"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Loader2, School } from "lucide-react";
import { API_BASE_URL } from "@/lib/api";

interface Form { school_name: string; city: string; phone: string; logo_url: string; session: string; note: string; classes: string[] }

const input = "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500";
const lab = "block space-y-1.5 text-sm font-medium text-slate-700";
const EMPTY = { child_name: "", date_of_birth: "", gender: "", class_name: "", parent_name: "", relation: "father", phone: "", email: "", address: "", previous_school: "", message: "", website: "", agree: false };

/** The school's public admission form (no login). Plain fetch: a visitor has no token, and a signed-in one must not send theirs. */
export default function AdmissionFormPage() {
  const { slug } = useParams<{ slug: string }>();
  const url = `${API_BASE_URL}/public/admission/${encodeURIComponent(slug)}`;
  const [form, setForm] = useState<Form | null>(null);
  const [f, setF] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [number, setNumber] = useState(0);

  const call = async (init?: RequestInit) => {
    try {
      const r = await fetch(url, init);
      const body = await r.json().catch(() => null);
      if (r.ok && body?.data) return body.data;
      setError(body?.error?.message || "Something went wrong. Please try again.");
    } catch {
      setError("Could not reach the school. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
    return null;
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set only after the answer arrives
    call().then((d) => d && setForm(d));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const d = await call({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    if (d) { setNumber(d.number); window.scrollTo(0, 0); }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-2xl">
        {!form ? (
          <div className="grid min-h-[50vh] place-items-center text-center">
            {busy ? <Loader2 className="h-7 w-7 animate-spin text-indigo-600" /> : (
              <div><School className="mx-auto h-8 w-8 text-slate-400" /><p role="alert" className="mt-3 text-slate-700">{error}</p></div>
            )}
          </div>
        ) : (
          <>
            <header className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {form.logo_url ? <img src={form.logo_url} alt="" className="h-14 w-14 rounded-lg bg-white object-contain" /> : null}
              <div>
                <h1 className="text-xl font-bold text-slate-900">{form.school_name}</h1>
                <p className="text-sm text-slate-600">Admission form{form.session ? ` ${form.session}` : ""}{form.city ? ` · ${form.city}` : ""}</p>
              </div>
            </header>

            {number ? (
              <section className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm" role="status">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h2 className="mt-3 text-lg font-semibold text-slate-900">Form received</h2>
                <p className="mt-1 text-slate-700">Your enquiry number is <b>{number}</b>. The school will call you.</p>
                {form.phone ? <p className="mt-1 text-sm text-slate-600">School phone: {form.phone}</p> : null}
                <button type="button" onClick={() => { setNumber(0); setF({ ...EMPTY, parent_name: f.parent_name, relation: f.relation, phone: f.phone, email: f.email, address: f.address }); }}
                  className="mt-5 h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Fill for another child</button>
              </section>
            ) : (
              <form onSubmit={send} className="mt-6 space-y-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                {form.note ? <p className="whitespace-pre-line rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">{form.note}</p> : null}
                <fieldset className="grid gap-4 sm:grid-cols-2">
                  <legend className="mb-3 font-semibold text-slate-900">Child</legend>
                  <label className={`${lab} sm:col-span-2`}>Full name *<input className={input} required minLength={2} maxLength={150} value={f.child_name} onChange={set("child_name")} /></label>
                  <label className={lab}>Class wanted *
                    <select className={input} required value={f.class_name} onChange={set("class_name")}><option value="">Pick a class</option>{form.classes.map((c) => <option key={c}>{c}</option>)}</select>
                  </label>
                  <label className={lab}>Date of birth *<input type="date" className={input} required value={f.date_of_birth} onChange={set("date_of_birth")} /></label>
                  <label className={lab}>Gender
                    <select className={input} value={f.gender} onChange={set("gender")}><option value="">Select</option><option value="male">Boy</option><option value="female">Girl</option><option value="other">Other</option></select>
                  </label>
                  <label className={lab}>Present school<input className={input} maxLength={200} value={f.previous_school} onChange={set("previous_school")} /></label>
                </fieldset>
                <fieldset className="grid gap-4 sm:grid-cols-2">
                  <legend className="mb-3 font-semibold text-slate-900">Parent</legend>
                  <label className={lab}>Your name *<input className={input} required minLength={2} maxLength={150} autoComplete="name" value={f.parent_name} onChange={set("parent_name")} /></label>
                  <label className={lab}>You are the child&apos;s
                    <select className={input} value={f.relation} onChange={set("relation")}><option value="father">Father</option><option value="mother">Mother</option><option value="guardian">Guardian</option></select>
                  </label>
                  <label className={lab}>Mobile number *<input type="tel" inputMode="tel" className={input} required maxLength={16} autoComplete="tel" value={f.phone} onChange={set("phone")} /></label>
                  <label className={lab}>Email<input type="email" className={input} maxLength={200} autoComplete="email" value={f.email} onChange={set("email")} /></label>
                  <label className={`${lab} sm:col-span-2`}>Address<input className={input} maxLength={300} autoComplete="street-address" value={f.address} onChange={set("address")} /></label>
                  <label className={`${lab} sm:col-span-2`}>Anything the school should know?<textarea className={`${input} h-24 py-2`} maxLength={500} value={f.message} onChange={set("message")} /></label>
                </fieldset>
                <div className="absolute -left-[9999px]" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
                <label className="flex items-start gap-3 text-sm text-slate-700">
                  <input type="checkbox" required className="mt-0.5 h-4 w-4 accent-indigo-600" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} />
                  <span>I am the parent or guardian. {form.school_name} may keep these details and contact me about this admission. <a href="/privacy" target="_blank" className="font-medium text-indigo-700 underline">Privacy Policy</a></span>
                </label>
                {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
                <button disabled={busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Send the form
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}
