"use client";

import React, { useEffect, useRef, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Plus,
  Download,
  CheckCircle2,
  Wrench,
  Play,
  RotateCcw,
  Repeat,
  ListChecks,
  Trash2,
} from "lucide-react";
import {
  MAINTENANCE_TYPES,
  MAINTENANCE_STATUSES,
  formatDateES,
} from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { CardListSkeleton } from "@/components/shared/loading-skeleton";
import { PaginationBar } from "@/components/shared/pagination-bar";
import type { PaginationMeta } from "@/shared/schemas/pagination";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ChecklistItem {
  label: string;
  done: boolean;
}

interface PreventiveTemplateOption {
  label: string;
  recurrenceDays: number;
  description: string;
  checklist: string[];
}

const PREVENTIVE_TEMPLATE_OPTIONS: Record<string, PreventiveTemplateOption> = {
  LAPTOP_PC: {
    label: "Laptop / PC de escritorio (Semestral - 180d)",
    recurrenceDays: 180,
    description:
      "Mantenimiento preventivo integral de estación de trabajo: limpieza térmica, revisión de almacenamiento, parches y antivirus.",
    checklist: [
      "Limpieza física interna de ventiladores y disipador",
      "Reemplazo o verificación de pasta térmica",
      "Verificación de salud de disco (SMART) y espacio libre",
      "Instalación de actualizaciones críticas de sistema operativo",
      "Verificación de agente antivirus / EDR activo y firmas al día",
    ],
  },
  SERVIDOR: {
    label: "Servidor físico / virtual (Trimestral - 90d)",
    recurrenceDays: 90,
    description:
      "Revisión preventiva trimestral de servidor: arreglo RAID, SMART, logs de eventos, respaldos, parches de seguridad y UPS.",
    checklist: [
      "Verificar estado de arreglo RAID y salud SMART de discos",
      "Revisar logs críticos del sistema e hipervisor",
      "Validar ejecución e integridad de respaldos recientes",
      "Aplicar parches críticos de seguridad y firmware programado",
      "Comprobar redundancia eléctrica y enlace con UPS",
    ],
  },
  RED_SWITCH: {
    label: "Switch / Router / Wi-Fi (Semestral - 180d)",
    recurrenceDays: 180,
    description:
      "Mantenimiento preventivo de equipo de red: respaldo de configuración, revisión de firmware, errores en puertos y ventilación.",
    checklist: [
      "Exportar y resguardar respaldo actualizado de configuración",
      "Revisar versión de firmware y vulnerabilidades conocidas",
      "Inspeccionar contadores de errores CRC y estado de puertos",
      "Limpiar rejillas de ventilación y ordenar cableado de patch panel",
    ],
  },
  IMPRESORA: {
    label: "Impresora / Multifuncional (Trimestral - 90d)",
    recurrenceDays: 90,
    description:
      "Mantenimiento preventivo de equipo de impresión: limpieza de rodillos, revisión de fusor/cabezales y lectura de contadores.",
    checklist: [
      "Limpieza de rodillos de arrastre y bandejas de papel",
      "Inspección de unidad fusora / cabezales y calidad de impresión",
      "Retiro de residuos de tóner o tinta acumulada",
      "Registro de contador de páginas y nivel de consumibles",
    ],
  },
  UPS_ENERGIA: {
    label: "UPS / Respaldo eléctrico (Trimestral - 90d)",
    recurrenceDays: 90,
    description:
      "Inspección preventiva de respaldo eléctrico: prueba controlada de baterías, voltajes de entrada/salida y ajuste de bornes.",
    checklist: [
      "Ejecutar autoprueba controlada de descarga de baterías",
      "Medir voltajes de entrada, salida y porcentaje de carga",
      "Inspeccionar estado físico de baterías (temperatura / sulfatación)",
      "Verificar apriete de bornes y alarmas sonoras/visuales",
    ],
  },
};

const RECURRENCE_OPTIONS = [
  { value: "", label: "Sin recurrencia" },
  { value: "30", label: "Mensual (30 días)" },
  { value: "90", label: "Trimestral (90 días)" },
  { value: "180", label: "Semestral (180 días)" },
  { value: "365", label: "Anual (365 días)" },
] as const;

