"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Building2, ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

// Shape of backend GET /school-profile (routers/school_profile.py)
const KEYS = ["school_name", "phone", "address", "city", "state", "pincode", "board_type", "affiliation_number", "established_year"] as const;
type Form = Record<(typeof KEYS)[number], string>;
type Fixed = { email: string; school_code: string | null; logo_url: string | null; signature: string | null };

const BOARDS = [["CBSE", "CBSE"], ["ICSE", "ICSE"], ["STATE", "State board"], ["IB", "IB"], ["IGCSE", "IGCSE"], ["OTHER", "Other"]];
const card = "rounded-2xl border border-slate-200 bg-white p-6";
const label = "block text-sm font-medium text-slate-700";
const input = "w-full mt-1 rounded-lg bg-white border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-indigo-500";
const btn = "inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60";

const errMsg = (e: unknown, fallback: string) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d.replace(/^\w+: Value error, /, "") : fallback; // the server's own words, without "phone: Value error,"
};

export default function SchoolProfilePage() {
  const { slug } = useParams() as { slug: string };
  const [form, setForm] = useState<Form | null>(null);
  const [fixed, setFixed] = useState<Fixed>({ email: "", school_code: null, logo_url: null, signature: null });
  const [failed, setFailed] = useState("");
  const [saving, setSaving] = useState(false);
  const [picBusy, setPicBusy] = useState(false);

  const show = (d: Record<string, unknown>) => {
    setForm(Object.fromEntries(KEYS.map((k) => [k, d[k] == null ? "" : String(d[k])])) as Form);
    setFixed(d as Fixed);
  };

  useEffect(() => {
    api.get("/school-profile").then((r) => show(r.data.data)).catch((e) => setFailed(errMsg(e, "Could not load the school profile. Refresh the page.")));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const r = await api.put("/school-profile", {
        ...form, board_type: form.board_type || null, established_year: form.established_year ? Number(form.established_year) : null,
      });
      show(r.data.data);
      toast.success("School profile saved");
    } catch (e2) {
      toast.error(errMsg(e2, "Could not save the school profile"));
    } finally {
      setSaving(false);
    }
  };

  // Only the pictures are taken from the answer, so details typed but not saved yet stay
  const changePicture = async (kind: "logo" | "signature", file: File | null) => {
    if (!file && !confirm(`Remove the ${kind} from all printed papers?`)) return;
    setPicBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      const r = file
        ? await api.post(`/school-profile/${kind}`, body, { headers: { "Content-Type": "multipart/form-data" }, timeout: 60000 })
        : await api.delete(`/school-profile/${kind}`);
      setFixed((f) => ({ ...f, logo_url: r.data.data.logo_url, signature: r.data.data.signature }));
      toast.success(`${kind === "logo" ? "Logo" : "Signature"} ${file ? "saved" : "removed"}`);
    } catch (e) {
      toast.error(errMsg(e, `Could not change the ${kind}`));
    } finally {
      setPicBusy(false);
    }
  };

  const bind = (k: keyof Form) => ({
    value: form?.[k] ?? "", className: input,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f)),
  });

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Link href={`/school/${slug}/settings`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="w-4 h-4" />Settings</Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><Building2 className="w-6 h-6 text-indigo-600" />School profile</h1>
        <p className="text-sm text-slate-500 mt-1">Printed on report cards, admit cards, receipts, certificates and salary slips.</p>
      </div>

      {failed ? <p className="text-sm text-red-700">{failed}</p> : !form ? <div className="py-16 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div> : (
        <>
          {([
            ["logo", "Logo", fixed.logo_url, "PNG or JPG, up to 5 MB. A PNG with no background prints best."],
            ["signature", "Principal's signature", fixed.signature, "Printed above \"Principal\" on report cards, admit cards and ID cards. Sign on white paper and take a close, clear photo (up to 5 MB). Certificates and TCs stay signed by hand."],
          ] as const).map(([kind, title, src, hint]) => (
            <section key={kind} className={`${card} flex flex-wrap items-center gap-5`}>
              <div className="h-24 w-24 rounded-xl border border-slate-200 bg-slate-50 grid place-items-center overflow-hidden flex-shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {src ? <img src={src} alt={title} className="h-full w-full object-contain" /> : <ImagePlus className="w-7 h-7 text-slate-400" aria-hidden="true" />}
              </div>
              <div className="flex-1 min-w-[220px]">
                <h2 className="font-semibold text-slate-900">{title}</h2>
                <p className="text-sm text-slate-500">{hint}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <label className={`${btn} cursor-pointer focus-within:border-indigo-500 ${picBusy ? "opacity-60 pointer-events-none" : ""}`}>
                    {picBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}{src ? `Change ${kind}` : `Upload ${kind}`}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={picBusy}
                      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) changePicture(kind, f); }} />
                  </label>
                  {src ? <button type="button" className={btn} disabled={picBusy} onClick={() => changePicture(kind, null)}><Trash2 className="w-4 h-4" />Remove</button> : null}
                </div>
              </div>
            </section>
          ))}

          <form onSubmit={save} className={`${card} grid sm:grid-cols-2 gap-4`}>
            <label className={`${label} sm:col-span-2`}>School name<input {...bind("school_name")} required minLength={3} maxLength={200} /></label>
            <label className={label}>Phone<input {...bind("phone")} required maxLength={20} inputMode="tel" /></label>
            <label className={label}>Board
              <select {...bind("board_type")}><option value="">Not set</option>{BOARDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            </label>
            <label className={`${label} sm:col-span-2`}>Address<textarea {...bind("address")} rows={2} maxLength={500} /></label>
            <label className={label}>City<input {...bind("city")} maxLength={100} /></label>
            <label className={label}>State<input {...bind("state")} maxLength={100} /></label>
            <label className={label}>PIN code<input {...bind("pincode")} pattern="[0-9]{6}" title="6 digits" maxLength={6} inputMode="numeric" /></label>
            <label className={label}>Affiliation number<input {...bind("affiliation_number")} maxLength={50} /></label>
            <label className={label}>Year started<input {...bind("established_year")} type="number" min={1800} max={2100} /></label>
            <div className="sm:col-span-2 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
              School email: <b className="font-medium text-slate-900">{fixed.email}</b>{fixed.school_code ? <> · School code: <b className="font-medium text-slate-900">{fixed.school_code}</b></> : null}
              <p className="text-xs text-slate-500 mt-0.5">Contact WeAISchool to change these.</p>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}Save
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
