"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  FinanceConfig,
  SaveSettingsHandler,
  StockLocationRow,
} from "@/features/settings/types";

interface FinanceWarehousesTabProps {
  financeConfig: FinanceConfig;
  onFinanceConfigChange: (config: FinanceConfig) => void;
  locations: StockLocationRow[];
  saving: boolean;
  onSave: SaveSettingsHandler;
  onReload: () => Promise<void>;
}

export function FinanceWarehousesTab({
  financeConfig,
  onFinanceConfigChange,
  locations,
  saving,
  onSave,
  onReload,
}: FinanceWarehousesTabProps) {
  const [newLocName, setNewLocName] = useState("");

  async function handleAddLocation() {
    if (!newLocName.trim()) return;
    try {
      const r = await fetch("/api/stock/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newLocName.trim() }),
      });
      if (r.ok) {
        toast.success("Almacén agregado");
        setNewLocName("");
        await onReload();
      } else {
        const d = await r.json().catch(() => ({}));
        toast.error(d.error || "Error al agregar almacén");
      }
    } catch {
      toast.error("Error al agregar almacén");
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Moneda local y ubicaciones de almacén</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Abreviatura moneda local</Label>
              <Input
                value={financeConfig.localCurrency}
                onChange={(e) =>
                  onFinanceConfigChange({
                    ...financeConfig,
                    localCurrency: e.target.value,
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>
                Tasa de referencia ({financeConfig.localCurrency} por 1 USD)
              </Label>
              <Input
                type="number"
                step="0.01"
                min={0}
                value={financeConfig.exchangeRate}
                onChange={(e) =>
                  onFinanceConfigChange({
                    ...financeConfig,
                    exchangeRate: Number(e.target.value),
                  })
                }
              />
            </div>
          </div>
          <Button
            disabled={saving}
            onClick={() =>
              onSave({ financeConfig }, "Configuración financiera guardada.")
            }
          >
            Guardar moneda y tasa
          </Button>
        </div>

        <div className="border-t border-border pt-5 space-y-3">
          <h3 className="text-sm font-semibold">
            Almacenes / ubicaciones de stock
          </h3>
          <div className="space-y-1.5 text-xs">
            {locations.map((loc) => (
              <div
                key={loc.id}
                className="rounded-lg border border-border bg-muted/25 p-2.5 flex justify-between"
              >
                <span className="font-medium text-foreground">{loc.name}</span>
                <span className="text-muted-foreground">
                  {loc.details || ""}
                </span>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              value={newLocName}
              onChange={(e) => setNewLocName(e.target.value)}
              placeholder="Nombre de nuevo almacén..."
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleAddLocation}
            >
              Agregar almacén
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
