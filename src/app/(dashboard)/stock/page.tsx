"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Boxes, Plus, Download, ArrowDownCircle, ArrowUpCircle, ArrowLeftRight, ClipboardCheck,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { exportStockExcel } from "@/features/stock/export-stock-excel";
import { StockMovementDialog } from "@/features/stock/components/StockMovementDialog";
import { StockCreateItemDialog } from "@/features/stock/components/StockCreateItemDialog";
import { BulkImportDialog } from "@/features/import/components/BulkImportDialog";
import type {
  AssetOption, StockItemRow, StockLocation, StockMovementTarget, SupplierOption, TicketOption,
} from "@/features/stock/types";

export default function StockPage() {
  const [items, setItems] = useState<StockItemRow[]>([]);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [tickets, setTickets] = useState<TicketOption[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [onlyLow, setOnlyLow] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [movModal, setMovModal] = useState<StockMovementTarget | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/stock/items");
      if (res.ok) {
        const d = await res.json();
        setItems(d.items || []);
        setLocations(d.locations || []);
      } else {
        toast.error("Error al cargar artículos de stock");
      }
    } catch {
      toast.error("Error de conexión al cargar stock");
    } finally {
      setLoading(false);
    }
  }, []);

  const catalogsLoaded = useRef(false);
  const modalOpen = showNew || movModal !== null;

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!modalOpen || catalogsLoaded.current) return;
    catalogsLoaded.current = true;
    Promise.all([
      fetch("/api/assets?compact=1").then((r) => (r.ok ? r.json() : { assets: [] })),
      fetch("/api/tickets?status=ABIERTO&page=1&pageSize=100").then((r) =>
        r.ok ? r.json() : { tickets: [] }
      ),
      fetch("/api/suppliers").then((r) => (r.ok ? r.json() : { suppliers: [] })),
    ])
      .then(([a, t, s]) => {
        setAssets(a.assets || []);
        setTickets(t.tickets || []);
        setSuppliers(s.suppliers || []);
      })
      .catch(() => { catalogsLoaded.current = false; });
  }, [modalOpen]);

  const displayed = onlyLow ? items.filter((i) => i.lowStock) : items;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Boxes}
        title="Stock de Repuestos y Consumibles"
        description={`Control multi-almacén (${locations
          .map((l) => l.name)
          .join(" · ")}) con alertas de reposición y kardex.`}
        actions={
          <>
            <BulkImportDialog entity="stock" onSuccess={load} />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void exportStockExcel(items, locations)}
            >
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
        <label className="inline-flex flex-wrap items-center gap-2.5 text-xs font-medium cursor-pointer">
          <Switch checked={onlyLow} onCheckedChange={setOnlyLow} />
          Mostrar solo artículos con stock bajo (≤ mínimo)
        </label>
      </Card>

      {loading ? (
        <TableLoadingSkeleton columns={Math.max(4, locations.length + 3)} rows={6} />
      ) : (
        <Card className="overflow-hidden">
          {displayed.length === 0 ? (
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
                        {it.compatibleWith ? ` · Compatible: ${it.compatibleWith}` : ""}
                      </p>
                    </TableCell>
                    {locations.map((l) => {
                      const qty =
                        it.levels.find((lv) => lv.locationId === l.id)?.quantity ?? 0;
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
                      <StatusBadge dot={false} tone={it.lowStock ? "danger" : "success"}>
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
                          onClick={() => setMovModal({ item: it, type: "ENTRADA" })}
                          title="Registrar compra / entrada"
                        >
                          <ArrowDownCircle className="size-3 text-emerald-600 dark:text-emerald-400" />
                          Entrada
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => setMovModal({ item: it, type: "SALIDA" })}
                          title="Descontar repuesto usado"
                        >
                          <ArrowUpCircle className="size-3 text-rose-600 dark:text-rose-400" />
                          Salida
                        </Button>
                        {locations.length > 1 && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setMovModal({ item: it, type: "TRANSFERENCIA" })}
                            title="Transferir entre almacenes"
                          >
                            <ArrowLeftRight className="size-3.5" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setMovModal({ item: it, type: "AJUSTE" })}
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
      )}

      <StockMovementDialog
        target={movModal}
        locations={locations}
        assets={assets}
        tickets={tickets}
        onClose={() => setMovModal(null)}
        onSuccess={load}
      />

      <StockCreateItemDialog
        open={showNew}
        onOpenChange={setShowNew}
        locations={locations}
        suppliers={suppliers}
        onSuccess={load}
      />
    </div>
  );
}
