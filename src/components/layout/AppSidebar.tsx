"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronsUpDown,
  Lock,
  LogOut,
  Moon,
  Server,
  Settings,
  Sun,
  Unlock,
} from "lucide-react";
import { ROLE_LABELS } from "@shared/constants";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getUserInitials,
  type CurrentUser,
  type NavSectionDef,
} from "./nav-config";

interface AppSidebarProps {
  sections: NavSectionDef[];
  user: CurrentUser;
  collapsed: boolean;
  vaultUnlocked: boolean;
  mounted: boolean;
  resolvedTheme?: string;
  onToggleTheme: () => void;
  onLogout: () => void;
  isMobile?: boolean;
  onNavigate?: () => void;
}

const STORAGE_SECTIONS_KEY = "idi_sidebar_closed_sections";

export function SidebarNavContent({
  sections,
  collapsed,
  vaultUnlocked,
  onNavigate,
}: {
  sections: NavSectionDef[];
  collapsed: boolean;
  vaultUnlocked: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const [closedSections, setClosedSections] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SECTIONS_KEY);
      if (raw) {
        setClosedSections(JSON.parse(raw));
      }
    } catch {}
  }, []);

  const toggleSection = (id: string) => {
    setClosedSections((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(STORAGE_SECTIONS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  return (
    <nav className="no-scrollbar flex-1 px-2.5 py-3 space-y-3.5 overflow-y-auto">
      {sections.map((sec) => {
        const isClosed = !collapsed && Boolean(closedSections[sec.id]);
        const sectionAlerts = sec.items.reduce(
          (acc, it) => acc + (it.badge || 0),
          0
        );
        const hasActiveChild = sec.items.some((item) =>
          item.href === "/"
            ? pathname === "/"
            : pathname === item.href || pathname.startsWith(`${item.href}/`)
        );

        return (
          <div key={sec.id} className="space-y-0.5">
            {!collapsed ? (
              <button
                type="button"
                onClick={() => toggleSection(sec.id)}
                className="group flex w-full items-center justify-between rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80 hover:text-sidebar-foreground transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  {sec.title}
                  {isClosed && sectionAlerts > 0 && (
                    <span className="size-1.5 rounded-full bg-rose-500" />
                  )}
                  {isClosed && hasActiveChild && sectionAlerts === 0 && (
                    <span className="size-1.5 rounded-full bg-primary" />
                  )}
                </span>
                <ChevronDown
                  className={cn(
                    "size-3 text-muted-foreground/60 transition-transform duration-200 group-hover:text-sidebar-foreground",
                    isClosed && "-rotate-90"
                  )}
                />
              </button>
            ) : (
              <div className="my-1.5 mx-2 border-t border-sidebar-border/70" />
            )}

            {!isClosed && (
              <div className="space-y-0.5">
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname === item.href ||
                        pathname.startsWith(`${item.href}/`);

                  const linkEl = (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={true}
                      onClick={onNavigate}
                      className={cn(
                        "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-all duration-150",
                        collapsed && "justify-center px-0 h-9 w-9 mx-auto",
                        active
                          ? "bg-primary/12 dark:bg-primary/18 text-primary dark:text-foreground font-medium shadow-2xs ring-1 ring-primary/20"
                          : "text-sidebar-foreground/75 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
                      )}
                    >
                      {active && !collapsed && (
                        <span
                          aria-hidden
                          className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-primary"
                        />
                      )}
                      <Icon
                        className={cn(
                          "size-4 shrink-0 transition-colors",
                          active
                            ? "text-primary"
                            : "text-muted-foreground group-hover:text-sidebar-foreground"
                        )}
                      />
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.vaultLock ? (
                            vaultUnlocked ? (
                              <Unlock className="size-3.5 text-emerald-500 shrink-0" />
                            ) : (
                              <Lock className="size-3.5 text-muted-foreground/60 shrink-0" />
                            )
                          ) : (item.badge || 0) > 0 ? (
                            <span
                              className={cn(
                                "px-1.5 py-0.2 rounded-md text-[10px] font-semibold tabular-nums border",
                                item.badgeTone === "danger"
                                  ? "bg-rose-500/12 text-rose-600 border-rose-500/25 dark:text-rose-400"
                                  : "bg-amber-500/12 text-amber-600 border-amber-500/25 dark:text-amber-400"
                              )}
                            >
                              {item.badge}
                            </span>
                          ) : null}
                        </>
                      )}
                      {collapsed && (item.badge || 0) > 0 && (
                        <span
                          className={cn(
                            "absolute top-1.5 right-1.5 size-2 rounded-full ring-2 ring-sidebar",
                            item.badgeTone === "danger"
                              ? "bg-rose-500"
                              : "bg-amber-500"
                          )}
                        />
                      )}
                    </Link>
                  );

                  if (collapsed) {
                    return (
                      <Tooltip key={item.href}>
                        <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                        <TooltipContent
                          side="right"
                          className="flex items-center gap-2 font-medium"
                        >
                          <span>{item.label}</span>
                          {(item.badge || 0) > 0 && (
                            <span className="font-mono text-[10px] opacity-85">
                              ({item.badge})
                            </span>
                          )}
                        </TooltipContent>
                      </Tooltip>
                    );
                  }

                  return linkEl;
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function AppSidebar({
  sections,
  user,
  collapsed,
  vaultUnlocked,
  mounted,
  resolvedTheme,
  onToggleTheme,
  onLogout,
}: AppSidebarProps) {
  const router = useRouter();
  const initials = getUserInitials(user.name);

  return (
    <aside
      className={cn(
        "no-print hidden lg:flex lg:flex-col bg-sidebar text-sidebar-foreground shrink-0 transition-[width] duration-200 ease-out sticky top-0 h-screen select-none",
        collapsed ? "w-16" : "w-64"
      )}
    >
      {/* Brand Header */}
      <div
        className={cn(
          "h-15 flex items-center px-3.5 gap-2.5 shrink-0",
          collapsed && "justify-center px-0"
        )}
      >
        <Link
          href="/"
          className="group flex items-center gap-2.5 min-w-0"
          title="IDI-IT · Plataforma de Gestión TI"
        >
          <div className="size-8 rounded-xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground flex items-center justify-center shrink-0 shadow-sm ring-1 ring-primary/25 transition-transform duration-200 group-hover:scale-105">
            <Server className="size-4" />
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <p className="font-semibold text-sm tracking-tight text-sidebar-foreground truncate">
                  IDI-IT
                </p>
                <span className="rounded bg-primary/12 px-1.5 py-0.2 text-[10px] font-semibold text-primary">
                  ITSM
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground truncate">
                Control e Infraestructura
              </p>
            </div>
          )}
        </Link>
      </div>

      <SidebarNavContent
        sections={sections}
        collapsed={collapsed}
        vaultUnlocked={vaultUnlocked}
      />

      {/* User Footer */}
      <div className="p-2.5 shrink-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                "w-full flex items-center gap-2.5 rounded-xl border border-sidebar-border/80 bg-background/60 dark:bg-card/50 p-2 text-left hover:bg-sidebar-accent transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                collapsed && "justify-center p-1.5 border-transparent bg-transparent"
              )}
            >
              <div className="size-8 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                {initials}
              </div>
              {!collapsed && (
                <>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-sidebar-foreground truncate">
                      {user.name}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {ROLE_LABELS[user.role] || user.role}
                    </p>
                  </div>
                  <ChevronsUpDown className="size-3.5 text-muted-foreground shrink-0" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="text-xs font-semibold text-foreground truncate">
                {user.name}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {user.email}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {user.role === "ADMIN" && (
              <DropdownMenuItem onClick={() => router.push("/configuracion")}>
                <Settings className="size-3.5" />
                Configuración del sistema
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={onToggleTheme}>
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="size-3.5" />
              ) : (
                <Moon className="size-3.5" />
              )}
              Modo {mounted && resolvedTheme === "dark" ? "claro" : "oscuro"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onLogout}>
              <LogOut className="size-3.5" />
              Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
}
