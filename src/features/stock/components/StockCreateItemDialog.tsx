"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { STOCK_CATEGORIES, CURRENCIES } from "@shared/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { StockLocation, SupplierOption } from "../types";

export interface StockCreateItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locations: StockLocation[];
  suppliers: SupplierOption[];
  onSuccess: () => void;
}

export function StockCreateItemDialog({
  open,
  onOpenChange,
  locations,
  suppliers,
  onSuccess,
}: StockCreateItemDialogProps) {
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
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (locations[0] && !initialLocId) {
      setInitialLocId(String(locations[0].id));
    }
  }, [locations, initialLocId]);

  async function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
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
        onOpenChange(false);
        setName("");
        setCompatibleWith("");
        setUnitCost("");
        setInitialQty("0");
        onSuccess();
      } else {
        const d = await res.json();
        toast.error(d.error || "Error al crear artículo");
      }
    } catch {
      toast.error("Error de conexión al crear artículo");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              Guardar artículo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
