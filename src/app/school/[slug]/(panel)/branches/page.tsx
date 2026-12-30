"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, Building2, Copy, Loader2, Lock, LockOpen, Pencil, Plus, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { branchesQuery, openBranch, type Branch } from "@/lib/branches";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const KEYS = ["school_name", "phone", "email", "address", "city", "state", "pincode", "board_type", "affiliation_number", "established_year"] as const;
type Form = Record<(typeof KEYS)[number], string>;
const BOARDS = [["CBSE", "CBSE"], ["ICSE", "ICSE"], ["STATE", "State board"], ["IB", "IB"], ["IGCSE", "IGCSE"], ["OTHER", "Other"]];
const label = "block text-sm font-medium text-slate-700";
const input = "w-full mt-1 rounded-lg bg-white border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-indigo-500";
const btn = "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60";

const errMsg = (e: unknown) => {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === "string" ? d.replace(/^\w+: (Value error, )?/, "") : "Could not save. Please try again.";
};
const toForm = (b?: Branch) => Object.fromEntries(KEYS.map((k) => [k, b?.[k] == null ? "" : String(b[k])])) as Form;

export default function BranchesPage() {
  const qc = useQueryClient();
  const { data, isError } = useQuery(branchesQuery);
  const [edit, setEdit] = useState<{ branch?: Branch; form: Form } | null>(null); // no branch = a new one
  const act = useMutation({
    mutationFn: (a: { run: () => Promise<unknown>; done: string }) => a.run(),
    onSuccess: (_r, a) => {
      if (a.done) toast.success(a.done);
      setEdit(null);
      qc.invalidateQueries({ queryKey: branchesQuery.queryKey });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const busy = act.isPending;

  if (isError) return <p className="text-sm text-red-700">Could not load the branches. Refresh the page.</p>;
  if (!data) return <div className="py-16 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-600" /></div>;
  if (!data.can_manage) return <p className="text-sm text-slate-600">Only the school&apos;s main admin can manage branches.</p>;

  const used = data.items.length - 1;
  const main = data.items.find((b) => b.is_main);
  const open = (b: Branch, page?: string) => act.mutate({ run: () => openBranch(b, page), done: "" });
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    const f = edit.form;
    const body = { ...f, board_type: f.board_type || null, established_year: f.established_year ? Number(f.established_year) : null };
    act.mutate(edit.branch
      ? { run: () => api.put(`/branches/${edit.branch!.id}`, body), done: "Branch saved" }
      : { run: () => api.post("/branches", body), done: "Branch added. Add its principal and copy the setup from the main school." });
  };
  const bind = (k: keyof Form) => ({
    value: edit?.form[k] ?? "", className: input,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setEdit((s) => (s ? { ...s, form: { ...s.form, [k]: e.target.value } } : s)),
  });

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3"><Building2 className="w-6 h-6 text-indigo-600" />Branches</h1>
          <p className="text-sm text-slate-500 mt-1">Each branch has its own students, staff, fees and logins. {used} of {data.limit} branches used.</p>
        </div>
        <button type="button" className={primary} disabled={used >= data.limit} onClick={() => setEdit({ form: toForm() })}><Plus className="w-4 h-4" />Add branch</button>
      </div>
      {used >= data.limit && <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-600">All branches in your plan are used. Contact WeAISchool to add more.</p>}

      <ul className="grid gap-4 md:grid-cols-2">
        {data.items.map((b) => {
          const here = b.id === data.current.id;
          return (
            <li key={b.id} className={`rounded-2xl border bg-white p-5 ${here ? "border-indigo-400" : "border-slate-200"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold text-slate-900 break-words">{b.name}</h2>
                  <p className="text-sm text-slate-500">{[b.is_main ? "Main school" : "Branch", b.city].filter(Boolean).join(" · ")}</p>
                </div>
                <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${!b.open ? "bg-red-50 text-red-700" : here ? "bg-indigo-50 text-indigo-700" : "bg-green-50 text-green-700"}`}>
                  {!b.open ? "Closed" : here ? "Open now" : "Active"}
                </span>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                {([["Students", b.students], ["Staff", b.staff], ["Management", b.management]] as const).map(([t, n]) => (
                  <div key={t}><dt className="text-xs text-slate-500">{t}</dt><dd className="font-semibold text-slate-900">{n}</dd></div>
                ))}
              </dl>
              <p className="mt-3 text-sm text-slate-600">Principal: {b.principals.length ? <span className="font-medium text-slate-900">{b.principals.join(", ")}</span> : "not added yet"}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {b.open && !here && <button type="button" className={primary} disabled={busy} onClick={() => open(b)}><ArrowRightLeft className="w-4 h-4" />Open</button>}
                {b.open && <button type="button" className={btn} disabled={busy} onClick={() => open(b, "staff/new?kind=principal")}><UserPlus className="w-4 h-4" />Add principal</button>}
                {b.open && <button type="button" className={btn} disabled={busy} onClick={() => open(b, "staff-access")}><ShieldCheck className="w-4 h-4" />Management</button>}
                {!b.is_main && b.open && b.classes === 0 && !!main?.classes && (
                  <button type="button" className={btn} disabled={busy} onClick={() => {
                    if (confirm(`Copy classes, sections, subjects and fee types from ${main.name} to ${b.name}? Fee amounts, staff and students are not copied.`))
                      act.mutate({ run: () => api.post(`/branches/${b.id}/copy-setup`), done: `Setup copied to ${b.name}. Set its fee amounts next.` });
                  }}><Copy className="w-4 h-4" />Copy setup</button>
                )}
                {!b.is_main && <button type="button" className={btn} disabled={busy} onClick={() => setEdit({ branch: b, form: toForm(b) })}><Pencil className="w-4 h-4" />Edit</button>}
                {!b.is_main && b.open && !here && (
                  <button type="button" className={btn} disabled={busy} onClick={() => {
                    if (confirm(`Close ${b.name}? Nobody can sign in there until you open it again. Its data stays.`))
                      act.mutate({ run: () => api.post(`/branches/${b.id}/close`), done: `${b.name} is closed` });
                  }}><Lock className="w-4 h-4" />Close</button>
                )}
                {b.closed && !b.open && <button type="button" className={btn} disabled={busy} onClick={() => act.mutate({ run: () => api.post(`/branches/${b.id}/reopen`), done: `${b.name} is open again` })}><LockOpen className="w-4 h-4" />Open again</button>}
              </div>
              {!b.open && !b.closed && <p className="mt-3 text-sm text-slate-500">Closed by WeAISchool. Please contact support.</p>}
            </li>
          );
        })}
      </ul>

      <Dialog open={!!edit} onOpenChange={(o) => { if (!o && !busy) setEdit(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>{edit?.branch ? `Edit ${edit.branch.name}` : "Add branch"}</DialogTitle></DialogHeader>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <label className={`${label} sm:col-span-2`}>Branch name<input {...bind("school_name")} required minLength={3} maxLength={200} placeholder="Sunrise School, Vijay Nagar" /></label>
            <label className={label}>Phone<input {...bind("phone")} required maxLength={20} inputMode="tel" /></label>
            <label className={label}>Branch email<input {...bind("email")} required type="email" maxLength={200} /></label>
            <label className={`${label} sm:col-span-2`}>Address<textarea {...bind("address")} rows={2} maxLength={500} /></label>
            <label className={label}>City<input {...bind("city")} maxLength={100} /></label>
            <label className={label}>State<input {...bind("state")} maxLength={100} /></label>
            <label className={label}>PIN code<input {...bind("pincode")} pattern="[0-9]{6}" title="6 digits" maxLength={6} inputMode="numeric" /></label>
            <label className={label}>Board
              <select {...bind("board_type")}><option value="">Not set</option>{BOARDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            </label>
            <label className={label}>Affiliation number<input {...bind("affiliation_number")} maxLength={50} /></label>
            <label className={label}>Year started<input {...bind("established_year")} type="number" min={1800} max={2100} /></label>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button type="button" className={btn} disabled={busy} onClick={() => setEdit(null)}>Cancel</button>
              <button type="submit" className={primary} disabled={busy}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{edit?.branch ? "Save" : "Add branch"}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
