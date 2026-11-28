export const ASSET_STATUSES = [
  { value: "OPERATIVO", label: "Operativo", color: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30" },
  { value: "EN_MANTENIMIENTO", label: "En Mantenimiento", color: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30" },
  { value: "EN_ALMACEN", label: "En Almacén", color: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/30" },
  { value: "DANADO", label: "Dañado", color: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30" },
  { value: "DADO_DE_BAJA", label: "Dado de Baja", color: "bg-zinc-500/10 text-zinc-700 border-zinc-500/20 dark:bg-zinc-500/15 dark:text-zinc-400 dark:border-zinc-500/30" },
] as const;

export const MAINTENANCE_STATUSES = [
  { value: "PROGRAMADO", label: "Programado", color: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/30" },
  { value: "EN_PROCESO", label: "En Proceso", color: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30" },
  { value: "COMPLETADO", label: "Completado", color: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30" },
] as const;

export const TICKET_PRIORITIES = [
  { value: "BAJA", label: "Baja", color: "bg-zinc-500/10 text-zinc-700 border-zinc-500/20 dark:bg-zinc-500/15 dark:text-zinc-400 dark:border-zinc-500/30" },
  { value: "MEDIA", label: "Media", color: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/30" },
  { value: "ALTA", label: "Alta", color: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30" },
  { value: "CRITICA", label: "Crítica", color: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30" },
] as const;

export const TICKET_STATUSES = [
  { value: "ABIERTO", label: "Abierto", color: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30" },
  { value: "EN_PROGRESO", label: "En Progreso", color: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30" },
  { value: "RESUELTO", label: "Resuelto", color: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30" },
  { value: "CERRADO", label: "Cerrado", color: "bg-zinc-500/10 text-zinc-700 border-zinc-500/20 dark:bg-zinc-500/15 dark:text-zinc-400 dark:border-zinc-500/30" },
] as const;

export function getStatusMeta(status: string) {
  return (
    ASSET_STATUSES.find((s) => s.value === status) || {
      value: status,
      label: status,
      color: "bg-slate-100 text-slate-700 border-slate-200",
    }
  );
}

export function formatDateES(value?: string | Date | null): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-ES", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function formatInputDate(value?: string | Date | null): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}
