"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import {
  Boxes,
  Plus,
  Download,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowLeftRight,
  ClipboardCheck,
} from "lucide-react";
import { STOCK_CATEGORIES, CURRENCIES } from "@/lib/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface StockLocation {
  id: number;
  name: string;
}

interface StockItemRow {
  id: number;
  sku: string;
  name: string;
  category: string;
  unit: string;
  minStock: number;
  compatibleWith: string | null;
  unitCost: string | null;
  currency: string;
  totalQty: number;
  lowStock: boolean;
  levels: { locationId: number; quantity: number; location: StockLocation }[];
}

export default function StockPage() {
  const [items, setItems] = useState<StockItemRow[]>([]);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [assets, setAssets] = useState<
    { id: number; assetCode: string; name: string }[]
  >([]);
  const [tickets, setTickets] = useState<
    { id: number; ticketCode: string; title: string }[]
  >([]);
  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>(
    []
  );
  const [onlyLow, setOnlyLow] = useState(false);
  const [loading, setLoading] = useState(true);

  // Crear artículo
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("TONER_TINTA");
  const [unit] = useState("unidad");
  const [minStock, setMinStock] = useState("2");
  const [compatibleWith, setCompatibleWith] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [initialQty, setInitialQty] = useState("0");
  const [initialLocId, setInitialLocId] = useState("");

  // Modal movimiento rápido
  const [movModal, setMovModal] = useState<{
    item: StockItemRow;
    type: "ENTRADA" | "SALIDA" | "TRANSFERENCIA" | "AJUSTE";
  } | null>(null);
  const [mLocationId, setMLocationId] = useState("");
  const [mToLocationId, setMToLocationId] = useState("");
  const [mQty, setMQty] = useState("1");
  const [mUnitCost, setMUnitCost] = useState("");
  const [mAssetId, setMAssetId] = useState("");
  const [mTicketId, setMTicketId] = useState("");
  const [mRef, setMRef] = useState("");
  const [mNotes, setMNotes] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/stock/items");
    if (res.ok) {
      const d = await res.json();
      setItems(d.items || []);
      setLocations(d.locations || []);
      if (d.locations?.[0] && !initialLocId) {
        setInitialLocId(String(d.locations[0].id));
      }
    }
    setLoading(false);
  }, [initialLocId]);

  useEffect(() => {
    load();
    Promise.all([
      fetch("/api/assets").then((r) => (r.ok ? r.json() : { assets: [] })),
      fetch("/api/tickets").then((r) => (r.ok ? r.json() : { tickets: [] })),
      fetch("/api/suppliers").then((r) =>
        r.ok ? r.json() : { suppliers: [] }
      ),
    ]).then(([a, t, s]) => {
      setAssets(a.assets || []);
      setTickets(t.tickets || []);
      setSuppliers(s.suppliers || []);
    });
  }, [load]);

  async function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/stock/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        category,
        unit,
        minStock: Number(minStock),
        compatibleWith: compatibleWith || null,
        supplierId: supplierId ? Number(supplierId) : null,
        unitCost: unitCost ? Number(unitCost) : null,
        currency,
        initialQuantity: Number(initialQty),
        initialLocationId: initialLocId ? Number(initialLocId) : undefined,
      }),
    });
    if (res.ok) {
      toast.success("Artículo agregado al stock");
      setShowNew(false);
      setName("");
      setCompatibleWith("");
      setUnitCost("");
      setInitialQty("0");
      load();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al crear artículo");
    }
  }

  function openMovement(
    item: StockItemRow,
    type: "ENTRADA" | "SALIDA" | "TRANSFERENCIA" | "AJUSTE"
  ) {
    setMovModal({ item, type });
    setMLocationId(locations[0] ? String(locations[0].id) : "");
    setMToLocationId(locations[1] ? String(locations[1].id) : "");
    setMQty(type === "AJUSTE" ? String(item.levels[0]?.quantity ?? 0) : "1");
    setMUnitCost(item.unitCost || "");
    setMAssetId("");
    setMTicketId("");
    setMRef("");
    setMNotes("");
  }

  async function handleMovementSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!movModal) return;
    const res = await fetch("/api/stock/movements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemId: movModal.item.id,
        type: movModal.type,
        quantity: Number(mQty),
        locationId: Number(mLocationId),
        toLocationId:
          movModal.type === "TRANSFERENCIA" && mToLocationId
            ? Number(mToLocationId)
            : null,
        unitCost:
          movModal.type === "ENTRADA" && mUnitCost ? Number(mUnitCost) : null,
        currency: movModal.item.currency,
        assetId: mAssetId ? Number(mAssetId) : null,
        ticketId: mTicketId ? Number(mTicketId) : null,
        reference: mRef || null,
        notes: mNotes || null,
      }),
    });
    if (res.ok) {
      toast.success(`Movimiento ${movModal.type} registrado`);
      setMovModal(null);
      load();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error en movimiento");
    }
  }

  function exportExcel() {
    const wb = XLSX.utils.book_new();
    const invRows = items.map((it) => {
      const locCols: Record<string, number> = {};
      for (const l of locations) {
        locCols[l.name] =
          it.levels.find((lv) => lv.locationId === l.id)?.quantity ?? 0;
      }
      return {
        SKU: it.sku,
        Artículo: it.name,
        Compatible: it.compatibleWith || "",
        ...locCols,
        Total: it.totalQty,
        Mínimo: it.minStock,
        "Costo Unit.": it.unitCost ? Number(it.unitCost) : 0,
        Moneda: it.currency,
        "Valor Total": it.unitCost ? Number(it.unitCost) * it.totalQty : 0,
      };
    });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(invRows),
      "Stock Valorizado"
    );

    const shopping = items
      .filter((it) => it.lowStock)
      .map((it) => ({
        SKU: it.sku,
        Artículo: it.name,
        Disponible: it.totalQty,
        Mínimo: it.minStock,
        "Sugerido Comprar": Math.max(1, it.minStock * 2 - it.totalQty),
        Compatible: it.compatibleWith || "",
      }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        shopping.length ? shopping : [{ Info: "Todo sobre el mínimo" }]
      ),
      "Lista de Compras"
    );

    XLSX.writeFile(
      wb,
      `Stock_TI_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    toast.success("Reporte de stock y lista de compras exportado");
  }

  const displayed = onlyLow ? items.filter((i) => i.lowStock) : items;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock de Repuestos y Consumibles"
        description={`Control multi-almacén (${locations
          .map((l) => l.name)
          .join(" · ")}) con alertas de reposición y kardex.`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportExcel}>
              <Download className="size-3.5" />
              Excel / Lista de compras
            </Button>
            <Button size="sm" onClick={() => setShowNew(true)}>
              <Plus className="size-3.5" />
              Nuevo artículo
            </Button>
          </>
        }
      />

      <Card className="p-3">
        <label className="inline-flex items-center gap-2.5 text-xs font-medium cursor-pointer">
          <Switch checked={onlyLow} onCheckedChange={setOnlyLow} />
          Mostrar solo artículos con stock bajo (≤ mínimo)
        </label>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            Cargando stock...
          </div>
        ) : displayed.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="Sin artículos para mostrar"
            description="No hay consumibles o repuestos registrados con este filtro."
            className="border-0 rounded-none"
            action={
              <Button size="sm" onClick={() => setShowNew(true)}>
                <Plus className="size-3.5" />
                Agregar artículo
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU / Artículo</TableHead>
                {locations.map((l) => (
                  <TableHead key={l.id} className="text-center">
                    {l.name}
                  </TableHead>
                ))}
                <TableHead className="text-center">Total / Mín.</TableHead>
                <TableHead className="text-right">Movimientos rápidos</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayed.map((it) => (
                <TableRow key={it.id}>
                  <TableCell>
                    <Link
                      href={`/stock/${it.id}`}
                      className="font-medium text-foreground hover:underline"
                    >
                      {it.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{it.sku}</span>
                      {it.compatibleWith
                        ? ` · Compatible: ${it.compatibleWith}`
                        : ""}
                    </p>
                  </TableCell>
                  {locations.map((l) => {
                    const qty =
                      it.levels.find((lv) => lv.locationId === l.id)?.quantity ??
                      0;
                    return (
                      <TableCell
                        key={l.id}
                        className="text-center font-mono tabular-nums text-xs"
                      >
                        {qty}
                      </TableCell>
                    );
                  })}
                  <TableCell className="text-center">
                    <StatusBadge
                      dot={false}
                      tone={it.lowStock ? "danger" : "success"}
                    >
                      <span className="tabular-nums">
                        {it.totalQty} / mín {it.minStock}
                      </span>
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => openMovement(it, "ENTRADA")}
                        title="Registrar compra / entrada"
                      >
                        <ArrowDownCircle className="size-3 text-emerald-600 dark:text-emerald-400" />
                        Entrada
                      </Button>
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => openMovement(it, "SALIDA")}
                        title="Descontar repuesto usado"
                      >
                        <ArrowUpCircle className="size-3 text-rose-600 dark:text-rose-400" />
                        Salida
                      </Button>
                      {locations.length > 1 && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => openMovement(it, "TRANSFERENCIA")}
                          title="Transferir entre almacenes"
                        >
                          <ArrowLeftRight className="size-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openMovement(it, "AJUSTE")}
                        title="Ajuste por conteo físico"
                      >
                        <ClipboardCheck className="size-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Movement Dialog */}
      <Dialog
        open={Boolean(movModal)}
        onOpenChange={(o) => {
          if (!o) setMovModal(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {movModal?.type} — {movModal?.item.name}
            </DialogTitle>
            <DialogDescription>
              Actualiza existencias y registra trazabilidad en el kardex.
            </DialogDescription>
          </DialogHeader>

          {movModal && (
            <form onSubmit={handleMovementSubmit} className="space-y-3.5 pt-1">
              <div className="space-y-1.5">
                <Label>
                  {movModal.type === "TRANSFERENCIA"
                    ? "Almacén origen"
                    : "Almacén"}
                </Label>
                <NativeSelect
                  value={mLocationId}
                  onChange={(e) => setMLocationId(e.target.value)}
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              {movModal.type === "TRANSFERENCIA" && (
                <div className="space-y-1.5">
                  <Label>Almacén destino</Label>
                  <NativeSelect
                    value={mToLocationId}
                    onChange={(e) => setMToLocationId(e.target.value)}
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>
                  {movModal.type === "AJUSTE"
                    ? "Cantidad real contada físicamente"
                    : `Cantidad (${movModal.item.unit})`}
                </Label>
                <Input
                  type="number"
                  min={movModal.type === "AJUSTE" ? 0 : 1}
                  required
                  value={mQty}
                  onChange={(e) => setMQty(e.target.value)}
                />
              </div>

              {movModal.type === "ENTRADA" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Costo unitario ({movModal.item.currency})</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={mUnitCost}
                      onChange={(e) => setMUnitCost(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Factura / orden</Label>
                    <Input
                      value={mRef}
                      onChange={(e) => setMRef(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {movModal.type === "SALIDA" && (
                <>
                  <div className="space-y-1.5">
                    <Label>Equipo donde se instaló (opcional)</Label>
                    <NativeSelect
                      value={mAssetId}
                      onChange={(e) => setMAssetId(e.target.value)}
                    >
                      <option value="">-- Ninguno --</option>
                      {assets.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.assetCode} — {a.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Vincular a ticket (opcional)</Label>
                    <NativeSelect
                      value={mTicketId}
                      onChange={(e) => setMTicketId(e.target.value)}
                    >
                      <option value="">-- Ninguno --</option>
                      {tickets.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.ticketCode} — {t.title}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <Label>Notas</Label>
                <Input
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="Motivo o detalle"
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMovModal(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit">Confirmar {movModal.type}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* New Item Dialog */}
      <Dialog open={showNew} onOpenChange={setShowNew}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Nuevo artículo de stock</DialogTitle>
            <DialogDescription>
              El SKU se genera automáticamente según su categoría.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateItem} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Nombre *</Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Tóner HP 58A Negro / Disco SSD NVMe 512GB"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Categoría</Label>
                <NativeSelect
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {STOCK_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Stock mínimo (alerta)</Label>
                <Input
                  type="number"
                  min={0}
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Compatible con</Label>
                <Input
                  value={compatibleWith}
                  onChange={(e) => setCompatibleWith(e.target.value)}
                  placeholder="Ej: HP LaserJet M404 / Laptops Dell"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Proveedor</Label>
                <NativeSelect
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                >
                  <option value="">-- Opcional --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Costo unitario</Label>
                <div className="flex gap-1.5">
                  <Input
                    type="number"
                    step="0.01"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    placeholder="0.00"
                    className="flex-1"
                  />
                  <div className="w-20 shrink-0">
                    <NativeSelect
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.value}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Cantidad inicial y almacén</Label>
                <div className="flex gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    value={initialQty}
                    onChange={(e) => setInitialQty(e.target.value)}
                    className="w-20"
                  />
                  <div className="flex-1">
                    <NativeSelect
                      value={initialLocId}
                      onChange={(e) => setInitialLocId(e.target.value)}
                    >
                      {locations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowNew(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Guardar artículo</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
