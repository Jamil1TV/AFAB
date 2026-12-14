"use client";

import { useMemo } from "react";
import { LucideIcon, MessageSquareText } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  title: string;
  value: string;
  change: string;
  isPositive: boolean;
  icon: LucideIcon;
  data: number[];
  onAskAi?: () => void;
  embedded?: boolean;
  className?: string;
}

export function KpiCard({
  title,
  value,
  change,
  isPositive,
  icon: Icon,
  data,
  onAskAi,
  embedded = false,
  className,
}: KpiCardProps) {
  const tKpi = useTranslations("Dashboard.kpi");

  const isZero = !data || data.length === 0 || data.every((val) => val === 0);

  const { pathD, strokeColor } = useMemo(() => {
    const stroke = isZero
      ? "var(--neutral)"
      : isPositive
        ? "var(--positive)"
        : "var(--negative)";

    let raw = data && data.length > 0 ? [...data] : [0, 0, 0, 0, 0, 0];
    raw = raw.map((v) => (typeof v === "number" && !isNaN(v) ? v : 0));

    let points: number[];
    if (raw.length === 1) {
      const v = raw[0];
      points = [v * 0.2, v * 0.55, v * 0.85, v];
    } else if (raw.length === 2) {
      points = [
        raw[0],
        (raw[0] * 2 + raw[1]) / 3,
        (raw[0] + raw[1] * 2) / 3,
        raw[1],
      ];
    } else {
      points = raw;
    }

    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min || (max !== 0 ? Math.abs(max) : 1);

    const width = 100;
    const height = 36;
    const padding = 4;
    const usableHeight = height - padding * 2;

    const coords = points.map((val, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const normalized = (val - min) / range;
      const y = height - padding - normalized * usableHeight;
      return { x, y: isNaN(y) ? height / 2 : y };
    });

    let path = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[Math.max(0, i - 1)];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[Math.min(coords.length - 1, i + 2)];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      path += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
    }

    return { pathD: path, strokeColor: stroke };
  }, [data, isPositive, isZero]);

  const trimmedChange = (change || "0.0%").trim();
  const hasArrow =
    trimmedChange.startsWith("▲") ||
    trimmedChange.startsWith("▼") ||
    trimmedChange.startsWith("—");
  const formattedDelta = hasArrow
    ? trimmedChange
    : isZero
      ? `— ${trimmedChange}`
      : isPositive
        ? `▲ ${trimmedChange}`
        : `▼ ${trimmedChange}`;

  return (
    <div
      className={cn(
        "group relative min-w-0 p-5",
        !embedded &&
          "rounded-xl border border-border bg-surface transition-colors hover:border-border-strong",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon
            className="h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="truncate text-xs font-medium text-muted-foreground">
            {title}
          </span>
        </div>

        {onAskAi && (
          <button
            type="button"
            onClick={onAskAi}
            title="Ask Copilot about this metric"
            aria-label={`Ask Copilot about ${title}`}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-accent-2 opacity-70 transition-colors hover:bg-accent-2-soft hover:opacity-100 focus:opacity-100"
          >
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-3">
        <h3 className="select-all text-2xl font-semibold tracking-tight text-foreground">
          <bdi dir="ltr">{value}</bdi>
        </h3>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "inline-flex items-center rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold",
              isZero
                ? "bg-neutral-soft text-neutral"
                : isPositive
                  ? "bg-positive-soft text-positive"
                  : "bg-negative-soft text-negative"
            )}
          >
            <bdi dir="ltr">{formattedDelta}</bdi>
          </span>
          <span className="text-xs text-muted-foreground">
            {tKpi("vsLastMonth")}
          </span>
        </div>

        <div className="h-6 w-14 shrink-0" aria-hidden="true">
          <svg
            viewBox="0 0 100 36"
            className="h-full w-full overflow-visible"
            preserveAspectRatio="none"
          >
            <path
              d={pathD}
              fill="none"
              stroke={strokeColor}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={isZero ? "3 3" : undefined}
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
