"use client";

import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileSpreadsheet, Download, Upload, Loader2, CheckCircle2, AlertCircle, X } from "lucide-react";
import { udiseApi } from "@/lib/api";
import { downloadBlob } from "@/lib/studentHelpers";
import { Figures } from "@/components/shared/Figures";

interface SheetError {
  row: number;
  admission_number: string;
  errors: string[];
}

interface SheetPreview {
  total_rows: number;
  students_to_update: number;
  fields_to_update: number;
  unchanged_rows: number;
  error_count: number;
  errors: SheetError[];
  changes: Array<{
    admission_number: string;
    student_name: string;
    class_name: string | null;
    section_name: string | null;
    fields: Array<{ key: string; label: string; old: string; new: string }>;
  }>;
}

interface Props {
  classId: string;
  sectionId: string;
  label: string;
  onApplied: () => void;
}

function apiError(err: unknown, fallback: string) {
  const e = err as { response?: { data?: { detail?: string; message?: string } }; message?: string };
  return e?.response?.data?.detail || e?.response?.data?.message || e?.message || fallback;
}

export default function UdiseSheetPanel({ classId, sectionId, label, onApplied }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<SheetPreview | null>(null);
  const [downloading, setDownloading] = useState(false);

  const previewMutation = useMutation({
    mutationFn: (f: File) => udiseApi.previewSheet(f).then((r) => r.data as SheetPreview),
    onSuccess: (data) => setPreview(data),
    onError: (err) => toast.error(apiError(err, "Could not read the sheet")),
  });

  const applyMutation = useMutation({
    mutationFn: (f: File) => udiseApi.applySheet(f).then((r) => r.data as { message: string }),
    onSuccess: (data) => {
      toast.success(data.message);
      reset();
      onApplied();
    },
    onError: (err) => toast.error(apiError(err, "Could not save the sheet")),
  });

  function reset() {
    setFile(null);
    setPreview(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function handleDownload() {
    setDownloading(true);
    try {
      const res = await udiseApi.downloadSheet({
        class_id: classId || undefined,
        section_id: sectionId || undefined,
      });
      downloadBlob(res.data, `UDISE_sheet_${label.replace(/\s+/g, "_")}.xlsx`);
    } catch {
      toast.error("Download failed");
    } finally {
      setDownloading(false);
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreview(null);
    previewMutation.mutate(f);
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 bg-indigo-500/10 rounded-lg flex items-center justify-center flex-shrink-0">
            <FileSpreadsheet className="w-5 h-5 text-indigo-700" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-foreground">Fill UDISE details in Excel</h3>
            <p className="text-sm text-slate-500">
              Download the sheet for {label}, fill the empty cells (PEN, APAAR, parents, category, CWSN…),
              then upload it back. Blank cells keep what is already saved.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 rounded-xl text-sm font-medium"
          >
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Download sheet
          </button>
          <button
            onClick={() => inputRef.current?.click()}
            disabled={previewMutation.isPending || applyMutation.isPending}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-sm font-medium"
          >
            {previewMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Upload filled sheet
          </button>
          <input ref={inputRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={handleFile} />
        </div>
      </div>

      {preview && file && (
        <div className="border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground min-w-0 truncate">{file.name}</p>
            <button onClick={reset} className="text-slate-500 hover:text-foreground" aria-label="Close preview">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <Stat label="Students to update" value={preview.students_to_update} tone="indigo" />
            <Stat label="Fields to update" value={preview.fields_to_update} tone="indigo" />
            <Stat label="No change" value={preview.unchanged_rows} tone="slate" />
            <Stat label="Rows with errors" value={preview.error_count} tone={preview.error_count ? "red" : "slate"} />
          </div>

          {preview.errors.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 space-y-1 max-h-60 overflow-y-auto">
              <p className="text-sm font-semibold text-red-700 flex items-center gap-1">
                <AlertCircle className="w-4 h-4" /> These rows will be skipped. Fix them and upload again.
              </p>
              {preview.errors.map((e) => (
                <p key={e.row} className="text-xs text-red-700">
                  Row {e.row} ({e.admission_number || "no admission no."}): {e.errors.join("; ")}
                </p>
              ))}
            </div>
          )}

          {preview.changes.length > 0 && (
            <div className="overflow-x-auto max-h-80 overflow-y-auto border border-slate-200 rounded-xl">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-slate-100 sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Student</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Field</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Now</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-slate-500 uppercase">New</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.changes.flatMap((c) =>
                    c.fields.map((f, i) => (
                      <tr key={`${c.admission_number}-${f.key}`} className="border-t border-slate-100">
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          {i === 0 ? (
                            <>
                              <span className="font-medium text-foreground">{c.student_name}</span>{" "}
                              <span className="text-xs text-slate-500">{c.admission_number}</span>
                            </>
                          ) : null}
                        </td>
                        <td className="px-3 py-1.5 text-slate-700 whitespace-nowrap">{f.label}</td>
                        <td className="px-3 py-1.5 text-slate-500">{f.old || "—"}</td>
                        <td className="px-3 py-1.5 font-medium text-indigo-700">{f.new}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={reset} className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm">
              Cancel
            </button>
            <button
              onClick={() => applyMutation.mutate(file)}
              disabled={preview.students_to_update === 0 || applyMutation.isPending}
              className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-sm font-medium"
            >
              {applyMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Save {preview.students_to_update} student{preview.students_to_update === 1 ? "" : "s"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: "indigo" | "slate" | "red" }) {
  const color = tone === "indigo" ? "text-indigo-700" : tone === "red" ? "text-red-700" : "text-slate-700";
  return (
    <div className="bg-slate-100 rounded-xl p-3">
      <p className={`text-2xl font-bold ${color}`}><Figures value={value} /></p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
