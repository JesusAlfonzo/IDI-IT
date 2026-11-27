import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

const ROUTE_LABELS: Record<string, string> = {
  equipos: "Inventario de Equipos",
  agente: "Agente Windows",
  monitoreo: "Monitoreo en Vivo",
  red: "Mapa de Red e IPAM",
  tickets: "Soporte y Tickets",
  mantenimientos: "Mantenimientos",
  conocimiento: "Base de Conocimiento",
  licencias: "Licencias de Software",
  contratos: "Contratos y Enlaces",
  proveedores: "Proveedores",
  stock: "Almacén y Stock",
  boveda: "Bóveda de Claves",
  metricas: "Métricas y SLA",
  costos: "Costos Anuales TI",
  renovaciones: "Calendario de Renovaciones",
  reportes: "Reportes e Informes",
  personal: "Personal y Asignaciones",
  actas: "Acta de Entrega",
  auditoria: "Auditoría",
  configuracion: "Alertas y Respaldos",
  usuarios: "Usuarios del Sistema",
};

export function getBreadcrumbsFromPath(pathname: string): BreadcrumbItem[] {
  if (!pathname || pathname === "/") {
    return [{ label: "Panel General" }];
  }

  const segments = pathname.split("/").filter(Boolean);
  const crumbs: BreadcrumbItem[] = [{ label: "Inicio", href: "/" }];

  segments.forEach((seg, idx) => {
    const href = "/" + segments.slice(0, idx + 1).join("/");
    const isLast = idx === segments.length - 1;

    if (ROUTE_LABELS[seg]) {
      crumbs.push({
        label: ROUTE_LABELS[seg],
        href: isLast ? undefined : href,
      });
    } else if (/^\d+$/.test(seg)) {
      crumbs.push({
        label: `Detalle #${seg}`,
        href: isLast ? undefined : href,
      });
    } else {
      crumbs.push({
        label: decodeURIComponent(seg),
        href: isLast ? undefined : href,
      });
    }
  });

  return crumbs;
}
