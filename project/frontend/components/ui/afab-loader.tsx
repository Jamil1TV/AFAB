"use client";

import { cn } from "@/lib/utils";

interface AfabLoaderProps {
  className?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  text?: string;
}

const sizeClasses: Record<NonNullable<AfabLoaderProps["size"]>, string> = {
  xs: "h-4 w-4 border-[1.5px]",
  sm: "h-5 w-5 border-2",
  md: "h-7 w-7 border-2",
  lg: "h-9 w-9 border-2",
  xl: "h-12 w-12 border-[2.5px]",
};

/**
 * Ledger minimal hairline spinner.
 */
export function AfabLoader({ className, size = "md", text }: AfabLoaderProps) {
  return (
    <div
      role="status"
      aria-label={text || "Loading"}
      className={cn("flex flex-col items-center justify-center gap-3 select-none", className)}
    >
      <div
        aria-hidden="true"
        className={cn(
          "rounded-full border-border border-t-primary animate-spin",
          sizeClasses[size]
        )}
      />
      {text && (
        <p className="text-center text-xs font-medium text-muted-foreground">
          {text}
        </p>
      )}
    </div>
  );
}
