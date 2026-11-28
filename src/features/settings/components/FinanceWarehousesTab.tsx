"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Coins, MapPin, Plus } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <Card className="xl:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coins className="size-4 text-muted-foreground" />
            Moneda local y tasa cambiaria
          </CardTitle>
          <CardDescription>
            Parámetros financieros para valorización de activos, licencias y contratos TI
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                Tasa ({financeConfig.localCurrency} por 1 USD)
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

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs flex items-center justify-between">
            <span className="text-muted-foreground">Equivalencia actual</span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              1.00 USD = {financeConfig.exchangeRate}{" "}
              {financeConfig.localCurrency}
            </span>
          </div>

          <Button
            disabled={saving}
            onClick={() =>
              onSave({ financeConfig }, "Configuración financiera guardada.")
            }
          >
            Guardar moneda y tasa
          </Button>
        </CardContent>
      </Card>

      <Card className="xl:col-span-7">
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <MapPin className="size-4 text-muted-foreground" />
              Almacenes y ubicaciones de stock
            </CardTitle>
            <CardDescription>
              Cuartos de TI, depósitos y sedes habilitadas para inventario de repuestos y consumibles
            </CardDescription>
          </div>
          <Badge variant="secondary" className="tabular-nums shrink-0">
            {locations.length} {locations.length === 1 ? "ubicación" : "ubicaciones"}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={newLocName}
              onChange={(e) => setNewLocName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddLocation();
                }
              }}
              placeholder="Nombre de nuevo almacén o cuarto TI..."
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleAddLocation}
            >
              <Plus className="size-3.5" />
              Agregar almacén
            </Button>
          </div>

          {locations.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              No hay almacenes registrados aún.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {locations.map((loc) => (
                <div
                  key={loc.id}
                  className="rounded-lg border border-border bg-muted/25 p-3 flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-foreground truncate">
                    {loc.name}
                  </span>
                  {loc.details && (
                    <span className="text-muted-foreground truncate">
                      {loc.details}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
