"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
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
import type {
  AssetOption,
  StockLocation,
  StockMovementTarget,
  TicketOption,
} from "../types";

export interface StockMovementDialogProps {
  target: StockMovementTarget | null;
  locations: StockLocation[];
  assets: AssetOption[];
  tickets: TicketOption[];
  onClose: () => void;
  onSuccess: () => void;
}

export function StockMovementDialog({
  target,
  locations,
  assets,
  tickets,
  onClose,
  onSuccess,
}: StockMovementDialogProps) {
  const [mLocationId, setMLocationId] = useState("");
  const [mToLocationId, setMToLocationId] = useState("");
  const [mQty, setMQty] = useState("1");
  const [mUnitCost, setMUnitCost] = useState("");
  const [mAssetId, setMAssetId] = useState("");
  const [mTicketId, setMTicketId] = useState("");
  const [mRef, setMRef] = useState("");
  const [mNotes, setMNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!target) return;
    setMLocationId(locations[0] ? String(locations[0].id) : "");
    setMToLocationId(locations[1] ? String(locations[1].id) : "");
    setMQty(
      target.type === "AJUSTE"
        ? String(target.item.levels[0]?.quantity ?? 0)
        : "1"
    );
    setMUnitCost(target.item.unitCost || "");
    setMAssetId("");
    setMTicketId("");
    setMRef("");
    setMNotes("");
  }, [target, locations]);

  async function handleMovementSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/stock/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: target.item.id,
          type: target.type,
          quantity: Number(mQty),
          locationId: Number(mLocationId),
          toLocationId:
            target.type === "TRANSFERENCIA" && mToLocationId
              ? Number(mToLocationId)
              : null,
          unitCost:
            target.type === "ENTRADA" && mUnitCost ? Number(mUnitCost) : null,
          currency: target.item.currency,
          assetId: mAssetId ? Number(mAssetId) : null,
          ticketId: mTicketId ? Number(mTicketId) : null,
          reference: mRef || null,
          notes: mNotes || null,
        }),
      });
      if (res.ok) {
        toast.success(`Movimiento ${target.type} registrado`);
        onClose();
        onSuccess();
      } else {
        const d = await res.json();
        toast.error(d.error || "Error en movimiento");
      }
    } catch {
      toast.error("Error de conexión al registrar movimiento");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {target?.type} — {target?.item.name}
          </DialogTitle>
          <DialogDescription>
            Actualiza existencias y registra trazabilidad en el kardex.
          </DialogDescription>
        </DialogHeader>

        {target && (
          <form onSubmit={handleMovementSubmit} className="space-y-3.5 pt-1">
            <div className="space-y-1.5">
              <Label>
                {target.type === "TRANSFERENCIA" ? "Almacén origen" : "Almacén"}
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

            {target.type === "TRANSFERENCIA" && (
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
                {target.type === "AJUSTE"
                  ? "Cantidad real contada físicamente"
                  : `Cantidad (${target.item.unit})`}
              </Label>
              <Input
                type="number"
                min={target.type === "AJUSTE" ? 0 : 1}
                required
                value={mQty}
                onChange={(e) => setMQty(e.target.value)}
              />
            </div>

            {target.type === "ENTRADA" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Costo unitario ({target.item.currency})</Label>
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

            {target.type === "SALIDA" && (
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
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                Confirmar {target.type}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
