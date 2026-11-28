"use client";

import React, { useEffect } from "react";
import { LogOut, Moon, Server, Sun, X } from "lucide-react";
import { ROLE_LABELS } from "@shared/constants";
import { Button } from "@/components/ui/button";
import { SidebarNavContent } from "./AppSidebar";
import {
  getUserInitials,
  type CurrentUser,
  type NavSectionDef,
} from "./nav-config";

interface MobileNavDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: NavSectionDef[];
  user: CurrentUser;
  vaultUnlocked: boolean;
  mounted: boolean;
  resolvedTheme?: string;
  onToggleTheme: () => void;
  onLogout: () => void;
}

export function MobileNavDrawer({
  open,
  onOpenChange,
  sections,
  user,
  vaultUnlocked,
  mounted,
  resolvedTheme,
  onToggleTheme,
  onLogout,
}: MobileNavDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [open, onOpenChange]);

  if (!open) return null;

  const initials = getUserInitials(user.name);

  return (
    <div
      className="no-print fixed inset-0 z-50 lg:hidden flex"
      role="dialog"
      aria-modal="true"
      aria-label="Menú de navegación"
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px] animate-in fade-in-0 duration-200"
        onClick={() => onOpenChange(false)}
      />
      <aside className="relative w-72 max-w-[85vw] bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col z-10 shadow-2xl animate-in slide-in-from-left duration-200">
        <div className="h-14 px-4 border-b border-sidebar-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground flex items-center justify-center shadow-xs">
              <Server className="size-4" />
            </div>
            <div className="leading-tight">
              <p className="font-semibold text-sm">IDI-IT</p>
              <p className="text-[11px] text-muted-foreground">
                Control e Infraestructura
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onOpenChange(false)}
            aria-label="Cerrar menú"
          >
            <X className="size-4" />
          </Button>
        </div>

        <SidebarNavContent
          sections={sections}
          collapsed={false}
          vaultUnlocked={vaultUnlocked}
          onNavigate={() => onOpenChange(false)}
        />

        <div className="p-3 border-t border-sidebar-border space-y-2.5 shrink-0 bg-background/40">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{user.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {ROLE_LABELS[user.role] || user.role}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={onToggleTheme}
              title="Alternar tema"
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="size-3.5" />
              ) : (
                <Moon className="size-3.5" />
              )}
            </Button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onLogout}
            className="w-full justify-center text-rose-600 dark:text-rose-400 hover:text-rose-600"
          >
            <LogOut className="size-3.5" />
            Cerrar sesión
          </Button>
        </div>
      </aside>
    </div>
  );
}
