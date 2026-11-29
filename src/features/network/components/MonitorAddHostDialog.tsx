"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AssetCandidate } from "@/features/network/types";

interface MonitorAddHostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export function MonitorAddHostDialog({
  open,
  onOpenChange,
  onSaved,
}: MonitorAddHostDialogProps) {
  const [allAssets, setAllAssets] = useState<AssetCandidate[]>([]);
  const [addAssetId, setAddAssetId] = useState("");
  const [addHost, setAddHost] = useState("");
  const [addMethod, setAddMethod] = useState<"PING" | "TCP" | "HTTP">("PING");
  const [addPort, setAddPort] = useState("");
  const [addCritical, setAddCritical] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/assets?compact=1")
      .then(async (res) => {
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          toast.error(d.error || "No se pudieron cargar los equipos");
          return;
        }
        const d = await res.json();
        if (active) setAllAssets(d.assets || []);
      })
      .catch(() => {
        if (active) toast.error("No se pudieron cargar los equipos");
      });
    return () => {
      active = false;
    };
  }, [open]);

  function onSelectCandidate(idStr: string) {
    setAddAssetId(idStr);
    const found = allAssets.find((a) => String(a.id) === idStr);
    if (found) {
      setAddHost(found.monitorHost || found.specs?.ipAddress || "");
    }
  }

  async function handleSaveMonitor(e: React.FormEvent) {
    e.preventDefault();
    if (!addAssetId || !addHost.trim()) return;
    const res = await fetch(`/api/assets/${addAssetId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        monitorEnabled: true,
        monitorHost: addHost.trim(),
        monitorMethod: addMethod,
        monitorPort: addMethod !== "PING" && addPort ? Number(addPort) : null,
        isCritical: addCritical,
      }),
    });
    if (res.ok) {
      onOpenChange(false);
      await fetch(`/api/monitor/check/${addAssetId}`, { method: "POST" });
      setAddAssetId("");
      setAddHost("");
      setAddPort("");
      setAddCritical(false);
      toast.success("Equipo agregado al monitoreo en vivo");
      onSaved();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "No se pudo agregar el equipo a monitoreo");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Agregar equipo a monitoreo</DialogTitle>
          <DialogDescription>
            Selecciona un activo del inventario y configura su método de
            verificación.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSaveMonitor} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <Label>Equipo del inventario *</Label>
            <NativeSelect
              required
              value={addAssetId}
              onChange={(e) => onSelectCandidate(e.target.value)}
            >
              <option value="">-- Elegir equipo --</option>
              {allAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.name}{" "}
                  {a.monitorEnabled ? "(ya monitoreado)" : ""}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="space-y-1.5">
            <Label>Dirección IP o host *</Label>
            <Input
              required
              value={addHost}
              onChange={(e) => setAddHost(e.target.value)}
              placeholder="Ej: 192.168.1.10"
              className="font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Método de prueba</Label>
              <NativeSelect
                value={addMethod}
                onChange={(e) =>
                  setAddMethod(e.target.value as "PING" | "TCP" | "HTTP")
                }
              >
                <option value="PING">PING (recomendado)</option>
                <option value="TCP">Puerto TCP</option>
                <option value="HTTP">HTTP / HTTPS</option>
              </NativeSelect>
            </div>
            {addMethod !== "PING" && (
              <div className="space-y-1.5">
                <Label>Puerto</Label>
                <Input
                  type="number"
                  value={addPort}
                  onChange={(e) => setAddPort(e.target.value)}
                  placeholder={
                    addMethod === "HTTP" ? "80 o 443" : "Ej: 3389, 9100"
                  }
                />
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground flex gap-2">
            <HelpCircle className="size-4 shrink-0 mt-0.5 text-foreground" />
            <p>
              Usa <strong className="text-foreground">PING</strong> para
              routers, switches y servidores;{" "}
              <strong className="text-foreground">Puerto TCP</strong> si
              bloquean ping (ej. 9100 impresoras, 3389 RDP); y{" "}
              <strong className="text-foreground">HTTP</strong> para paneles
              web.
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div className="pr-3">
              <Label>Marcar como equipo crítico</Label>
              <p className="text-[11px] text-muted-foreground">
                Alerta 24/7 y abre ticket automático si cae
              </p>
            </div>
            <Switch checked={addCritical} onCheckedChange={setAddCritical} />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">Guardar y probar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
