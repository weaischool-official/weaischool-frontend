"use client";

import Link from "next/link";
import { CheckCircle2, AlertCircle, XCircle, Clock, Eye } from "lucide-react";
import {
  getUdiseCompliance,
  getInitials,
  getAvatarColor,
  type StudentData,
} from "@/lib/studentHelpers";

interface UdiseStudentGridProps {
  students: Array<{
    id: string;
    admission_number: string;
    first_name: string;
    last_name: string | null;
    full_name: string;
    photo_url: string | null;
    issues?: Array<{ field: string; label: string; level: "error" | "warning"; message: string }>;
    error_count?: number;
    warning_count?: number;
    [key: string]: unknown;
  }>;
  slug: string;
}

export default function UdiseStudentGrid({
  students,
  slug,
}: UdiseStudentGridProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] whitespace-nowrap">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-100">
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Student
              </th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Admission #
              </th>
              <th className="text-center px-3 py-3 text-xs font-semibold text-slate-500 uppercase">
                UDISE %
              </th>
              <th className="text-center px-3 py-3 text-xs font-semibold text-slate-500 uppercase">
                Basic
              </th>
              <th className="text-center px-3 py-3 text-xs font-semibold text-slate-500 uppercase">
                Family
              </th>
              <th className="text-center px-3 py-3 text-xs font-semibold text-slate-500 uppercase">
                Category
              </th>
              <th className="text-center px-3 py-3 text-xs font-semibold text-slate-500 uppercase">
                Address
              </th>
              <th className="text-center px-3 py-3 text-xs font-semibold text-slate-500 uppercase">
                Academic
              </th>
              <th className="text-center px-3 py-3 text-xs font-semibold text-slate-500 uppercase">
                UDISE+ problems
              </th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((student) => {
              const compliance = getUdiseCompliance(student as StudentData);
              const errs = (student.issues || []).filter((i) => i.level === "error");
              return (
                <tr
                  key={student.id}
                  className={`border-b border-slate-200 transition-colors ${errs.length ? "bg-red-50/60 hover:bg-red-50" : "hover:bg-slate-100"}`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {student.photo_url ? (
                        <img
                          src={student.photo_url}
                          alt={student.full_name}
                          loading="lazy"
                          className="w-9 h-9 rounded-full object-cover"
                        />
                      ) : (
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-xs ${getAvatarColor(
                            student.full_name
                          )}`}
                        >
                          {getInitials(student.full_name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground text-sm">
                          {student.full_name}
                        </p>
                        {errs.length > 0 && (
                          <p className="text-xs text-red-700 truncate max-w-[260px]" title={errs.map((e) => e.message).join("; ")}>
                            {errs.slice(0, 2).map((e) => e.label).join(", ")}
                            {errs.length > 2 ? ` +${errs.length - 2} more` : ""}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3">
                    <span className="text-xs text-slate-500 font-mono">
                      {student.admission_number}
                    </span>
                  </td>

                  <td className="px-3 py-3 text-center">
                    <span
                      className={`text-sm font-bold ${
                        compliance.percentage >= 90
                          ? "text-green-700"
                          : compliance.percentage >= 70
                          ? "text-indigo-700"
                          : compliance.percentage >= 40
                          ? "text-yellow-700"
                          : "text-red-700"
                      }`}
                    >
                      {compliance.percentage}%
                    </span>
                  </td>

                  {compliance.categoryResults.map((cat) => (
                    <td key={cat.categoryId} className="px-3 py-3 text-center">
                      <CategoryDot percentage={cat.percentage} />
                    </td>
                  ))}

                  <td className="px-3 py-3 text-center">
                    {errs.length > 0 ? (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-500/10 text-red-700 rounded-full text-xs font-medium"
                        title={(student.issues || []).map((e) => e.message).join("; ")}
                      >
                        <AlertCircle className="w-3 h-3" />
                        {errs.length} to fix
                      </span>
                    ) : student.warning_count ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-500/10 text-amber-700 rounded-full text-xs font-medium">
                        {student.warning_count} to check
                      </span>
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-green-700 mx-auto" />
                    )}
                  </td>

                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/school/${slug}/students/${student.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 shadow-xs text-slate-700 rounded-lg text-xs font-medium transition-colors"
                    >
                      <Eye className="w-3 h-3" />
                      Manage
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CategoryDot({ percentage }: { percentage: number }) {
  if (percentage >= 90) {
    return <CheckCircle2 className="w-4 h-4 text-green-700 mx-auto" />;
  }
  if (percentage >= 70) {
    return <div className="w-3 h-3 rounded-full bg-indigo-400 mx-auto" />;
  }
  if (percentage >= 40) {
    return <Clock className="w-4 h-4 text-yellow-700 mx-auto" />;
  }
  return <XCircle className="w-4 h-4 text-red-700 mx-auto" />;
}