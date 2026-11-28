"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Boxes,
  CheckCircle2,
  ChevronRight,
  LifeBuoy,
  Lock,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Unlock,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import { QuickCreateMenu } from "./QuickCreateMenu";
import type { AlertSummary, CurrentUser } from "./nav-config";

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface AppTopbarProps {
  user: CurrentUser;
  breadcrumbs: BreadcrumbItem[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenMobile: () => void;
  onOpenCommand: () => void;
  vaultUnlocked: boolean;
  alerts: AlertSummary;
  fullWidth: boolean;
  onToggleFullWidth: () => void;
  mounted: boolean;
  resolvedTheme?: string;
  onToggleTheme: () => void;
}

export function AppTopbar({
  user,
  breadcrumbs,
  collapsed,
  onToggleCollapsed,
  onOpenMobile,
  onOpenCommand,
  vaultUnlocked,
  alerts,
  fullWidth,
  onToggleFullWidth,
  mounted,
  resolvedTheme,
  onToggleTheme,
}: AppTopbarProps) {
  const [bellOpen, setBellOpen] = useState(false);

  const totalBell =
    alerts.downAssets +
    alerts.slaOverdue +
    alerts.slaAtRisk +
    alerts.todayMaintenances +
    alerts.lowStockCount;

  return (
    <header className="no-print h-14 border-b border-border/80 bg-background/85 backdrop-blur-md sticky top-0 z-30 px-3.5 sm:px-6 lg:px-8 lg:rounded-t-2xl flex items-center justify-between gap-3">
      {/* Left: Sidebar Toggle + Breadcrumbs */}
      <div className="flex items-center gap-2 min-w-0">
        <Button
          variant="ghost"
          size="icon-sm"
          className="lg:hidden text-muted-foreground"
          onClick={onOpenMobile}
          aria-label="Abrir menú"
        >
          <Menu className="size-4" />
        </Button>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden lg:inline-flex text-muted-foreground hover:text-foreground"
              onClick={onToggleCollapsed}
              aria-label="Alternar barra lateral"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {collapsed ? "Expandir menú" : "Colapsar menú"} (Ctrl+B)
          </TooltipContent>
        </Tooltip>

        <Separator orientation="vertical" className="h-4 mx-0.5 hidden sm:block" />

        <nav
          aria-label="Ruta de navegación"
          className="flex items-center gap-1.5 text-xs min-w-0 overflow-hidden"
        >
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={idx}>
                {idx > 0 && (
                  <ChevronRight className="size-3.5 text-muted-foreground/50 shrink-0 hidden sm:block" />
                )}
                {crumb.href && !isLast ? (
                  <Link
                    href={crumb.href}
                    className="hidden sm:inline text-muted-foreground hover:text-foreground transition-colors truncate"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="font-semibold text-foreground truncate text-xs sm:text-[13px]">
                    {crumb.label}
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {/* Center: Prominent Command Search */}
      <div className="hidden md:flex flex-1 max-w-md mx-2">
        <button
          type="button"
          onClick={onOpenCommand}
          className="group flex w-full items-center justify-between gap-2 h-8.5 rounded-xl border border-border/90 bg-muted/45 hover:bg-muted/80 hover:border-primary/30 px-3 text-xs text-muted-foreground transition-all cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
            <span className="truncate">
              Buscar equipos, tickets, IPs, credenciales...
            </span>
          </span>
          <kbd className="inline-flex h-5 items-center gap-0.5 rounded-md border border-border bg-background px-1.5 font-mono text-[10px] font-medium text-muted-foreground shrink-0">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden text-muted-foreground"
          onClick={onOpenCommand}
          aria-label="Buscar en IDI-IT"
        >
          <Search className="size-4" />
        </Button>

        <QuickCreateMenu role={user.role} />

        {user.role !== "VIEWER" && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href="/boveda"
                className={cn(
                  "hidden sm:inline-flex items-center gap-1.5 h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                  vaultUnlocked
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )}
              >
                {vaultUnlocked ? (
                  <Unlock className="size-3.5" />
                ) : (
                  <Lock className="size-3.5" />
                )}
                <span className="hidden 2xl:inline">
                  {vaultUnlocked ? "Bóveda activa" : "Bóveda"}
                </span>
              </Link>
            </TooltipTrigger>
            <TooltipContent>
              {vaultUnlocked
                ? "Bóveda de claves desbloqueada temporalmente"
                : "Bóveda de claves bloqueada"}
            </TooltipContent>
          </Tooltip>
        )}

        {/* Width Mode Toggle (Full Width 100% default vs Centered) */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onToggleFullWidth}
              className="hidden xl:inline-flex text-muted-foreground hover:text-foreground"
              aria-label="Alternar ancho de vista"
            >
              {fullWidth ? (
                <Minimize2 className="size-3.5" />
              ) : (
                <Maximize2 className="size-3.5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {fullWidth
              ? "Vista actual: Ancho completo (clic para centrar)"
              : "Vista actual: Centrada (clic para expandir al 100%)"}
          </TooltipContent>
        </Tooltip>

        {/* Alerts Popover */}
        <Popover open={bellOpen} onOpenChange={setBellOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative text-muted-foreground hover:text-foreground"
              aria-label="Alertas activas"
            >
              <Bell className="size-4" />
              {totalBell > 0 && (
                <span className="absolute top-1 right-1 flex size-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex rounded-full size-2 bg-rose-500 ring-2 ring-background" />
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-0">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <p className="text-xs font-semibold">Alertas Operativas</p>
              {totalBell > 0 && (
                <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-mono font-medium text-rose-600 dark:text-rose-400">
                  {totalBell} activa(s)
                </span>
              )}
            </div>
            <div className="p-2 space-y-1 text-xs">
              {totalBell === 0 ? (
                <div className="flex items-center gap-2.5 px-3 py-5 text-muted-foreground justify-center">
                  <CheckCircle2 className="size-4 text-emerald-500" />
                  <span>Todos los servicios en orden</span>
                </div>
              ) : (
                <>
                  {alerts.downAssets > 0 && (
                    <Link
                      href="/monitoreo"
                      onClick={() => setBellOpen(false)}
                      className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-accent transition-colors"
                    >
                      <span className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium">
                        <AlertTriangle className="size-3.5" />
                        Equipos caídos en red
                      </span>
                      <span className="font-mono font-semibold">
                        {alerts.downAssets}
                      </span>
                    </Link>
                  )}
                  {alerts.slaOverdue > 0 && (
                    <Link
                      href="/tickets"
                      onClick={() => setBellOpen(false)}
                      className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-accent transition-colors"
                    >
                      <span className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium">
                        <LifeBuoy className="size-3.5" />
                        Tickets con SLA vencido
                      </span>
                      <span className="font-mono font-semibold">
                        {alerts.slaOverdue}
                      </span>
                    </Link>
                  )}
                  {alerts.slaAtRisk > 0 && (
                    <Link
                      href="/tickets"
                      onClick={() => setBellOpen(false)}
                      className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-accent transition-colors"
                    >
                      <span className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-medium">
                        <LifeBuoy className="size-3.5" />
                        Tickets con SLA por vencer
                      </span>
                      <span className="font-mono font-semibold">
                        {alerts.slaAtRisk}
                      </span>
                    </Link>
                  )}
                  {alerts.lowStockCount > 0 && (
                    <Link
                      href="/stock"
                      onClick={() => setBellOpen(false)}
                      className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-accent transition-colors"
                    >
                      <span className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-medium">
                        <Boxes className="size-3.5" />
                        Artículos con stock mínimo
                      </span>
                      <span className="font-mono font-semibold">
                        {alerts.lowStockCount}
                      </span>
                    </Link>
                  )}
                  {alerts.todayMaintenances > 0 && (
                    <Link
                      href="/mantenimientos"
                      onClick={() => setBellOpen(false)}
                      className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-accent transition-colors"
                    >
                      <span className="flex items-center gap-2 text-sky-600 dark:text-sky-400 font-medium">
                        <Wrench className="size-3.5" />
                        Mantenimientos para hoy
                      </span>
                      <span className="font-mono font-semibold">
                        {alerts.todayMaintenances}
                      </span>
                    </Link>
                  )}
                </>
              )}
            </div>
          </PopoverContent>
        </Popover>

        {/* Theme Switcher */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onToggleTheme}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Alternar tema"
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="size-4" />
              ) : (
                <Moon className="size-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Cambiar a modo {mounted && resolvedTheme === "dark" ? "claro" : "oscuro"}
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
