import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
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
  default: "text-primary bg-primary/10 border-primary/20",
  success: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  warning: "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20",
  danger: "text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20",
  info: "text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20",
};

const toneAccentBar: Record<NonNullable<StatCardProps["tone"]>, string> = {
  default: "from-primary/70 via-primary/25 to-transparent",
  success: "from-emerald-500/75 via-emerald-500/25 to-transparent",
  warning: "from-amber-500/75 via-amber-500/25 to-transparent",
  danger: "from-rose-500/80 via-rose-500/25 to-transparent",
  info: "from-sky-500/75 via-sky-500/25 to-transparent",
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
        "group relative overflow-hidden p-4 sm:p-5 transition-all duration-200",
        href && "card-interactive cursor-pointer",
        className
      )}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r",
          toneAccentBar[tone]
        )}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-xs font-medium text-muted-foreground truncate">
              {label}
            </p>
            {href && (
              <ArrowUpRight className="size-3.5 text-muted-foreground/50 opacity-0 -translate-y-0.5 translate-x-0.5 group-hover:opacity-100 group-hover:translate-y-0 group-hover:translate-x-0 transition-all shrink-0" />
            )}
          </div>
          <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {value}
          </p>
          {subtext && (
            <div className="text-xs text-muted-foreground pt-0.5 leading-relaxed">
              {subtext}
            </div>
          )}
        </div>
        {Icon && (
          <div
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105",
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
    return (
      <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
        {inner}
      </Link>
    );
  }
  return inner;
}
