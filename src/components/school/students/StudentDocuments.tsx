"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  FileText, Upload, CheckCircle2, AlertCircle, Loader2, Eye, Trash2, ClipboardCheck, ShieldCheck,
} from "lucide-react";
import { docsApi } from "@/lib/api";

interface DocInfo {
  id: string | null;
  file_name: string;
  has_file: boolean;
  is_verified: boolean;
  size_kb?: number;
  uploaded_at?: string | null;
  photo_url?: string;
}

interface Slot {
  type: string;
  label: string;
  required_because: string | null;
  doc: DocInfo | null;
}

function apiError(err: unknown, fallback: string) {
  const e = err as { response?: { data?: { detail?: string; message?: string } } };
  return e?.response?.data?.detail || e?.response?.data?.message || fallback;
}

// Used for students and, with base="staff", for staff members (same slots API)
export default function StudentDocuments({ studentId, base = "students" }: { studentId: string; base?: "students" | "staff" }) {
  const studentApi = docsApi(base);
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: [`${base}-docs`, studentId],
    queryFn: () => studentApi.listDocuments(studentId).then((r) => r.data as { storage_ready: boolean; slots: Slot[] }),
  });

  function refresh() {
    qc.invalidateQueries({ queryKey: [`${base}-docs`, studentId] });
    qc.invalidateQueries({ queryKey: ["udise-check", studentId] });
  }

  const act = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => refresh(),
    onError: (err) => toast.error(apiError(err, "Something went wrong")),
    onSettled: () => setBusy(null),
  });

  function pick(type: string) {
    setTarget(type);
    fileRef.current?.click();
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !target) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File too large. Maximum 5 MB.");
      return;
    }
    setBusy(target);
    act.mutate(async () => {
      await studentApi.uploadDocument(studentId, target, file);
      toast.success("Document uploaded");
    });
  }

  async function view(doc: DocInfo) {
    if (doc.photo_url) {
      window.open(doc.photo_url, "_blank", "noopener");
      return;
    }
    if (!doc.id) return;
    try {
      const res = await studentApi.documentFile(studentId, doc.id);
      const url = URL.createObjectURL(res.data as Blob);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error("Could not open the file");
    }
  }

  const slots = data?.slots || [];
  const required = slots.filter((s) => s.required_because);
  const done = required.filter((s) => s.doc).length;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
            <FileText className="w-5 h-5 text-slate-500" />
            Documents
          </h3>
          <p className="text-sm text-slate-500 mt-1">
            {base === "staff" ? "Red = required and not given yet." : "Red = needed for UDISE+ and not given yet."} Upload a scan (PDF/JPG/PNG, max 5 MB) or mark the paper copy as checked.
          </p>
        </div>
        {data && (
          <span className={`text-sm font-semibold px-3 py-1 rounded-full ${done === required.length ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
            {done} / {required.length} required
          </span>
        )}
      </div>

      {data && !data.storage_ready && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          File upload is not switched on yet (storage not set up). You can still mark paper copies as checked.
        </p>
      )}

      {isLoading ? (
        <div className="py-8 text-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-600 mx-auto" /></div>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {slots.map((s) => {
            const missing = !s.doc && s.required_because;
            const isPhoto = s.type === "photo";
            return (
              <div key={s.type} className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${missing ? "bg-red-50" : ""}`}>
                <div className="min-w-0">
                  <p className={`text-sm font-semibold flex items-center gap-2 ${missing ? "text-red-700" : "text-foreground"}`}>
                    {missing ? <AlertCircle className="w-4 h-4 flex-shrink-0" /> : s.doc ? <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" /> : <FileText className="w-4 h-4 text-slate-400 flex-shrink-0" />}
                    {s.label}
                    {s.required_because ? (
                      <span className="text-xs font-normal text-slate-500">Required{s.required_because !== "always" ? ` (${s.required_because})` : ""}</span>
                    ) : (
                      <span className="text-xs font-normal text-slate-400">Optional</span>
                    )}
                  </p>
                  {s.doc && (
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {s.doc.file_name}
                      {s.doc.size_kb ? ` · ${s.doc.size_kb} KB` : ""}
                      {s.doc.is_verified && <span className="ml-2 text-green-700 font-medium">Verified</span>}
                    </p>
                  )}
                  {isPhoto && !s.doc && <p className="text-xs text-slate-500 mt-0.5">Add the photo from the profile card at the top.</p>}
                </div>

                {!isPhoto && (
                  <div className="flex flex-wrap gap-2">
                    {busy === s.type ? (
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    ) : (
                      <>
                        {s.doc?.has_file && (
                          <IconBtn label="View" onClick={() => view(s.doc!)}><Eye className="w-4 h-4" /></IconBtn>
                        )}
                        {s.doc?.id && s.doc.has_file && (
                          <IconBtn label={s.doc.is_verified ? "Mark not verified" : "Mark verified"}
                            onClick={() => { setBusy(s.type); act.mutate(() => studentApi.verifyDocument(studentId, s.doc!.id!)); }}>
                            <ShieldCheck className={`w-4 h-4 ${s.doc.is_verified ? "text-green-600" : ""}`} />
                          </IconBtn>
                        )}
                        <button
                          onClick={() => pick(s.type)}
                          disabled={!data?.storage_ready}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-lg text-xs font-medium"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {s.doc ? "Replace" : "Upload"}
                        </button>
                        {!s.doc && (
                          <button
                            onClick={() => { setBusy(s.type); act.mutate(() => studentApi.markPaperDocument(studentId, s.type)); }}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            Paper copy checked
                          </button>
                        )}
                        {s.doc?.id && (
                          <IconBtn label="Remove" onClick={() => { setBusy(s.type); act.mutate(() => studentApi.deleteDocument(studentId, s.doc!.id!)); }}>
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </IconBtn>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={onFile} />
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label}
      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700">
      {children}
    </button>
  );
}
