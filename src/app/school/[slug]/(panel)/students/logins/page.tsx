"use client";

// Parent app logins of a class: make them, print the slips, give a new password, turn off, or take a student off a wrong number.
// A password is in the server's answer once and is never shown again, so the slips stay here until the page is left.
import { useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Download, KeyRound, Loader2, Printer, Smartphone } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { downloadBlob } from "@/lib/studentHelpers";
import ClassSectionSelector from "@/components/school/students/ClassSectionSelector";

interface Row {
  student_id: string; name: string; admission_number: string; class_name: string; section_name: string; parent_name: string; mobile: string;
  login: { user_id: string; login: string; active: boolean; consent: "" | "agreed" | "withdrawn"; consent_at: string | null } | null;
}
interface Asked { user_id: string; login: string; parent_name: string; children: string[]; class_name: string; section_name: string; asked_at: string }
interface Slip { login: string; password: string; parent_name: string; class_name: string; section_name: string; children: string[] }
interface Skipped { student_id: string; name: string; reason: string }

const errorText = (e: any) => e?.response?.data?.error?.message || e?.response?.data?.detail || "Something went wrong. Please try again.";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const classOf = (s: { class_name: string; section_name: string }) => s.class_name + (s.section_name ? `-${s.section_name}` : "");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const small = "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40";

function printSlips(slips: Slip[], school: string) {
  const w = window.open("", "_blank");
  if (!w) return toast.error("Allow pop-ups for this site to print.");
  w.document.write(`<!doctype html><title>Parent app logins</title><style>
    @page{size:A4;margin:10mm} body{font:13px Arial,sans-serif;margin:0;display:grid;grid-template-columns:1fr 1fr;gap:6mm}
    .s{border:1px dashed #555;padding:5mm;break-inside:avoid} h1{font-size:15px;margin:0 0 2mm} p{margin:1.5mm 0} b{font-size:16px;letter-spacing:.5px}
    small{color:#444}</style>${slips.map((s) => `<div class="s"><h1>${esc(school)}</h1><p>${esc(s.children.join(", "))} · ${esc(classOf(s))}</p>
    <p>Mobile number: <b>${esc(s.login)}</b></p><p>Password: <b>${esc(s.password)}</b></p>
    <small>Open the school app, choose Parent and sign in. Change the password in Profile. Do not share this slip.</small></div>`).join("")}`);
  w.document.close();
  w.focus();
  w.print();
}

function saveCsv(slips: Slip[]) {
  const cell = (v: string) => `"${v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`; // a name is never run as a formula
  const lines = slips.map((s) => [s.children.join(", "), classOf(s), s.parent_name, s.login, s.password].map(cell).join(","));
  downloadBlob(new Blob(["\ufeffStudents,Class,Parent,Mobile number,Password\n" + lines.join("\n")], { type: "text/csv" }), "parent-app-logins.csv");
}

