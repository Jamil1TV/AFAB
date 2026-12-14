"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export type PeriodType = "WEEKLY" | "MONTHLY" | "YEARLY";

interface PeriodSelectorProps {
  value: PeriodType;
  onChange: (period: PeriodType) => void;
  className?: string;
}

const PERIOD_KEYS: PeriodType[] = ["WEEKLY", "MONTHLY", "YEARLY"];

export function PeriodSelector({
  value,
  onChange,
  className = "",
}: PeriodSelectorProps) {
  const t = useTranslations("Common.periods");

  return (
    <div role="tablist" className={cn("afab-segmented", className)}>
      {PERIOD_KEYS.map((p) => {
        const isSelected = value === p;
        const label = t(p.toLowerCase() as "weekly" | "monthly" | "yearly");

        return (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onChange(p)}
            className={cn("afab-segment", isSelected && "afab-segment-active")}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
