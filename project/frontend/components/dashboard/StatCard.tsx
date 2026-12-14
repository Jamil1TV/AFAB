import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatTone =
  | "neutral"
  | "primary"
  | "success"
  | "danger"
  | "warning"
  | "info";

const toneIcon: Record<StatTone, string> = {
  neutral: "bg-surface-subtle text-muted-foreground border-border",
  primary: "bg-primary-soft text-primary-text border-primary/20",
  success: "bg-positive-soft text-positive border-positive/20",
  danger: "bg-negative-soft text-negative border-negative/20",
  warning: "bg-warning-soft text-warning border-warning/20",
  info: "bg-accent-2-soft text-accent-2 border-accent-2/20",
};

interface StatCardProps {
  title: ReactNode;
  value: ReactNode;
  icon?: LucideIcon;
  tone?: StatTone;
  /** Small caption under the value (e.g. "vs last month"). */
  hint?: ReactNode;
  /** Optional element in the top-right corner (badge, sparkline...). */
  trailing?: ReactNode;
  embedded?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * AFAB StatCard — sparkline-free sibling of KpiCard for Reports, Customers, and FX metrics.
 */
export function StatCard({
  title,
  value,
  icon: Icon,
  tone = "neutral",
  hint,
  trailing,
  embedded = false,
  className,
  children,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "group relative min-w-0 p-5",
        !embedded && "afab-card afab-card-hover",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {Icon && (
            <div
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors",
                toneIcon[tone]
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
          <span className="truncate text-xs font-medium text-muted-foreground">
            {title}
          </span>
        </div>
        {trailing}
      </div>
      <div className="mt-3">
        <div className="text-2xl font-semibold tracking-tight text-foreground">
          {value}
        </div>
        {hint && (
          <div className="mt-1.5 text-xs text-muted-foreground">{hint}</div>
        )}
      </div>
      {children}
    </div>
  );
}
