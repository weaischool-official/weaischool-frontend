// Dashboard pe stats cards ke liye

import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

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

const colorMap = {
  blue: "from-sky-500 to-blue-600",
  green: "from-emerald-500 to-teal-600",
  purple: "from-violet-500 to-purple-600",
  orange: "from-amber-400 to-orange-500",
  red: "from-rose-500 to-red-600",
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  color = "blue",
}: StatCardProps) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl p-5 text-white bg-gradient-to-br shadow-md", colorMap[color])}>
      <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-white/10" aria-hidden="true" />
      <div className="absolute -right-2 -bottom-10 w-24 h-24 rounded-full bg-white/10" aria-hidden="true" />
      <div className="relative flex items-start justify-between">
        <div className="flex-1">
          <p className="text-white/85 text-sm font-medium">{title}</p>
          <p className="text-3xl font-bold mt-2 tabular-nums">{value}</p>
          {subtitle && <p className="text-white/75 text-xs mt-1">{subtitle}</p>}
          {trend && (
            <div className="inline-flex items-center gap-1 mt-3 px-2 py-0.5 rounded-full text-xs font-medium bg-white/20">
              <span>{trend.positive ? "↑" : "↓"}</span>
              <span>{trend.value}%</span>
              <span className="text-white/80">{trend.label}</span>
            </div>
          )}
        </div>
        <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-white/20 ring-1 ring-white/25">
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
