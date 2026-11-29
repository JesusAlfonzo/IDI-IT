"use client";

import React, { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { cn, getBreadcrumbsFromPath } from "@/lib/utils";
import { CommandMenu, type NavCommandItem } from "@/components/CommandMenu";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { AppTopbar } from "@/components/layout/AppTopbar";
import { MobileNavDrawer } from "@/components/layout/MobileNavDrawer";
import { PageTransition } from "@/components/layout/PageTransition";
import {
  buildNavSections,
  type AlertSummary,
  type CurrentUser,
} from "@/components/layout/nav-config";

export type { CurrentUser };

export function AppShell({
  user,
  children,
}: {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [fullWidth, setFullWidth] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [alerts, setAlerts] = useState<AlertSummary>({
    downAssets: 0,
    slaOverdue: 0,
    slaAtRisk: 0,
    todayMaintenances: 0,
    lowStockCount: 0,
    renewals30d: 0,
  });

  useEffect(() => {
    setMounted(true);
    try {
      if (localStorage.getItem("idi_sidebar_collapsed") === "1") {
        setCollapsed(true);
      }
      if (localStorage.getItem("idi_layout_width") === "boxed") {
        setFullWidth(false);
      }
    } catch {}
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("idi_sidebar_collapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const toggleFullWidth = () => {
    setFullWidth((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("idi_layout_width", next ? "fluid" : "boxed");
      } catch {}
      return next;
    });
  };

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "b" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        toggleCollapsed();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    let lastFetchedAt = 0;

    const loadAlerts = () => {
      lastFetchedAt = Date.now();
      fetch("/api/dashboard")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!active || !d?.kpis) return;
          setAlerts({
            downAssets: d.kpis.downAssets || 0,
            slaOverdue: d.kpis.slaOverdue || 0,
            slaAtRisk: d.kpis.slaAtRisk || 0,
            todayMaintenances: d.kpis.todayMaintenances || 0,
            lowStockCount: d.kpis.lowStockCount || 0,
            renewals30d: d.kpis.renewals30d || 0,
          });
        })
        .catch(() => {});

      if (user.role !== "VIEWER") {
        fetch("/api/vault/unlock")
          .then((r) => (r.ok ? r.json() : null))
          .then((v) => {
            if (active && v) setVaultUnlocked(Boolean(v.unlocked));
          })
          .catch(() => {});
      }
    };

    const onTick = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      loadAlerts();
    };

    const onVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastFetchedAt >= 15_000
      ) {
        loadAlerts();
      }
    };

    loadAlerts();
    const id = setInterval(onTick, 45_000);
    window.addEventListener("vault-state-change", loadAlerts);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      clearInterval(id);
      window.removeEventListener("vault-state-change", loadAlerts);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [user.role]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const sections = useMemo(
    () => buildNavSections(user.role, alerts),
    [user.role, alerts]
  );

  const flatNavItems: NavCommandItem[] = useMemo(
    () =>
      sections.flatMap((sec) =>
        sec.items.map((it) => ({
          href: it.href,
          label: it.label,
          section: sec.title,
          icon: it.icon,
        }))
      ),
    [sections]
  );

  const breadcrumbs = useMemo(
    () => getBreadcrumbsFromPath(pathname),
    [pathname]
  );

  return (
    <div className="inset-shell min-h-screen flex bg-sidebar text-foreground">
      <AppSidebar
        sections={sections}
        user={user}
        collapsed={collapsed}
        vaultUnlocked={vaultUnlocked}
        mounted={mounted}
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      <MobileNavDrawer
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        sections={sections}
        user={user}
        vaultUnlocked={vaultUnlocked}
        mounted={mounted}
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      {/* Modern Inset Surface Container */}
      <div className="flex-1 flex flex-col min-w-0 lg:py-2 lg:pr-2">
        <div className="inset-panel flex-1 flex flex-col min-w-0 bg-background lg:rounded-2xl lg:border lg:border-border/80 lg:shadow-xs">
          <AppTopbar
            user={user}
            breadcrumbs={breadcrumbs}
            collapsed={collapsed}
            onToggleCollapsed={toggleCollapsed}
            onOpenMobile={() => setMobileOpen(true)}
            onOpenCommand={() => setCommandOpen(true)}
            vaultUnlocked={vaultUnlocked}
            alerts={alerts}
            fullWidth={fullWidth}
            onToggleFullWidth={toggleFullWidth}
            mounted={mounted}
            resolvedTheme={resolvedTheme}
            onToggleTheme={toggleTheme}
          />

          <main
            className={cn(
              "flex-1 w-full p-4 sm:p-6 lg:p-8 2xl:px-10",
              !fullWidth && "max-w-[1440px] mx-auto"
            )}
          >
            <PageTransition>{children}</PageTransition>
          </main>
        </div>
      </div>

      <CommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        navItems={flatNavItems}
      />
    </div>
  );
}
