"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Printer, Activity, Clock, ShieldAlert, Radio } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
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
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { TabsContent } from "@/components/ui/tabs";
import type { AssetAuditEntry, AssetDetail } from "../../types";

export function AssetMonitorTab({
  asset,
  onUpdated,
}: {
  asset: AssetDetail;
  onUpdated: () => Promise<void> | void;
}) {
  const [monEnabled, setMonEnabled] = useState(Boolean(asset.monitorEnabled));
  const [monHost, setMonHost] = useState(
    asset.monitorHost || asset.specs?.ipAddress || ""
  );
  const [monMethod, setMonMethod] = useState<"PING" | "TCP" | "HTTP">(
    asset.monitorMethod || "PING"
  );
  const [monPort, setMonPort] = useState(
    asset.monitorPort ? String(asset.monitorPort) : ""
  );
  const [monCritical, setMonCritical] = useState(Boolean(asset.isCritical));
  const [monSaving, setMonSaving] = useState(false);

  useEffect(() => {
    setMonEnabled(Boolean(asset.monitorEnabled));
    setMonHost(asset.monitorHost || asset.specs?.ipAddress || "");
    setMonMethod(asset.monitorMethod || "PING");
    setMonPort(asset.monitorPort ? String(asset.monitorPort) : "");
    setMonCritical(Boolean(asset.isCritical));
  }, [asset]);

  async function handleSaveMonitor(e: React.FormEvent) {
    e.preventDefault();
    setMonSaving(true);
    try {
      const patchRes = await fetch(`/api/assets/${asset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monitorEnabled: monEnabled,
          monitorHost: monHost.trim() || null,
          monitorMethod: monMethod,
          monitorPort: monMethod !== "PING" && monPort ? Number(monPort) : null,
          isCritical: monCritical,
        }),
      });
      if (!patchRes.ok) {
        const d = await patchRes.json().catch(() => ({}));
        toast.error(d.error || "No se pudo guardar la configuración de monitoreo.");
        return;
      }
      if (monEnabled && monHost.trim()) {
        await fetch(`/api/monitor/check/${asset.id}`, { method: "POST" });
      }
      await onUpdated();
      toast.success("Configuración de monitoreo actualizada");
    } finally {
      setMonSaving(false);
    }
  }

  return (
    <TabsContent value="monitor">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <Card className="xl:col-span-7">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Monitoreo Automático de Red</CardTitle>
              <CardDescription>
                Chequeo automático cada minuto por PING, puerto TCP o HTTP
              </CardDescription>
            </div>
            {asset.monitorEnabled && (
              <StatusBadge
                tone={
                  asset.hostState === "UP"
                    ? "success"
                    : asset.hostState === "DOWN"
                      ? "danger"
                      : "neutral"
                }
                pulse={asset.hostState === "DOWN"}
              >
                {asset.hostState === "UP"
                  ? `En línea (${asset.lastLatencyMs ?? 0} ms)`
                  : asset.hostState === "DOWN"
                    ? "Sin respuesta"
                    : "Pendiente"}
              </StatusBadge>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveMonitor} className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <Label>Vigilar equipo cada minuto</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Registra disponibilidad y latencia histórica
                  </p>
                </div>
                <Switch checked={monEnabled} onCheckedChange={setMonEnabled} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>IP o Host en la red</Label>
                  <Input
                    value={monHost}
                    onChange={(e) => setMonHost(e.target.value)}
                    placeholder="Ej: 192.168.1.10"
                    className="font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Método</Label>
                  <NativeSelect
                    value={monMethod}
                    onChange={(e) =>
                      setMonMethod(e.target.value as "PING" | "TCP" | "HTTP")
                    }
                  >
                    <option value="PING">PING</option>
                    <option value="TCP">Puerto TCP</option>
                    <option value="HTTP">HTTP / HTTPS</option>
                  </NativeSelect>
                </div>
              </div>

              {monMethod !== "PING" && (
                <div className="w-full sm:w-44 space-y-1.5">
                  <Label>Puerto</Label>
                  <Input
                    type="number"
                    value={monPort}
                    onChange={(e) => setMonPort(e.target.value)}
                    placeholder="80, 443, 9100"
                  />
                </div>
              )}

              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <Label>Equipo crítico 24/7</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Notificación inmediata y ticket automático si cae
                  </p>
                </div>
                <Switch
                  checked={monCritical}
                  onCheckedChange={setMonCritical}
                />
              </div>

              <Button type="submit" disabled={monSaving}>
                {monSaving ? "Guardando y probando..." : "Guardar y probar ahora"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4 text-muted-foreground" />
              Estado Operativo y Umbrales
            </CardTitle>
            <CardDescription>
              Diagnóstico en tiempo real, frecuencia de sondeo y guía de protocolos
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Estado actual</span>
                {asset.monitorEnabled ? (
                  <StatusBadge
                    tone={
                      asset.hostState === "UP"
                        ? "success"
                        : asset.hostState === "DOWN"
                          ? "danger"
                          : "neutral"
                    }
                    pulse={asset.hostState === "DOWN"}
                  >
                    {asset.hostState === "UP"
                      ? `Operativo · ${asset.lastLatencyMs ?? 0} ms`
                      : asset.hostState === "DOWN"
                        ? "Fuera de línea (DOWN)"
                        : "En espera de sondeo"}
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Monitoreo inactivo</StatusBadge>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Destino configurado</span>
                <span className="font-mono font-medium text-foreground">
                  {monHost.trim() || "Sin host"}
                  {monMethod !== "PING" && monPort ? `:${monPort}` : ""} ({monMethod})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Nivel de atención</span>
                <span className="font-medium text-foreground">
                  {monCritical ? "Crítico 24/7 (Ticket auto)" : "Estándar"}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-start gap-2.5">
                <Clock className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-foreground">
                    Intervalo de chequeo (60 s)
                  </p>
                  <p className="text-muted-foreground">
                    Cada minuto se ejecuta una prueba de red registrando latencia en milisegundos y cambios de estado.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <ShieldAlert className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-foreground">
                    Umbrales de alerta e incidencias
                  </p>
                  <p className="text-muted-foreground">
                    Al detectar caída (<span className="font-mono">DOWN</span>) en equipos críticos 24/7, el sistema abre automáticamente un ticket de alta prioridad.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Radio className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-foreground">
                    Recomendación por protocolo
                  </p>
                  <ul className="mt-1 space-y-1 text-muted-foreground">
                    <li>
                      <strong className="text-foreground">PING:</strong> Switches, routers, PCs y estaciones de trabajo.
                    </li>
                    <li>
                      <strong className="text-foreground">TCP:</strong> Servicios específicos (<span className="font-mono">9100</span> impresoras, <span className="font-mono">3389</span> RDP, <span className="font-mono">22</span> SSH).
                    </li>
                    <li>
                      <strong className="text-foreground">HTTP/S:</strong> Paneles internos, NVR/cámaras IP y servidores web.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </TabsContent>
  );
}

export function AssetHistoryTab({
  auditLogs,
}: {
  auditLogs: AssetAuditEntry[];
}) {
  return (
    <TabsContent value="history">
      <Card>
        <CardHeader>
          <CardTitle>Historial de Cambios del Equipo</CardTitle>
          <CardDescription>
            Registro inmutable de modificaciones sobre esta ficha
          </CardDescription>
        </CardHeader>
        <CardContent>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">
              Aún no hay cambios registrados en auditoría para este equipo.
            </p>
          ) : (
            <div className="space-y-2.5">
              {auditLogs.map((l) => (
                <div
                  key={l.id}
                  className="rounded-lg border border-border bg-muted/20 p-3 text-xs"
                >
                  <div className="flex items-center justify-between text-muted-foreground">
                    <strong className="text-foreground">
                      {l.userName || "Sistema"} · {l.action}
                    </strong>
                    <span>{new Date(l.createdAt).toLocaleString("es-ES")}</span>
                  </div>
                  {l.changes && Object.keys(l.changes).length > 0 && (
                    <div className="mt-1.5 space-y-0.5 text-muted-foreground">
                      {Object.entries(l.changes).map(([k, v]) => (
                        <div key={k}>
                          <strong className="text-foreground">{k}:</strong>{" "}
                          <span className="line-through opacity-70">
                            {v?.antes == null ? "vacío" : String(v.antes)}
                          </span>{" "}
                          →{" "}
                          <span className="text-foreground font-medium">
                            {v?.despues == null ? "vacío" : String(v.despues)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </TabsContent>
  );
}

export function AssetQrTab({
  asset,
  qrDataUrl,
}: {
  asset: AssetDetail;
  qrDataUrl: string;
}) {
  return (
    <TabsContent value="qr">
      <div className="flex flex-col items-center gap-4 py-2">
        <div className="print-card print-sheet rounded-2xl border-2 border-dashed border-zinc-300 p-6 w-full max-w-sm text-center space-y-3 shadow-xs">
          <p className="text-[11px] font-bold tracking-widest uppercase text-zinc-500">
            ETIQUETA DE ACTIVO TI · IDI-IT
          </p>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR ${asset.assetCode}`}
              className="w-48 h-48 mx-auto border border-zinc-200 rounded-xl p-1 bg-white"
            />
          )}
          <div>
            <p className="font-mono text-xl font-bold text-zinc-950">
              {asset.assetCode}
            </p>
            <p className="text-sm font-semibold text-zinc-800">
              {asset.name}
            </p>
            <p className="text-xs text-zinc-500 font-mono mt-1">
              S/N: {asset.serialNumber || "N/A"}
            </p>
            <p className="text-[11px] text-zinc-400 mt-1">
              Escanea desde la red interna de la oficina
            </p>
          </div>
        </div>

        <Button className="no-print" onClick={() => window.print()}>
          <Printer className="size-4" />
          Imprimir etiqueta QR
        </Button>
      </div>
    </TabsContent>
  );
}
