"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Activity,
  RefreshCw,
  Plus,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  X,
  Play,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { ASSET_CATEGORIES, getCategoryLabel } from "@/lib/constants";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface MonitoredHost {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  subcategory: string;
  location: string | null;
  effectiveHost: string;
  monitorMethod: "PING" | "TCP" | "HTTP";
  monitorPort: number | null;
  isCritical: boolean;
  hostState: "UP" | "DOWN" | "UNKNOWN";
  lastSeenAt: string | null;
  lastLatencyMs: number | null;
  stateChangedAt: string | null;
  uptime24h: number | null;
  uptime7d: number | null;
}

interface AssetCandidate {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  monitorEnabled: boolean;
  monitorHost: string | null;
  specs: Record<string, string>;
}

interface HistoryCheck {
  up: boolean;
  latencyMs: number | null;
  checkedAt: string;
}

function timeAgoES(iso: string | null): string {
  if (!iso) return "Sin datos";
  const diffMin = Math.max(
    0,
    Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  );
  if (diffMin < 1) return "hace segundos";
  if (diffMin < 60) return `hace ${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `hace ${h} h ${diffMin % 60} m`;
  return `hace ${Math.floor(h / 24)} d`;
}

export default function MonitoreoPage() {
  const confirm = useConfirm();
  const [hosts, setHosts] = useState<MonitoredHost[]>([]);
  const [loading, setLoading] = useState(true);
  const [catFilter, setCatFilter] = useState("ALL");
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [checkingId, setCheckingId] = useState<number | null>(null);

  // Detalle / gráfico
  const [selected, setSelected] = useState<MonitoredHost | null>(null);
  const [historyRange, setHistoryRange] = useState<"24h" | "7d">("24h");
  const [history, setHistory] = useState<HistoryCheck[]>([]);
  const [historySummary, setHistorySummary] = useState<{
    uptimePct: number | null;
    avgLatencyMs: number | null;
  } | null>(null);

  // Modal agregar equipo
  const [showAdd, setShowAdd] = useState(false);
  const [allAssets, setAllAssets] = useState<AssetCandidate[]>([]);
  const [addAssetId, setAddAssetId] = useState("");
  const [addHost, setAddHost] = useState("");
  const [addMethod, setAddMethod] = useState<"PING" | "TCP" | "HTTP">("PING");
  const [addPort, setAddPort] = useState("");
  const [addCritical, setAddCritical] = useState(false);

  const loadHosts = useCallback(async () => {
    const res = await fetch("/api/monitor");
    if (res.ok) {
      const d = await res.json();
      setHosts(d.hosts || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadHosts();
    const id = setInterval(loadHosts, 30_000);
    return () => clearInterval(id);
  }, [loadHosts]);

  const loadHistory = useCallback(async (assetId: number, range: "24h" | "7d") => {
    const res = await fetch(`/api/monitor/${assetId}/history?range=${range}`);
    if (res.ok) {
      const d = await res.json();
      setHistory(d.checks || []);
      setHistorySummary(d.summary || null);
    }
  }, []);

  useEffect(() => {
    if (selected) {
      loadHistory(selected.id, historyRange);
    }
  }, [selected, historyRange, loadHistory]);

  async function handleCheckNow(id: number) {
    setCheckingId(id);
    await fetch(`/api/monitor/check/${id}`, { method: "POST" });
    await loadHosts();
    if (selected?.id === id) {
      await loadHistory(id, historyRange);
    }
    setCheckingId(null);
    toast.success("Chequeo completado");
  }

  async function openAddModal() {
    setShowAdd(true);
    const res = await fetch("/api/assets");
    if (res.ok) {
      const d = await res.json();
      setAllAssets(d.assets || []);
    }
  }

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
      setShowAdd(false);
      await fetch(`/api/monitor/check/${addAssetId}`, { method: "POST" });
      setAddAssetId("");
      setAddHost("");
      setAddPort("");
      setAddCritical(false);
      toast.success("Equipo agregado al monitoreo en vivo");
      loadHosts();
    }
  }

  async function handleDisableMonitor(id: number) {
    const ok = await confirm({
      title: "Quitar monitoreo automático",
      description:
        "¿Deseas dejar de monitorear automáticamente este equipo cada minuto?",
      confirmText: "Quitar monitoreo",
      destructive: true,
    });
    if (!ok) return;
    await fetch(`/api/assets/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monitorEnabled: false }),
    });
    if (selected?.id === id) setSelected(null);
    toast.success("Monitoreo desactivado para este equipo");
    loadHosts();
  }

  const filtered = hosts.filter((h) => {
    if (catFilter !== "ALL" && h.category !== catFilter) return false;
    if (onlyCritical && !h.isCritical) return false;
    return true;
  });

  const upCount = hosts.filter((h) => h.hostState === "UP").length;
  const downCount = hosts.filter((h) => h.hostState === "DOWN").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoreo de Red en Vivo"
        description="Vigilancia automática cada minuto de servidores, switches, enlaces, impresoras y cámaras."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadHosts}>
              <RefreshCw className="size-3.5" />
              Actualizar
            </Button>
            <Button size="sm" onClick={openAddModal}>
              <Plus className="size-3.5" />
              Agregar a monitoreo
            </Button>
          </>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Equipos monitoreados"
          value={hosts.length}
          icon={Activity}
        />
        <StatCard
          label="En línea"
          value={upCount}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Sin respuesta (caídos)"
          value={downCount}
          icon={AlertTriangle}
          tone={downCount > 0 ? "danger" : "default"}
        />
      </div>

      {/* Filter Bar */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-56">
            <NativeSelect
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
            >
              <option value="ALL">Todas las categorías</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <Switch
              checked={onlyCritical}
              onCheckedChange={setOnlyCritical}
            />
            Solo equipos críticos
          </label>
          <span className="ml-auto text-xs text-muted-foreground">
            Actualización automática cada 30 s
          </span>
        </div>
      </Card>

      {/* Host Cards */}
      {loading ? (
        <Card className="p-10 text-center text-xs text-muted-foreground">
          Cargando estado de red...
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="Sin equipos monitoreados"
          description="Agrega servidores, routers, switches o impresoras para vigilar su disponibilidad cada minuto."
          action={
            <Button size="sm" onClick={openAddModal}>
              <Plus className="size-3.5" />
              Agregar a monitoreo
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((h) => {
            const isUp = h.hostState === "UP";
            const isDown = h.hostState === "DOWN";
            const isSelected = selected?.id === h.id;
            return (
              <Card
                key={h.id}
                onClick={() => setSelected(h)}
                className={`p-4 cursor-pointer transition-colors hover:bg-accent/30 ${
                  isDown
                    ? "border-rose-500/40 bg-rose-500/[0.03]"
                    : isSelected
                      ? "border-foreground/40"
                      : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`size-2.5 rounded-full shrink-0 ${
                          isUp
                            ? "bg-emerald-500"
                            : isDown
                              ? "bg-rose-500 animate-pulse"
                              : "bg-zinc-400"
                        }`}
                      />
                      <p className="font-medium text-sm text-foreground truncate">
                        {h.name}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      <span className="font-mono">{h.assetCode}</span> ·{" "}
                      {getCategoryLabel(h.category)}
                    </p>
                  </div>
                  {h.isCritical && (
                    <Badge variant="destructive" className="text-[10px]">
                      Crítico
                    </Badge>
                  )}
                </div>

                <div className="mt-3 pt-3 border-t border-border grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">
                      Host / Método
                    </span>
                    <span className="font-mono text-foreground">
                      {h.effectiveHost || "Sin IP"} ({h.monitorMethod}
                      {h.monitorPort ? `:${h.monitorPort}` : ""})
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-muted-foreground block text-[11px]">
                      Estado
                    </span>
                    {isUp ? (
                      <span className="font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {h.lastLatencyMs != null
                          ? `${h.lastLatencyMs} ms`
                          : "En línea"}
                      </span>
                    ) : isDown ? (
                      <span className="font-medium text-rose-600 dark:text-rose-400">
                        Caído {timeAgoES(h.stateChangedAt)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Pendiente</span>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Uptime 24h:{" "}
                    <strong className="text-foreground tabular-nums">
                      {h.uptime24h != null ? `${h.uptime24h}%` : "—"}
                    </strong>
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={checkingId === h.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCheckNow(h.id);
                    }}
                  >
                    <Play className="size-3" />
                    {checkingId === h.id ? "Probando..." : "Probar"}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Selected History Panel */}
      {selected && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Historial: <span className="font-mono">{selected.assetCode}</span> —{" "}
                {selected.name}
              </h2>
              <p className="text-xs text-muted-foreground">
                Host: <span className="font-mono">{selected.effectiveHost}</span> ·{" "}
                {selected.monitorMethod} ·{" "}
                <Link
                  href={`/equipos/${selected.id}`}
                  className="text-foreground underline-offset-4 hover:underline"
                >
                  Abrir ficha del equipo
                </Link>
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant={historyRange === "24h" ? "default" : "outline"}
                size="xs"
                onClick={() => setHistoryRange("24h")}
              >
                24 horas
              </Button>
              <Button
                variant={historyRange === "7d" ? "default" : "outline"}
                size="xs"
                onClick={() => setHistoryRange("7d")}
              >
                7 días
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => handleDisableMonitor(selected.id)}
                className="text-destructive hover:text-destructive"
              >
                Quitar monitoreo
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setSelected(null)}
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <span className="text-muted-foreground block">
                Disponibilidad ({historyRange})
              </span>
              <strong className="text-base font-semibold tabular-nums">
                {historySummary?.uptimePct != null
                  ? `${historySummary.uptimePct}%`
                  : "Sin datos"}
              </strong>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <span className="text-muted-foreground block">
                Latencia promedio
              </span>
              <strong className="text-base font-semibold tabular-nums">
                {historySummary?.avgLatencyMs != null
                  ? `${historySummary.avgLatencyMs} ms`
                  : "—"}
              </strong>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3 col-span-2 sm:col-span-1">
              <span className="text-muted-foreground block">
                Última respuesta
              </span>
              <strong className="text-sm font-semibold">
                {timeAgoES(selected.lastSeenAt)}
              </strong>
            </div>
          </div>

          <div className="h-56 w-full">
            {history.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                Aún no hay suficientes chequeos registrados. Pulsa &ldquo;Probar&rdquo;.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={history.map((c) => ({
                    time: new Date(c.checkedAt).toLocaleTimeString("es-ES", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                    latency: c.up ? c.latencyMs ?? 1 : 0,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    unit="ms"
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      backgroundColor: "var(--popover)",
                      color: "var(--popover-foreground)",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="latency"
                    stroke="var(--color-chart-1)"
                    fill="var(--color-chart-1)"
                    fillOpacity={0.18}
                    name="Latencia (ms)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      )}

      {/* Add Host Dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Agregar equipo a monitoreo</DialogTitle>
            <DialogDescription>
              Selecciona un activo del inventario y configura su método de verificación.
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
                Usa <strong className="text-foreground">PING</strong> para routers,
                switches y servidores;{" "}
                <strong className="text-foreground">Puerto TCP</strong> si bloquean
                ping (ej. 9100 impresoras, 3389 RDP); y{" "}
                <strong className="text-foreground">HTTP</strong> para paneles web.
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
                onClick={() => setShowAdd(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Guardar y probar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
