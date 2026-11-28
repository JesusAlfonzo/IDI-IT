import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Boxes,
  Building2,
  CalendarDays,
  DollarSign,
  FileSignature,
  FileText,
  KeyRound,
  KeySquare,
  LayoutDashboard,
  LifeBuoy,
  Monitor,
  Network,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type UserRole = "ADMIN" | "TECH" | "VIEWER";

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface AlertSummary {
  downAssets: number;
  slaOverdue: number;
  slaAtRisk: number;
  todayMaintenances: number;
  lowStockCount: number;
  renewals30d: number;
}

export interface NavItemDef {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  badgeTone?: "danger" | "warning";
  vaultLock?: boolean;
}

export interface NavSectionDef {
  id: string;
  title: string;
  items: NavItemDef[];
}

export function buildNavSections(
  role: UserRole,
  alerts: AlertSummary
): NavSectionDef[] {
  return [
    {
      id: "operacion",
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
      id: "recursos",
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
        ...(role !== "VIEWER"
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
      id: "analisis",
      title: "Análisis",
      items: [
        { href: "/metricas", label: "Métricas y SLA", icon: BarChart3 },
        ...(role !== "TECH"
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
      id: "administracion",
      title: "Administración",
      items: [
        { href: "/personal", label: "Personal y Actas", icon: Users },
        ...(role === "ADMIN"
          ? [
              { href: "/auditoria", label: "Auditoría", icon: Shield },
              { href: "/configuracion", label: "Configuración", icon: Settings },
              { href: "/usuarios", label: "Usuarios", icon: ShieldCheck },
            ]
          : []),
      ],
    },
  ];
}

export function getUserInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
