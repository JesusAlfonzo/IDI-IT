"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Plus, Download, CheckCircle2, Wrench, Play, RotateCcw } from "lucide-react";
import {
  MAINTENANCE_TYPES,
  MAINTENANCE_STATUSES,
  formatDateES,
} from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { CardListSkeleton } from "@/components/shared/loading-skeleton";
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

interface MaintenanceRow {
  id: number;
  type: string;
  status: string;
  scheduledDate: string;
  completedDate: string | null;
  nextDueDate: string | null;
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
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(openFromQuery);
  const [saving, setSaving] = useState(false);

  // Form
  const [assetId, setAssetId] = useState(queryAssetId);

  useEffect(() => {
    if (openFromQuery) setShowModal(true);
    if (queryAssetId) setAssetId(queryAssetId);
  }, [openFromQuery, queryAssetId]);

  const activeFilters =
    (statusFilter !== "ALL" ? 1 : 0) + (typeFilter !== "ALL" ? 1 : 0);
  const [type, setType] = useState("PREVENTIVO");
  const [status, setStatus] = useState("PROGRAMADO");
  const [scheduledDate, setScheduledDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [nextDueDate, setNextDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [partsReplaced, setPartsReplaced] = useState("");
  const [cost, setCost] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [stockItems, setStockItems] = useState<{ id: number; sku: string; name: string }[]>([]);
  const [stockLocations, setStockLocations] = useState<{ id: number; name: string }[]>([]);
  const [stockItemId, setStockItemId] = useState("");
  const [stockLocId, setStockLocId] = useState("");
  const [stockQty, setStockQty] = useState("1");

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (typeFilter !== "ALL") params.set("type", typeFilter);
    const res = await fetch(`/api/maintenances?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setItems(d.maintenances || []);
    }
    setLoading(false);
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => (r.ok ? r.json() : { assets: [] }))
      .then((d) => setAssets(d.assets || []))
      .catch(() => {});
    fetch("/api/stock/items")
      .then((r) => (r.ok ? r.json() : { items: [], locations: [] }))
      .then((d) => {
        setStockItems(d.items || []);
        setStockLocations(d.locations || []);
        if (d.locations?.[0]) setStockLocId(String(d.locations[0].id));
      })
      .catch(() => {});
  }, []);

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
      toast.success("Mantenimiento registrado");
      setShowModal(false);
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
      toast.success(
        newStatus === "COMPLETADO"
          ? "Mantenimiento marcado como completado"
          : "Mantenimiento en proceso"
      );
      loadData();
    }
  }

  function exportExcel() {
    const rows = items.map((m) => ({
      Equipo: `${m.asset.assetCode} - ${m.asset.name}`,
      Serial: m.asset.serialNumber || "",
      Tipo: m.type,
      Estado: m.status,
      "Fecha Programada": formatDateES(m.scheduledDate),
      "Fecha Completada": formatDateES(m.completedDate),
      "Próximo Mantenimiento": formatDateES(m.nextDueDate),
      Técnico: m.technician?.name || "",
      Descripción: m.description,
      Repuestos: m.partsReplaced || "",
      Costo: m.cost ? Number(m.cost) : 0,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Mantenimientos");
    XLSX.writeFile(wb, `Mantenimientos_TI_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("Mantenimientos exportados a Excel");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Wrench}
        title="Control de Mantenimientos"
        description="Programa mantenimientos preventivos, registra reparaciones y descuenta repuestos automáticamente."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportExcel}>
              <Download className="size-3.5" />
              Exportar Excel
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
              onChange={(e) => setStatusFilter(e.target.value)}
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
              onChange={(e) => setTypeFilter(e.target.value)}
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
                {items.length} {items.length === 1 ? "registro" : "registros"}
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
            return (
              <Card
                key={m.id}
                className="card-interactive p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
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
                  </div>
                  <p className="text-sm text-foreground/90">{m.description}</p>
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
      </div>

      {/* Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Registrar mantenimiento</DialogTitle>
            <DialogDescription>
              Documenta intervenciones preventivas o correctivas y repuestos utilizados.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 pt-1">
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
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Fecha programada / realizada *</Label>
                <Input
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                />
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
