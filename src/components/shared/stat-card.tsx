import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "success" | "warning" | "danger" | "info";
  href?: string;
  className?: string;
}

const toneIconStyles: Record<NonNullable<StatCardProps["tone"]>, string> = {
  default: "text-muted-foreground bg-muted/60 border-border",
  success: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  warning: "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20",
  danger: "text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20",
  info: "text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20",
};

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = "default",
  href,
  className,
}: StatCardProps) {
  const inner = (
    <Card
      className={cn(
        "p-4 transition-colors",
        href && "hover:bg-accent/40 hover:border-foreground/15 cursor-pointer",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-medium text-muted-foreground truncate">
            {label}
          </p>
          <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {value}
          </p>
          {subtext && (
            <div className="text-xs text-muted-foreground pt-0.5">{subtext}</div>
          )}
        </div>
        {Icon && (
          <div
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg border",
              toneIconStyles[tone]
            )}
          >
            <Icon className="size-4" />
          </div>
        )}
      </div>
    </Card>
  );

  if (href) {
    return <Link href={href}>{inner}</Link>;
  }
  return inner;
}
