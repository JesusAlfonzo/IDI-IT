import * as React from "react";
import Link from "next/link";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  badge?: React.ReactNode;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  backHref,
  backLabel = "Volver",
  badge,
  icon: Icon,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between pb-1",
        className
      )}
    >
      <div className="space-y-1 min-w-0">
        {backHref && (
          <div className="mb-1">
            <Button
              variant="ghost"
              size="xs"
              asChild
              className="-ml-2 text-muted-foreground hover:text-foreground"
            >
              <Link href={backHref}>
                <ArrowLeft className="size-3.5" />
                {backLabel}
              </Link>
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          {Icon && (
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20 shrink-0">
              <Icon className="size-4" />
            </div>
          )}
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="text-sm text-muted-foreground max-w-4xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 sm:pt-0.5">
          {actions}
        </div>
      )}
    </div>
  );
}
