"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  UDISE_CATEGORIES,
  UdiseField,
  calculateUdiseCompliance,
  getComplianceColors,
} from "@/lib/udiseConfig";
import { Save, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

interface StudentFormTabsProps {
  student: Record<string, unknown>;
  onSave: (updates: Record<string, unknown>) => Promise<void>;
  issues?: Record<string, { level: "error" | "warning"; message: string }>; // from the server UDISE+ check
  isSaving?: boolean;
  readOnly?: boolean; // office staff: view only
}

export default function StudentFormTabs({
  student,
  onSave,
  issues = {},
  isSaving = false,
  readOnly = false,
}: StudentFormTabsProps) {
  const [activeTab, setActiveTab] = useState("basic");
  const [formData, setFormData] = useState<Record<string, unknown>>({});

  const categories = UDISE_CATEGORIES.filter((c) => c.id !== "documents");

  // Get current value (form data > student data > extras)
  function getValue(field: UdiseField): unknown {
    // Check form data first (unsaved changes)
    const formKey = field.source === "extras" ? `extras.${field.key}` : field.key;
    if (formKey in formData) return formData[formKey];

    if (field.source === "direct") {
      return student[field.key] ?? "";
    }
    const extras = (student.extras || {}) as Record<string, unknown>;
    return extras[field.key] ?? "";
  }

  // Update field value
  function updateField(field: UdiseField, value: unknown) {
    const key = field.source === "extras" ? `extras.${field.key}` : field.key;
    setFormData((prev) => ({ ...prev, [key]: value }));
  }

  // Get category compliance
  function getCategoryCompliance(catId: string) {
    // Merge current form data with student for accurate calculation
    const merged = { ...student };
    const mergedExtras = { ...((student.extras as Record<string, unknown>) || {}) };

    Object.entries(formData).forEach(([key, value]) => {
      if (key.startsWith("extras.")) {
        mergedExtras[key.replace("extras.", "")] = value;
      } else {
        merged[key] = value;
      }
    });
    merged.extras = mergedExtras;

    const result = calculateUdiseCompliance(merged);
    return result.categoryResults.find((c) => c.categoryId === catId && c.totalFields > 0);
  }

  // Save current section
  async function handleSaveSection() {
    const currentCat = categories.find((c) => c.id === activeTab);
    if (!currentCat) return;

    // Build updates object
    const directUpdates: Record<string, unknown> = {};
    const extrasUpdates: Record<string, unknown> = {};

    Object.entries(formData).forEach(([key, value]) => {
      if (key.startsWith("extras.")) {
        extrasUpdates[key.replace("extras.", "")] = value;
      } else {
        directUpdates[key] = value;
      }
    });

    const updates: Record<string, unknown> = { ...directUpdates };
    if (Object.keys(extrasUpdates).length > 0) {
      // Merge with existing extras
      updates.extras = {
        ...((student.extras as Record<string, unknown>) || {}),
        ...extrasUpdates,
      };
    }

    if (Object.keys(updates).length === 0) {
      toast.info("No changes to save");
      return;
    }

    try {
      await onSave(updates);
      setFormData({}); // Clear form data after save
      toast.success(`${currentCat.name} saved!`);
    } catch (err) {
      console.error(err);
    }
  }

  const currentCategory = categories.find((c) => c.id === activeTab);

  return (
    <div>
      {/* ─── TABS: fit the width and wrap, never scroll sideways ─── */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="flex flex-wrap gap-1 p-2 border-b border-slate-200 bg-slate-50" role="tablist">
          {categories.map((cat) => {
            const compliance = getCategoryCompliance(cat.id);
            const isActive = activeTab === cat.id;
            const colors = compliance
              ? getComplianceColors(
                  compliance.percentage >= 90
                    ? "complete"
                    : compliance.percentage >= 70
                    ? "good"
                    : compliance.percentage >= 40
                    ? "partial"
                    : "pending"
                )
              : null;

            return (
              <button
                key={cat.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(cat.id)}
                className={`flex-auto flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                }`}
              >
                <span>{cat.name}</span>
                {cat.fields.some((f) => issues[f.key]?.level === "error") && (
                  <span className="w-2 h-2 rounded-full bg-red-600" aria-label="has problems" />
                )}
                {compliance && colors && (
                  <span
                    className={`text-xs font-bold ${colors.text} bg-white px-1.5 py-0.5 rounded-full`}
                  >
                    {compliance.percentage}%
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ─── ACTIVE TAB CONTENT ─── */}
        {currentCategory && (
          <div className="p-5 md:p-6">
            {/* Category header */}
            <div className="mb-5">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {currentCategory.name}
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">
                    {currentCategory.description}
                  </p>
                </div>

                {(() => {
                  const compliance = getCategoryCompliance(currentCategory.id);
                  if (!compliance) return null;
                  const colors = getComplianceColors(
                    compliance.percentage >= 90
                      ? "complete"
                      : compliance.percentage >= 70
                      ? "good"
                      : compliance.percentage >= 40
                      ? "partial"
                      : "pending"
                  );
                  return (
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${colors.bg} ${colors.border} ${colors.text}`}>
                      {compliance.filledFields}/{compliance.totalFields} filled
                    </span>
                  );
                })()}
              </div>

              {/* Progress bar */}
              {(() => {
                const compliance = getCategoryCompliance(currentCategory.id);
                if (!compliance) return null;
                return (
                  <div className="mt-3">
                    <div className="w-full bg-slate-100 rounded-full h-1">
                      <div
                        className={`h-1 rounded-full transition-all ${
                          compliance.percentage >= 90
                            ? "bg-green-500"
                            : compliance.percentage >= 70
                            ? "bg-indigo-500"
                            : compliance.percentage >= 40
                            ? "bg-yellow-500"
                            : "bg-red-500"
                        }`}
                        style={{ width: `${compliance.percentage}%` }}
                      />
                    </div>
                    {compliance.missingFields.length > 0 && (
                      <p className="text-xs text-yellow-700 mt-2 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        Missing: {compliance.missingFields.slice(0, 3).join(", ")}
                        {compliance.missingFields.length > 3 &&
                          ` +${compliance.missingFields.length - 3} more`}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Form fields grid */}
            <fieldset disabled={readOnly} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-4">
              {currentCategory.fields.map((field) => (
                <FormField
                  key={field.key}
                  field={field}
                  value={getValue(field)}
                  onChange={(val) => updateField(field, val)}
                  problem={issues[field.key]}
                />
              ))}
            </fieldset>

            {/* Save button */}
            {!readOnly && <div className="mt-6 pt-4 border-t border-slate-200 flex justify-end">
              <button
                onClick={handleSaveSection}
                disabled={isSaving || Object.keys(formData).length === 0}
                className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold transition-colors"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Save {currentCategory.name}
                  </>
                )}
              </button>
            </div>}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── FORM FIELD COMPONENT ────────────────────────────────────

function FormField({
  field,
  value,
  onChange,
  problem,
}: {
  field: UdiseField;
  value: unknown;
  onChange: (value: unknown) => void;
  problem?: { level: "error" | "warning"; message: string };
}) {
  const border = problem?.level === "error" ? "border-red-500 bg-red-50" : problem ? "border-amber-400" : "border-slate-300";
  const commonClasses =
    `w-full px-4 py-2.5 bg-white border ${border} rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors`;

  return (
    <div>
      <label htmlFor={`f-${field.key}`} className="text-sm font-medium text-slate-700 mb-1.5 block">
        {field.label}
        {field.required && <span className="text-red-700 ml-1">*</span>}
      </label>

      {field.type === "select" && field.options ? (
        <select
          id={`f-${field.key}`}
          value={String(value || "")}
          onChange={(e) => onChange(e.target.value)}
          className={commonClasses}
        >
          <option value="">-- Select --</option>
          {field.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : field.type === "checkbox" ? (
        <div className="flex items-center">
          <button
            id={`f-${field.key}`}
            type="button"
            role="switch"
            aria-checked={!!value}
            onClick={() => onChange(!value)}
            className={`relative w-12 h-6 rounded-full transition-colors ${
              value ? "bg-indigo-600" : "bg-slate-200"
            }`}
          >
            <div
              className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-transform ${
                value ? "translate-x-6" : "translate-x-0.5"
              }`}
            />
          </button>
          <span className="ml-3 text-sm text-slate-500">
            {value ? "Yes" : "No"}
          </span>
        </div>
      ) : field.type === "textarea" ? (
        <textarea
          id={`f-${field.key}`}
          value={String(value || "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          rows={3}
          className={`${commonClasses} resize-none`}
        />
      ) : (
        <input
          id={`f-${field.key}`}
          type={field.type}
          value={String(value || "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          className={commonClasses}
        />
      )}
      {problem && (
        <p className={`text-xs mt-1 ${problem.level === "error" ? "text-red-700" : "text-amber-700"}`}>{problem.message}</p>
      )}
    </div>
  );
}