// Dashboard pe stats cards ke liye

import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Figures } from "./Figures";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: number;
    label: string;
    positive?: boolean;
  };
  color?: "blue" | "green" | "purple" | "orange" | "red";
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  color = "blue",
}: StatCardProps) {
  // color is accepted for compatibility; tiles share one accent so the row reads as one system
  void color;
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{title}</p>
          <p className="font-heading text-xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-2">
            <Figures value={value} />
          </p>
          {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
          {trend && (
            <p className={cn("text-xs font-medium mt-2", trend.positive ? "text-emerald-700" : "text-red-700")}>
              {trend.positive ? "↑" : "↓"} {trend.value}% <span className="text-slate-500 font-normal">{trend.label}</span>
            </p>
          )}
        </div>
        <div className="hidden sm:grid w-10 h-10 rounded-lg place-items-center bg-indigo-50 text-indigo-600 flex-shrink-0">
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