export default function ParentLoginsPage() {
  const { slug } = useParams() as { slug: string };
  const search = useSearchParams();
  const qc = useQueryClient();
  const [classId, setClassId] = useState(search.get("class_id") || "");
  const [sectionId, setSectionId] = useState(search.get("section_id") || "");
  const [slips, setSlips] = useState<Slip[]>([]);
  const [skipped, setSkipped] = useState<Skipped[]>([]);
  const [busy, setBusy] = useState("");

  const { data: school } = useQuery({ queryKey: ["school-profile"], queryFn: () => api.get("/school-profile").then((r) => r.data.data.school_name as string) });
  const key = ["parent-logins", classId, sectionId];
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: key,
    enabled: !!classId,
    queryFn: () => api.get("/parent-logins", { params: { class_id: classId, section_id: sectionId || undefined } }).then((r) => r.data.data as Row[]),
  });
  // Parents who tapped "Forgot password?" in the app
  const { data: asked = [] } = useQuery({
    queryKey: ["parent-logins", "requests"],
    queryFn: () => api.get("/parent-logins/requests").then((r) => r.data.data as Asked[]),
  });
  const waiting = rows.filter((r) => !r.login && r.mobile);
  const noMobile = rows.filter((r) => !r.login && !r.mobile).length;

  const run = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    try {
      await fn();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy("");
      qc.invalidateQueries({ queryKey: ["parent-logins"] });
    }
  };

  const create = (list: Row[], id: string) => run(id, async () => {
    let made = 0, joined = 0;
    setSkipped([]);
    for (let i = 0; i < list.length; i += 50) { // the server takes 50 at a time; slips of finished parts are kept if a later one fails
      const { data } = await api.post("/parent-logins", { student_ids: list.slice(i, i + 50).map((r) => r.student_id) });
      setSlips((old) => [...old, ...data.data.created]);
      setSkipped((old) => [...old, ...data.data.skipped]);
      made += data.data.created.length;
      joined += data.data.linked.length;
    }
    toast.success(`${made} login${made === 1 ? "" : "s"} created${joined ? `, ${joined} brother/sister added to the same login` : ""}.`);
  });

  const newPassword = (r: Row) => {
    if (!confirm(`Give a new password for ${r.login!.login}? The old one stops working and the parent's phone is signed out.`)) return;
    run(r.student_id, async () => {
      const { data } = await api.patch(`/parent-logins/${r.login!.user_id}`, { new_password: true });
      const children = rows.filter((x) => x.login?.user_id === r.login!.user_id).map((x) => x.name);
      setSlips((old) => [...old.filter((s) => s.login !== data.data.login),
        { login: data.data.login, password: data.data.password, parent_name: data.data.parent_name, class_name: r.class_name, section_name: r.section_name, children }]);
      toast.success("New password made. Print or note it now.");
    });
  };
  const answer = (a: Asked) => {
    if (!confirm(`Give a new password for ${a.login}? Share it only with the parent: if you are not sure who asked, call this number first.`)) return;
    run(a.user_id, async () => {
      const { data } = await api.patch(`/parent-logins/${a.user_id}`, { new_password: true });
      setSlips((old) => [...old.filter((s) => s.login !== data.data.login),
        { login: data.data.login, password: data.data.password, parent_name: a.parent_name, class_name: a.class_name, section_name: a.section_name, children: a.children }]);
      toast.success("New password made. Print or note it now.");
    });
  };
  const ignore = (a: Asked) => run(a.user_id, async () => {
    await api.patch(`/parent-logins/${a.user_id}`, { ignore_request: true });
    toast.success("Request removed. The old password still works.");
  });
  const toggle = (r: Row) => run(r.student_id, async () => {
    await api.patch(`/parent-logins/${r.login!.user_id}`, { active: !r.login!.active });
    toast.success(r.login!.active ? "Login turned off." : "Login turned on.");
  });
  const remove = (r: Row) => {
    if (!confirm(`Take ${r.name} off the login ${r.login!.login}? That phone will no longer see this student.`)) return;
    run(r.student_id, async () => {
      const { data } = await api.delete(`/parent-logins/${r.login!.user_id}/students/${r.student_id}`);
      if (data.data.login_removed) setSlips((old) => old.filter((s) => s.login !== r.login!.login));
      toast.success("Student removed from this login.");
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <Link href={`/school/${slug}/students`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft className="w-4 h-4" /> Students
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
          <Smartphone className="w-7 h-7 text-indigo-700" /> Parent app logins
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Parents sign in with their mobile number (the father&apos;s, else the mother&apos;s, from the student form). Brothers and sisters with the same number share one login.
          The app asks each parent to agree to the privacy notice before it opens.
        </p>
      </div>

      {asked.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2"><KeyRound className="w-4 h-4 text-amber-600" aria-hidden="true" /> Forgot password ({asked.length})</h2>
          <p className="mt-1 text-xs text-slate-500">These parents asked from the app. Give the new password only to the parent.</p>
          <ul className="mt-3 divide-y divide-slate-100">
            {asked.map((a) => (
              <li key={a.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <span className="font-medium text-slate-900">{a.parent_name || "Parent"}</span> <span className="font-mono text-slate-700">{a.login}</span>
                  <span className="block text-xs text-slate-500">
                    {a.children.length ? `${a.children.join(", ")} · ${classOf(a)} · ` : ""}{new Date(a.asked_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {busy === a.user_id && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
                  <button className={small} disabled={!!busy} onClick={() => answer(a)}>New password</button>
                  <button className={small} disabled={!!busy} onClick={() => ignore(a)}>Ignore</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ClassSectionSelector selectedClassId={classId} selectedSectionId={sectionId} showStudentCount
        onClassChange={(id) => { setClassId(id); setSectionId(""); setSkipped([]); }} onSectionChange={(id) => { setSectionId(id); setSkipped([]); }} />

      {slips.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 shrink-0" /> These passwords are shown only now. Print or save them before leaving this page.
            </p>
            <div className="flex gap-2">
              <button onClick={() => printSlips(slips, school || "School")} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
                <Printer className="w-4 h-4" /> Print slips ({slips.length})
              </button>
              <button onClick={() => saveCsv(slips)} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <Download className="w-4 h-4" /> Save as CSV
              </button>
            </div>
          </div>
          <div className="max-h-72 overflow-auto rounded-xl border border-amber-200 bg-white">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500"><tr><th className="px-4 py-2">Students</th><th className="px-4 py-2">Mobile number</th><th className="px-4 py-2">Password</th></tr></thead>
              <tbody>
                {slips.map((s) => (
                  <tr key={s.login} className="border-t border-slate-100">
                    <td className="px-4 py-2">{s.children.join(", ")} <span className="text-slate-500">· {classOf(s)}</span></td>
                    <td className="px-4 py-2 font-mono">{s.login}</td>
                    <td className="px-4 py-2 font-mono font-semibold">{s.password}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {skipped.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm">
          <p className="font-medium text-slate-900 mb-2">Not created ({skipped.length})</p>
          <ul className="space-y-1 text-slate-600">{skipped.map((s) => <li key={s.student_id}>{s.name}: {s.reason}</li>)}</ul>
        </div>
      )}

      {!classId ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Choose a class to see its parent logins.</p>
      ) : isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
      ) : error ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{errorText(error)}</p>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <p className="text-sm text-slate-600">
              {rows.length} students · {rows.filter((r) => r.login).length} with a login · {rows.filter((r) => r.login?.consent === "agreed").length} with consent{noMobile ? ` · ${noMobile} without a valid mobile number` : ""}
            </p>
            <button onClick={() => create(waiting, "all")} disabled={!!busy || !waiting.length}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-40">
              {busy === "all" ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              {waiting.length ? `Create logins (${waiting.length} students)` : "All done"}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Parent mobile</th><th className="px-4 py-3">Login</th><th className="px-4 py-3">Privacy consent</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.student_id} className="border-t border-slate-100">
                    <td className="px-4 py-3"><span className="font-medium text-slate-900">{r.name}</span><span className="block text-xs text-slate-500">{r.admission_number} · {classOf(r)}</span></td>
                    <td className="px-4 py-3">{r.mobile ? <>{r.mobile}<span className="block text-xs text-slate-500">{r.parent_name}</span></> : (
                      <Link href={`/school/${slug}/students/${r.student_id}`} className="text-red-700 underline">Add mobile number</Link>)}</td>
                    <td className="px-4 py-3">{r.login ? <><span className="font-mono">{r.login.login}</span><span className={`block text-xs font-medium ${r.login.active ? "text-green-700" : "text-red-700"}`}>{r.login.active ? "On" : "Off"}</span></> : <span className="text-slate-400">No login</span>}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{!r.login ? null
                      : r.login.consent === "agreed" ? <span className="text-green-700">Agreed {day(r.login.consent_at!)}</span>
                      : r.login.consent === "withdrawn" ? <span className="text-red-700">Withdrawn {day(r.login.consent_at!)}</span>
                      : <span className="text-slate-500">Not yet</span>}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        {busy === r.student_id && <Loader2 className="w-4 h-4 animate-spin text-slate-400 self-center" />}
                        {r.login ? <>
                          <button className={small} disabled={!!busy} onClick={() => newPassword(r)}>New password</button>
                          <button className={small} disabled={!!busy} onClick={() => toggle(r)}>{r.login.active ? "Turn off" : "Turn on"}</button>
                          <button className={`${small} text-red-700`} disabled={!!busy} onClick={() => remove(r)}>Remove</button>
                        </> : r.mobile ? <button className={small} disabled={!!busy} onClick={() => create([r], r.student_id)}>Create login</button> : null}
                      </div>
                    </td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">No active students in this class.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