function addDaysIso(baseDateIso: string, days: number): string {
  if (!baseDateIso || !days || days <= 0) return "";
  const dt = new Date(`${baseDateIso}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return "";
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

interface MaintenanceRow {
  id: number;
  type: string;
  status: string;
  scheduledDate: string;
  completedDate: string | null;
  nextDueDate: string | null;
  recurrenceDays: number | null;
  checklist: ChecklistItem[] | null;
  description: string;
  partsReplaced: string | null;
  cost: string | null;
  currency?: string;
  asset: { id: number; assetCode: string; name: string; serialNumber: string | null };
  technician: { id: number; name: string } | null;
}

interface AssetOption {
  id: number;
  assetCode: string;
  name: string;
}

function MantenimientosContent() {
  const searchParams = useSearchParams();
  const queryAssetId = searchParams.get("assetId") || "";
  const openFromQuery =
    searchParams.get("nuevo") === "1" ||
    searchParams.get("new") === "1" ||
    Boolean(queryAssetId);
  const [items, setItems] = useState<MaintenanceRow[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [showModal, setShowModal] = useState(openFromQuery);
  const [saving, setSaving] = useState(false);

  // Form
  const [assetId, setAssetId] = useState(queryAssetId);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [type, setType] = useState("PREVENTIVO");
  const [status, setStatus] = useState("PROGRAMADO");
  const [scheduledDate, setScheduledDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [recurrenceDays, setRecurrenceDays] = useState("");
  const [nextDueDate, setNextDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newTaskLabel, setNewTaskLabel] = useState("");
  const [partsReplaced, setPartsReplaced] = useState("");
  const [cost, setCost] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [stockItems, setStockItems] = useState<{ id: number; sku: string; name: string }[]>([]);
  const [stockLocations, setStockLocations] = useState<{ id: number; name: string }[]>([]);
  const [stockItemId, setStockItemId] = useState("");
  const [stockLocId, setStockLocId] = useState("");
  const [stockQty, setStockQty] = useState("1");

  useEffect(() => {
    if (openFromQuery) setShowModal(true);
    if (queryAssetId) setAssetId(queryAssetId);
  }, [openFromQuery, queryAssetId]);

  const activeFilters =
    (statusFilter !== "ALL" ? 1 : 0) + (typeFilter !== "ALL" ? 1 : 0);

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (typeFilter !== "ALL") params.set("type", typeFilter);
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    const res = await fetch(`/api/maintenances?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setItems(d.maintenances || []);
      if (d.pagination) {
        setPagination(d.pagination);
        if (page > d.pagination.totalPages && d.pagination.totalPages > 0) {
          setPage(d.pagination.totalPages);
        }
      } else {
        setPagination(null);
      }
    }
    setLoading(false);
  }, [statusFilter, typeFilter, page, pageSize]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const catalogsLoaded = useRef(false);

  useEffect(() => {
    if (!showModal || catalogsLoaded.current) return;
    catalogsLoaded.current = true;
    Promise.all([
      fetch("/api/assets?compact=1").then((r) => (r.ok ? r.json() : { assets: [] })),
      fetch("/api/stock/items").then((r) => (r.ok ? r.json() : { items: [], locations: [] })),
    ])
      .then(([assetData, stockData]) => {
        setAssets(assetData.assets || []);
        setStockItems(stockData.items || []);
        setStockLocations(stockData.locations || []);
        if (stockData.locations?.[0]) setStockLocId(String(stockData.locations[0].id));
      })
      .catch(() => {
        catalogsLoaded.current = false;
      });
  }, [showModal]);

  function handleApplyTemplate(key: string) {
    setSelectedTemplate(key);
    const tpl = PREVENTIVE_TEMPLATE_OPTIONS[key];
    if (!tpl) return;
    setType("PREVENTIVO");
    setRecurrenceDays(String(tpl.recurrenceDays));
    setDescription(tpl.description);
    setChecklist(tpl.checklist.map((label) => ({ label, done: false })));
    const nextIso = addDaysIso(scheduledDate, tpl.recurrenceDays);
    if (nextIso) setNextDueDate(nextIso);
  }

  function handleRecurrenceChange(val: string) {
    setRecurrenceDays(val);
    const days = Number(val);
    if (days > 0) {
      const nextIso = addDaysIso(scheduledDate, days);
      if (nextIso) setNextDueDate(nextIso);
    }
  }

  function addChecklistItem() {
    const trimmed = newTaskLabel.trim();
    if (!trimmed) return;
    setChecklist((prev) => [...prev, { label: trimmed, done: false }]);
    setNewTaskLabel("");
  }

  function removeChecklistItem(index: number) {
    setChecklist((prev) => prev.filter((_, idx) => idx !== index));
  }

  function toggleModalChecklistItem(index: number) {
    setChecklist((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, done: !item.done } : item
      )
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/maintenances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assetId: Number(assetId),
        type,
        status,
        scheduledDate,
        nextDueDate: nextDueDate || null,
        recurrenceDays: recurrenceDays ? Number(recurrenceDays) : null,
        checklist: checklist.length > 0 ? checklist : null,
        description,
        partsReplaced,
        cost: cost ? Number(cost) : null,
        currency,
        ...(stockItemId && stockLocId
          ? {
              stockUsed: [
                {
                  itemId: Number(stockItemId),
                  locationId: Number(stockLocId),
                  quantity: Number(stockQty) || 1,
                },
              ],
            }
          : {}),
      }),
    });
    setSaving(false);
    if (res.ok) {
      const d = await res.json();
      if (d.spawnedNextId) {
        toast.success(
          "Mantenimiento completado. Se programó automáticamente el próximo preventivo."
        );
      } else {
        toast.success("Mantenimiento registrado");
      }
      setShowModal(false);
      setSelectedTemplate("");
      setRecurrenceDays("");
      setChecklist([]);
      setNewTaskLabel("");
      setDescription("");
      setPartsReplaced("");
      setCost("");
      setStockItemId("");
      setNextDueDate("");
      loadData();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al guardar mantenimiento");
    }
  }

  async function markStatus(id: number, newStatus: string) {
    const res = await fetch(`/api/maintenances/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (res.ok) {
      const d = await res.json();
      if (newStatus === "COMPLETADO" && d.spawnedNextId) {
        toast.success(
          "Mantenimiento completado. Se programó automáticamente el próximo preventivo."
        );
      } else {
        toast.success(
          newStatus === "COMPLETADO"
            ? "Mantenimiento marcado como completado"
            : "Mantenimiento en proceso"
        );
      }
      loadData();
    } else {
      toast.error("No se pudo actualizar el estado del mantenimiento");
    }
  }

  async function toggleCardChecklistItem(maint: MaintenanceRow, index: number) {
    const currentList = Array.isArray(maint.checklist) ? maint.checklist : [];
    if (!currentList[index]) return;
    const updatedChecklist = currentList.map((item, idx) =>
      idx === index ? { ...item, done: !item.done } : item
    );

    setItems((prev) =>
      prev.map((row) =>
        row.id === maint.id ? { ...row, checklist: updatedChecklist } : row
      )
    );

    const res = await fetch(`/api/maintenances/${maint.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checklist: updatedChecklist }),
    });
    if (!res.ok) {
      setItems((prev) =>
        prev.map((row) =>
          row.id === maint.id ? { ...row, checklist: currentList } : row
        )
      );
      toast.error("No se pudo actualizar la tarea del checklist");
    }
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (typeFilter !== "ALL") params.set("type", typeFilter);
      const query = params.toString();
      const res = await fetch(
        query ? `/api/maintenances?${query}` : "/api/maintenances"
      );
      const allItems: MaintenanceRow[] = res.ok
        ? (await res.json()).maintenances || items
        : items;
      const rows = allItems.map((m) => ({
        Equipo: `${m.asset.assetCode} - ${m.asset.name}`,
        Serial: m.asset.serialNumber || "",
        Tipo: m.type,
        Estado: m.status,
        Recurrencia: m.recurrenceDays ? `Cada ${m.recurrenceDays}d` : "Único",
        "Fecha Programada": formatDateES(m.scheduledDate),
        "Fecha Completada": formatDateES(m.completedDate),
        "Próximo Mantenimiento": formatDateES(m.nextDueDate),
        Técnico: m.technician?.name || "",
        Descripción: m.description,
        Repuestos: m.partsReplaced || "",
        Costo: m.cost ? Number(m.cost) : 0,
      }));
      const XLSX = await import("xlsx");
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Mantenimientos");
      XLSX.writeFile(
        wb,
        `Mantenimientos_TI_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      toast.success("Mantenimientos exportados a Excel");
    } catch {
      toast.error("Error al exportar mantenimientos");
    } finally {
      setExporting(false);
    }
  }

  const totalCount = pagination ? pagination.total : items.length;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Wrench}
        title="Control de Mantenimientos"
        description="Programa mantenimientos preventivos recurrentes, ejecuta checklists y descuenta repuestos automáticamente."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={exporting}
              onClick={exportExcel}
            >
              <Download className="size-3.5" />
              {exporting ? "Exportando..." : "Exportar Excel"}
            </Button>
            <Button size="sm" onClick={() => setShowModal(true)}>
              <Plus className="size-3.5" />
              Registrar mantenimiento
            </Button>
          </>
        }
      />

      {/* Filters */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-full sm:w-52">
            <NativeSelect
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Todos los estados</option>
              {MAINTENANCE_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-full sm:w-56">
            <NativeSelect
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Todos los tipos</option>
              {MAINTENANCE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          {activeFilters > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStatusFilter("ALL");
                setTypeFilter("ALL");
                setPage(1);
              }}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3.5" />
              Limpiar filtros
              <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px]">
                {activeFilters}
              </Badge>
            </Button>
          )}
          {!loading && (
            <div className="sm:ml-auto flex items-center gap-2">
              <Badge variant="outline" className="tabular-nums text-xs font-normal">
                {totalCount} {totalCount === 1 ? "registro" : "registros"}
              </Badge>
            </div>
          )}
        </div>
      </Card>

      {/* List */}
      <div className="space-y-2.5">
        {loading ? (
          <CardListSkeleton count={4} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Wrench}
            title="Sin mantenimientos registrados"
            description="No hay registros que coincidan con los filtros seleccionados."
            action={
              <Button size="sm" onClick={() => setShowModal(true)}>
                <Plus className="size-3.5" />
                Nuevo mantenimiento
              </Button>
            }
          />
        ) : (
          items.map((m) => {
            const stMeta = MAINTENANCE_STATUSES.find((s) => s.value === m.status);
            const checklistItems = Array.isArray(m.checklist) ? m.checklist : [];
            const doneCount = checklistItems.filter((c) => c.done).length;
            return (
              <Card
                key={m.id}
                className="card-interactive p-4 flex flex-col md:flex-row md:items-start justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/equipos/${m.asset.id}`}
                      className="font-medium text-sm text-foreground hover:underline"
                    >
                      <span className="font-mono text-xs text-muted-foreground mr-1.5">
                        {m.asset.assetCode}
                      </span>
                      {m.asset.name}
                    </Link>
                    <Badge variant="outline">{m.type}</Badge>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
                        stMeta?.color || "border-border bg-muted text-muted-foreground"
                      }`}
                    >
                      {stMeta?.label || m.status}
                    </span>
                    {m.recurrenceDays && m.recurrenceDays > 0 ? (
                      <Badge variant="secondary" className="gap-1 text-xs">
                        <Repeat className="size-3" />
                        Cada {m.recurrenceDays}d
                      </Badge>
                    ) : null}
                    {checklistItems.length > 0 && (
                      <Badge
                        variant={
                          doneCount === checklistItems.length ? "default" : "outline"
                        }
                        className="gap-1 tabular-nums text-xs"
                      >
                        <ListChecks className="size-3" />
                        {doneCount}/{checklistItems.length} tareas
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-foreground/90">{m.description}</p>
                  {checklistItems.length > 0 && (
                    <div className="rounded-md border border-border/70 bg-muted/25 p-2.5 space-y-1.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {checklistItems.map((task, idx) => (
                          <label
                            key={`${m.id}-task-${idx}`}
                            className="flex items-start gap-2 text-xs cursor-pointer select-none text-foreground/90 hover:text-foreground"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(task.done)}
                              onChange={() => toggleCardChecklistItem(m, idx)}
                              className="mt-0.5 size-3.5 rounded border-border accent-primary cursor-pointer"
                            />
                            <span
                              className={
                                task.done
                                  ? "line-through text-muted-foreground"
                                  : undefined
                              }
                            >
                              {task.label}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>Programado: {formatDateES(m.scheduledDate)}</span>
                    {m.completedDate && (
                      <span>Completado: {formatDateES(m.completedDate)}</span>
                    )}
                    {m.nextDueDate && (
                      <span>Próximo: {formatDateES(m.nextDueDate)}</span>
                    )}
                    {m.technician && <span>Técnico: {m.technician.name}</span>}
                    {m.partsReplaced && <span>Repuestos: {m.partsReplaced}</span>}
                    {m.cost && (
                      <span className="tabular-nums">
                        Costo: {Number(m.cost).toFixed(2)} {m.currency || "USD"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {m.status === "PROGRAMADO" && (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => markStatus(m.id, "EN_PROCESO")}
                    >
                      <Play className="size-3" />
                      Iniciar
                    </Button>
                  )}
                  {m.status !== "COMPLETADO" && (
                    <Button
                      size="xs"
                      onClick={() => markStatus(m.id, "COMPLETADO")}
                    >
                      <CheckCircle2 className="size-3.5" />
                      Completar
                    </Button>
                  )}
                </div>
              </Card>
            );
          })
        )}
        {!loading && pagination && pagination.total > 0 && (
          <Card className="overflow-hidden [&>div]:border-t-0">
            <PaginationBar
              page={pagination.page}
              pageSize={pagination.pageSize}
              total={pagination.total}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              itemLabel="mantenimientos"
            />
          </Card>
        )}
      </div>

      {/* Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Registrar mantenimiento</DialogTitle>
            <DialogDescription>
              Documenta intervenciones preventivas o correctivas, recurrencia y repuestos utilizados.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label>Aplicar plantilla preventiva</Label>
              <NativeSelect
                value={selectedTemplate}
                onChange={(e) => handleApplyTemplate(e.target.value)}
              >
                <option value="">-- Sin plantilla (manual) --</option>
                {Object.entries(PREVENTIVE_TEMPLATE_OPTIONS).map(([key, tpl]) => (
                  <option key={key} value={key}>
                    {tpl.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label>Equipo *</Label>
              <NativeSelect
                required
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
              >
                <option value="">Selecciona un equipo...</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.assetCode} - {a.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <NativeSelect
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                >
                  {MAINTENANCE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Estado</Label>
                <NativeSelect
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {MAINTENANCE_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Fecha programada *</Label>
                <Input
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setScheduledDate(nextVal);
                    const days = Number(recurrenceDays);
                    if (days > 0) {
                      const computed = addDaysIso(nextVal, days);
                      if (computed) setNextDueDate(computed);
                    }
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Frecuencia de recurrencia</Label>
                <NativeSelect
                  value={recurrenceDays}
                  onChange={(e) => handleRecurrenceChange(e.target.value)}
                >
                  {RECURRENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Próximo mantenimiento</Label>
                <Input
                  type="date"
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Descripción del trabajo *</Label>
              <Textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej: Limpieza interna, cambio de pasta térmica, actualización de sistema..."
              />
            </div>

            {/* Editable Checklist */}
            <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5">
                  <ListChecks className="size-3.5 text-muted-foreground" />
                  Checklist de tareas
                </Label>
                {checklist.length > 0 && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {checklist.length} {checklist.length === 1 ? "tarea" : "tareas"}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Input
                  value={newTaskLabel}
                  onChange={(e) => setNewTaskLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addChecklistItem();
                    }
                  }}
                  placeholder="Agregar tarea al checklist..."
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addChecklistItem}
                >
                  <Plus className="size-3.5" />
                  Agregar
                </Button>
              </div>
              {checklist.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {checklist.map((item, idx) => (
                    <div
                      key={`modal-task-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background px-2.5 py-1.5 text-xs"
                    >
                      <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => toggleModalChecklistItem(idx)}
                          className="size-3.5 rounded border-border accent-primary"
                        />
                        <span
                          className={
                            item.done
                              ? "line-through text-muted-foreground truncate"
                              : "truncate"
                          }
                        >
                          {item.label}
                        </span>
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => removeChecklistItem(idx)}
                        className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Repuestos / piezas</Label>
                <Input
                  value={partsReplaced}
                  onChange={(e) => setPartsReplaced(e.target.value)}
                  placeholder="Ej: SSD 512GB"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Costo externo (opcional)</Label>
                <div className="flex gap-1.5">
                  <Input
                    type="number"
                    step="0.01"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    placeholder="0.00"
                    className="flex-1"
                  />
                  <div className="w-20 shrink-0">
                    <NativeSelect
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                    >
                      <option value="USD">USD</option>
                      <option value="Bs">Bs</option>
                    </NativeSelect>
                  </div>
                </div>
              </div>
            </div>
            {stockItems.length > 0 && (
              <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
                <Label>Descontar repuesto del almacén (opcional)</Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <NativeSelect
                    value={stockItemId}
                    onChange={(e) => setStockItemId(e.target.value)}
                  >
                    <option value="">-- Ninguno --</option>
                    {stockItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.sku} — {it.name}
                      </option>
                    ))}
                  </NativeSelect>
                  <NativeSelect
                    value={stockLocId}
                    onChange={(e) => setStockLocId(e.target.value)}
                    disabled={!stockItemId}
                  >
                    {stockLocations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </NativeSelect>
                  <Input
                    type="number"
                    min={1}
                    disabled={!stockItemId}
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    placeholder="Cant."
                  />
                </div>
              </div>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowModal(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando..." : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function MantenimientosPage() {
  return (
    <Suspense fallback={<CardListSkeleton count={4} />}>
      <MantenimientosContent />
    </Suspense>
  );
}
