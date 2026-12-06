"use client";

import { useEffect, useState } from "react";
import { Loader2, Save, X } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

// Fields of udise_profiles (backend /udise/profile). Facility list is the current one;
// shortcut: not yet matched to the official DCF, extend when Yash gets the DCF PDF.
type Profile = {
  udise_code: string; academic_year: string; management_type: string; medium_of_instruction: string;
  is_minority_school: boolean; minority_type: string; district_code: string; block_code: string;
  village_ward: string; pincode: string; total_classrooms: string; lowest_class: string; highest_class: string;
  has_library: boolean; has_playground: boolean; has_ramp: boolean; has_toilet_boys: boolean; has_toilet_girls: boolean;
  has_drinking_water: boolean; has_electricity: boolean; has_computer_lab: boolean; has_smart_class: boolean;
};

const EMPTY: Profile = {
  udise_code: "", academic_year: "", management_type: "", medium_of_instruction: "", is_minority_school: false,
  minority_type: "", district_code: "", block_code: "", village_ward: "", pincode: "", total_classrooms: "",
  lowest_class: "", highest_class: "", has_library: false, has_playground: false, has_ramp: false,
  has_toilet_boys: false, has_toilet_girls: false, has_drinking_water: false, has_electricity: false,
  has_computer_lab: false, has_smart_class: false,
};

const MANAGEMENT = [["govt", "Government"], ["govt_aided", "Government aided"], ["private_unaided", "Private unaided (recognised)"], ["central_govt", "Central government"], ["other", "Other"]];
const MEDIUM = ["english", "hindi", "both", "bengali", "gujarati", "kannada", "malayalam", "marathi", "odia", "punjabi", "tamil", "telugu", "urdu", "other"];
const FACILITIES: [keyof Profile, string][] = [
  ["has_library", "Library"], ["has_playground", "Playground"], ["has_ramp", "Ramp for disabled"],
  ["has_toilet_boys", "Boys toilet"], ["has_toilet_girls", "Girls toilet"], ["has_drinking_water", "Drinking water"],
  ["has_electricity", "Electricity"], ["has_computer_lab", "Computer lab"], ["has_smart_class", "Smart class"],
];

const input = "w-full mt-1 rounded-lg bg-white border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-indigo-500";
const errMsg = (e: any, fb: string) => {
  const d = e?.response?.data?.detail;
  return typeof d === "string" ? d : Array.isArray(d) ? d.map((x: any) => x.msg).join(", ") : e?.response?.data?.error?.message || fb;
};

