import * as React from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

const toneStyles: Record<StatusTone, { badge: string; dot: string }> = {
  success: {
    badge:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
  warning: {
    badge:
      "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400",
    dot: "bg-amber-500",
  },
  danger: {
    badge:
      "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-400",
    dot: "bg-rose-500",
  },
  info: {
    badge:
      "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-400",
    dot: "bg-sky-500",
  },
  neutral: {
    badge:
      "border-border bg-muted/60 text-muted-foreground",
    dot: "bg-muted-foreground",
  },
};

export function StatusBadge({
  tone = "neutral",
  dot = true,
  pulse = false,
  className,
  children,
}: {
  tone?: StatusTone;
  dot?: boolean;
  pulse?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const styles = toneStyles[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        styles.badge,
        className
      )}
    >
      {dot && (
        <span
          className={cn(
            "size-1.5 rounded-full shrink-0",
            styles.dot,
            pulse && "animate-pulse"
          )}
        />
      )}
      {children}
    </span>
  );
}
