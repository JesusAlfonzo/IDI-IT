"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  Monitor,
  Wrench,
  LifeBuoy,
  Users,
  FileText,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Server,
  Activity,
  BarChart3,
  Shield,
  Settings,
  Bell,
  KeySquare,
  FileSignature,
  Building2,
  Boxes,
  KeyRound,
  DollarSign,
  CalendarDays,
  Lock,
  Unlock,
  Network,
  Bot,
  BookOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Moon,
  ChevronRight,
  ChevronsUpDown,
  CheckCircle2,
  AlertTriangle,
  type LucideIcon,
} from "lucide-react";
import { ROLE_LABELS } from "@shared/constants";
import { cn, getBreadcrumbsFromPath } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
import { Separator } from "@/components/ui/separator";
import { CommandMenu, type NavCommandItem } from "@/components/CommandMenu";

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "TECH" | "VIEWER";
}

interface AlertSummary {
  downAssets: number;
  slaOverdue: number;
  slaAtRisk: number;
  todayMaintenances: number;
  lowStockCount: number;
  renewals30d: number;
}

interface NavItemDef {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  badgeTone?: "danger" | "warning";
  vaultLock?: boolean;
}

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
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
      const saved = localStorage.getItem("idi_sidebar_collapsed");
      if (saved === "1") setCollapsed(true);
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
    const loadAlerts = () => {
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

    loadAlerts();
    const id = setInterval(loadAlerts, 45_000);
    window.addEventListener("vault-state-change", loadAlerts);
    return () => {
      active = false;
      clearInterval(id);
      window.removeEventListener("vault-state-change", loadAlerts);
    };
  }, [pathname, user.role]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const sections: Array<{ title: string; items: NavItemDef[] }> = useMemo(
    () => [
      {
        title: "Operación",
        items: [
          { href: "/", label: "Panel General", icon: LayoutDashboard },
          { href: "/equipos", label: "Inventario TI", icon: Monitor },
          { href: "/agente", label: "Agente Windows", icon: Bot },
          {
            href: "/monitoreo",
            label: "Monitoreo en Vivo",
            icon: Activity,
            badge: alerts.downAssets,
            badgeTone: "danger",
          },
          { href: "/red", label: "Mapa de Red e IPAM", icon: Network },
          {
            href: "/tickets",
            label: "Tickets y Fallas",
            icon: LifeBuoy,
            badge: alerts.slaOverdue,
            badgeTone: "danger",
          },
          { href: "/mantenimientos", label: "Mantenimientos", icon: Wrench },
        ],
      },
      {
        title: "Recursos",
        items: [
          { href: "/conocimiento", label: "Base de Conocimiento", icon: BookOpen },
          { href: "/licencias", label: "Licencias", icon: KeySquare },
          { href: "/contratos", label: "Contratos", icon: FileSignature },
          { href: "/proveedores", label: "Proveedores", icon: Building2 },
          {
            href: "/stock",
            label: "Stock y Repuestos",
            icon: Boxes,
            badge: alerts.lowStockCount,
            badgeTone: "warning",
          },
          ...(user.role !== "VIEWER"
            ? [
                {
                  href: "/boveda",
                  label: "Bóveda de Claves",
                  icon: KeyRound,
                  vaultLock: true,
                },
              ]
            : []),
        ],
      },
      {
        title: "Análisis",
        items: [
          { href: "/metricas", label: "Métricas y SLA", icon: BarChart3 },
          ...(user.role !== "TECH"
            ? [{ href: "/costos", label: "Costos TI Anual", icon: DollarSign }]
            : []),
          {
            href: "/renovaciones",
            label: "Renovaciones",
            icon: CalendarDays,
            badge: alerts.renewals30d,
            badgeTone: "warning",
          },
          { href: "/reportes", label: "Reportes e Informes", icon: FileText },
        ],
      },
      {
        title: "Administración",
        items: [
          { href: "/personal", label: "Personal y Actas", icon: Users },
          ...(user.role === "ADMIN"
            ? [
                { href: "/auditoria", label: "Auditoría", icon: Shield },
                { href: "/configuracion", label: "Configuración", icon: Settings },
                { href: "/usuarios", label: "Usuarios", icon: ShieldCheck },
              ]
            : []),
        ],
      },
    ],
    [alerts, user.role]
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

  const totalBell =
    alerts.downAssets +
    alerts.slaOverdue +
    alerts.slaAtRisk +
    alerts.todayMaintenances +
    alerts.lowStockCount;

  const breadcrumbs = useMemo(
    () => getBreadcrumbsFromPath(pathname),
    [pathname]
  );

  const initials = user.name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const renderNav = (isCollapsed: boolean, onLinkClick?: () => void) => (
    <nav className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto">
      {sections.map((sec) => (
        <div key={sec.title} className="space-y-0.5">
          {!isCollapsed ? (
            <p className="px-2.5 pb-1 text-[11px] font-medium text-muted-foreground/80 tracking-tight">
              {sec.title}
            </p>
          ) : (
            <div className="my-1 mx-2 border-t border-sidebar-border/60" />
          )}

          {sec.items.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            const linkEl = (
              <Link
                key={item.href}
                href={item.href}
                onClick={onLinkClick}
                className={cn(
                  "group relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
                  isCollapsed && "justify-center px-0 h-9 w-9 mx-auto",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                )}
              >
                <Icon
                  className={cn(
                    "size-4 shrink-0 transition-colors",
                    active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"
                  )}
                />
                {!isCollapsed && (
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
                          "px-1.5 py-0.2 rounded text-[10px] font-medium tabular-nums border",
                          item.badgeTone === "danger"
                            ? "bg-rose-500/10 text-rose-600 border-rose-500/20 dark:text-rose-400"
                            : "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400"
                        )}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </>
                )}
                {isCollapsed && (item.badge || 0) > 0 && (
                  <span
                    className={cn(
                      "absolute top-1.5 right-1.5 size-1.5 rounded-full",
                      item.badgeTone === "danger" ? "bg-rose-500" : "bg-amber-500"
                    )}
                  />
                )}
              </Link>
            );

            if (isCollapsed) {
              return (
                <Tooltip key={item.href}>
                  <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                  <TooltipContent side="right" className="flex items-center gap-2">
                    <span>{item.label}</span>
                    {(item.badge || 0) > 0 && (
                      <span className="font-mono text-[10px] opacity-80">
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
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "no-print hidden lg:flex lg:flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border shrink-0 transition-[width] duration-200 sticky top-0 h-screen",
          collapsed ? "w-14" : "w-60"
        )}
      >
        <div
          className={cn(
            "h-14 border-b border-sidebar-border flex items-center px-3.5 gap-2.5 shrink-0",
            collapsed && "justify-center px-0"
          )}
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 min-w-0"
            title="IDI-IT"
          >
            <div className="size-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-2xs">
              <Server className="size-3.5" />
            </div>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <p className="font-semibold text-sm tracking-tight truncate">
                  IDI-IT
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  Gestión Tecnológica
                </p>
              </div>
            )}
          </Link>
        </div>

        {renderNav(collapsed)}

        {/* User Footer */}
        <div className="p-2 border-t border-sidebar-border shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className={cn(
                  "w-full flex items-center gap-2.5 rounded-md p-2 text-left hover:bg-sidebar-accent transition-colors cursor-pointer outline-none",
                  collapsed && "justify-center p-1.5"
                )}
              >
                <div className="size-7 rounded-md bg-muted border border-border flex items-center justify-center text-[11px] font-semibold text-foreground shrink-0">
                  {initials}
                </div>
                {!collapsed && (
                  <>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">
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
                <p className="text-xs font-medium text-foreground truncate">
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
                  Alertas y Respaldos
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
              >
                {mounted && resolvedTheme === "dark" ? (
                  <Sun className="size-3.5" />
                ) : (
                  <Moon className="size-3.5" />
                )}
                Modo {mounted && resolvedTheme === "dark" ? "claro" : "oscuro"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={handleLogout}>
                <LogOut className="size-3.5" />
                Cerrar sesión
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col z-10">
            <div className="h-14 px-4 border-b border-sidebar-border flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="size-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
                  <Server className="size-3.5" />
                </div>
                <span className="font-semibold text-sm">IDI-IT</span>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>
            {renderNav(false, () => setMobileOpen(false))}
            <div className="p-3 border-t border-sidebar-border">
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="w-full justify-start"
              >
                <LogOut className="size-3.5" />
                Cerrar sesión
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Topbar */}
        <header className="no-print h-14 border-b border-border bg-background/85 backdrop-blur-md sticky top-0 z-30 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden text-muted-foreground"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menú"
            >
              <Menu className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden lg:inline-flex text-muted-foreground"
              onClick={toggleCollapsed}
              title="Alternar barra lateral (Ctrl+B)"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </Button>

            <Separator orientation="vertical" className="h-4 mx-1 hidden sm:block" />

            <nav
              aria-label="Ruta de navegación"
              className="hidden sm:flex items-center gap-1.5 text-xs min-w-0 overflow-hidden"
            >
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && (
                    <ChevronRight className="size-3.5 text-muted-foreground/60 shrink-0" />
                  )}
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="text-muted-foreground hover:text-foreground transition-colors truncate"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-foreground truncate">
                      {crumb.label}
                    </span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex items-center gap-2 h-8 rounded-md border border-input bg-muted/40 hover:bg-accent/60 px-2.5 text-xs text-muted-foreground transition-colors cursor-pointer"
            >
              <Search className="size-3.5 shrink-0" />
              <span className="hidden md:inline pr-4">Buscar en IDI-IT...</span>
              <kbd className="hidden sm:inline-flex h-5 items-center gap-0.5 rounded border border-border bg-background px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
                Ctrl K
              </kbd>
            </button>

            {user.role !== "VIEWER" && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/boveda"
                    className={cn(
                      "hidden sm:inline-flex items-center gap-1.5 h-8 rounded-md border px-2.5 text-xs font-medium transition-colors",
                      vaultUnlocked
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {vaultUnlocked ? (
                      <Unlock className="size-3.5" />
                    ) : (
                      <Lock className="size-3.5" />
                    )}
                    <span className="hidden xl:inline">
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

            {/* Alerts Popover */}
            <Popover open={bellOpen} onOpenChange={setBellOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="relative text-muted-foreground"
                  aria-label="Alertas activas"
                >
                  <Bell className="size-4" />
                  {totalBell > 0 && (
                    <span className="absolute top-1 right-1 size-2 rounded-full bg-rose-500 ring-2 ring-background" />
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-0">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <p className="text-xs font-semibold">Alertas Operativas</p>
                  {totalBell > 0 && (
                    <span className="text-[11px] font-mono text-muted-foreground">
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
                          className="flex items-center justify-between rounded-md px-3 py-2 hover:bg-accent transition-colors"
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
                          className="flex items-center justify-between rounded-md px-3 py-2 hover:bg-accent transition-colors"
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
                          className="flex items-center justify-between rounded-md px-3 py-2 hover:bg-accent transition-colors"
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
                          className="flex items-center justify-between rounded-md px-3 py-2 hover:bg-accent transition-colors"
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
                          className="flex items-center justify-between rounded-md px-3 py-2 hover:bg-accent transition-colors"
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
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              className="text-muted-foreground"
              title="Alternar tema claro / oscuro"
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="size-4" />
              ) : (
                <Moon className="size-4" />
              )}
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      <CommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        navItems={flatNavItems}
      />
    </div>
  );
}