export default function UdiseSchoolProfile({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/udise/profile")
      .then((r) => {
        const d = r.data?.data ?? r.data;
        const next = { ...EMPTY };
        (Object.keys(EMPTY) as (keyof Profile)[]).forEach((k) => {
          if (d[k] != null) (next as any)[k] = typeof EMPTY[k] === "boolean" ? !!d[k] : String(d[k]);
        });
        setF(next);
      })
      .catch((e) => {
        if (e?.response?.status === 404) setF({ ...EMPTY }); // no profile saved yet
        else { toast.error(errMsg(e, "Could not load school profile")); onClose(); }
      });
  }, []);

  if (!f) return <div className="bg-white border border-slate-200 rounded-2xl p-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>;

  const set = (patch: Partial<Profile>) => setF({ ...f, ...patch });
  const txt = (k: keyof Profile) => ({ value: f[k] as string, onChange: (e: any) => set({ [k]: e.target.value } as Partial<Profile>) });
  const codeBad = !!f.udise_code && !/^\d{11}$/.test(f.udise_code);
  const pinBad = !!f.pincode && !/^\d{6}$/.test(f.pincode);
  const classBad = !!f.lowest_class && !!f.highest_class && Number(f.lowest_class) > Number(f.highest_class);

  const save = async () => {
    const num = (v: string) => (v === "" ? null : Number(v));
    const str = (v: string) => v.trim() || null;
    try {
      setSaving(true);
      await api.post("/udise/profile", {
        ...f,
        udise_code: str(f.udise_code), academic_year: str(f.academic_year), management_type: str(f.management_type),
        medium_of_instruction: str(f.medium_of_instruction), minority_type: f.is_minority_school ? str(f.minority_type) : null,
        district_code: str(f.district_code), block_code: str(f.block_code), village_ward: str(f.village_ward), pincode: str(f.pincode),
        total_classrooms: num(f.total_classrooms), lowest_class: num(f.lowest_class), highest_class: num(f.highest_class),
      });
      toast.success("School profile saved");
      onClose();
    } catch (e) {
      toast.error(errMsg(e, "Could not save school profile"));
    } finally {
      setSaving(false);
    }
  };

  const classOpts = Array.from({ length: 12 }, (_, i) => String(i + 1));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">School profile (UDISE+)</h2>
          <p className="text-xs text-slate-500 mt-0.5">The school details UDISE+ asks for. The UDISE code also shows on the UDISE report.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"><X className="w-4 h-4" /></button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <label className="text-xs text-slate-500">UDISE code (11 digits)
          <input className={input} inputMode="numeric" maxLength={11} placeholder="09123456789" {...txt("udise_code")} />
          {codeBad && <span className="text-red-700">Must be exactly 11 digits</span>}
        </label>
        <label className="text-xs text-slate-500">Academic year
          <input className={input} placeholder="2026-27" maxLength={10} {...txt("academic_year")} />
        </label>
        <label className="text-xs text-slate-500">Management
          <select className={input} {...txt("management_type")}>
            <option value="">— Select —</option>
            {MANAGEMENT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500">Medium of instruction
          <select className={input} {...txt("medium_of_instruction")}>
            <option value="">— Select —</option>
            {MEDIUM.map((m) => <option key={m} value={m} className="capitalize">{m[0].toUpperCase() + m.slice(1)}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500">Lowest class
          <select className={input} {...txt("lowest_class")}>
            <option value="">—</option>{classOpts.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500">Highest class
          <select className={input} {...txt("highest_class")}>
            <option value="">—</option>{classOpts.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {classBad && <span className="text-red-700">Lower than the lowest class</span>}
        </label>
        <label className="text-xs text-slate-500">District code
          <input className={input} maxLength={10} {...txt("district_code")} />
        </label>
        <label className="text-xs text-slate-500">Block code
          <input className={input} maxLength={10} {...txt("block_code")} />
        </label>
        <label className="text-xs text-slate-500">Village / ward
          <input className={input} maxLength={100} {...txt("village_ward")} />
        </label>
        <label className="text-xs text-slate-500">Pincode
          <input className={input} inputMode="numeric" maxLength={6} {...txt("pincode")} />
          {pinBad && <span className="text-red-700">Must be 6 digits</span>}
        </label>
        <label className="text-xs text-slate-500">Total classrooms
          <input className={input} type="number" min={1} {...txt("total_classrooms")} />
        </label>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.is_minority_school} onChange={(e) => set({ is_minority_school: e.target.checked })} /> Minority school
        </label>
        {f.is_minority_school && (
          <label className="text-xs text-slate-500 w-56">Minority type
            <select className={input} {...txt("minority_type")}>
              <option value="">— Select —</option>
              <option value="Religious">Religious</option>
              <option value="Linguistic">Linguistic</option>
            </select>
          </label>
        )}
      </div>

      <div>
        <p className="text-xs text-slate-500 mb-2">Facilities</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {FACILITIES.map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={f[k] as boolean} onChange={(e) => set({ [k]: e.target.checked } as Partial<Profile>)} /> {l}
            </label>
          ))}
        </div>
      </div>

      <button type="button" onClick={save} disabled={saving || codeBad || pinBad || classBad}
        className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save profile
      </button>
    </div>
  );
}
