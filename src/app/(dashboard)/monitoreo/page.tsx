"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import {
  Activity,
  RefreshCw,
  Plus,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { ASSET_CATEGORIES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { MonitorHostGrid } from "@/features/network/components/MonitorHostGrid";
import { MonitorHistoryPanel } from "@/features/network/components/MonitorHistoryPanel";
import { MonitorAddHostDialog } from "@/features/network/components/MonitorAddHostDialog";
import type {
  HistoryCheck,
  HistorySummary,
  MonitoredHost,
} from "@/features/network/types";

export default function MonitoreoPage() {
  const confirm = useConfirm();
  const [hosts, setHosts] = useState<MonitoredHost[]>([]);
  const [loading, setLoading] = useState(true);
  const [catFilter, setCatFilter] = useState("ALL");
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [checkingId, setCheckingId] = useState<number | null>(null);

  const [selected, setSelected] = useState<MonitoredHost | null>(null);
  const [historyRange, setHistoryRange] = useState<"24h" | "7d">("24h");
  const [history, setHistory] = useState<HistoryCheck[]>([]);
  const [historySummary, setHistorySummary] = useState<HistorySummary | null>(
    null
  );
  const [showAdd, setShowAdd] = useState(false);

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
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      void loadHosts();
    }, 30_000);
    return () => clearInterval(id);
  }, [loadHosts]);

  const loadHistory = useCallback(
    async (assetId: number, range: "24h" | "7d") => {
      const res = await fetch(`/api/monitor/${assetId}/history?range=${range}`);
      if (res.ok) {
        const d = await res.json();
        setHistory(d.checks || []);
        setHistorySummary(d.summary || null);
      }
    },
    []
  );

  useEffect(() => {
    if (selected) {
      loadHistory(selected.id, historyRange);
    }
  }, [selected, historyRange, loadHistory]);

  async function handleCheckNow(id: number) {
    setCheckingId(id);
    try {
      const res = await fetch(`/api/monitor/check/${id}`, { method: "POST" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || "No se pudo ejecutar el chequeo manual.");
        return;
      }
      await loadHosts();
      if (selected?.id === id) {
        await loadHistory(id, historyRange);
      }
      toast.success("Chequeo completado");
    } finally {
      setCheckingId(null);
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
    const res = await fetch(`/api/assets/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monitorEnabled: false }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "No se pudo desactivar el monitoreo.");
      return;
    }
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
            <Button size="sm" onClick={() => setShowAdd(true)}>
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
            <Switch checked={onlyCritical} onCheckedChange={setOnlyCritical} />
            Solo equipos críticos
          </label>
          <span className="ml-auto text-xs text-muted-foreground">
            Actualización automática cada 30 s
          </span>
        </div>
      </Card>

      <MonitorHostGrid
        hosts={filtered}
        loading={loading}
        selectedId={selected?.id ?? null}
        checkingId={checkingId}
        onSelect={setSelected}
        onCheckNow={handleCheckNow}
        onDisableMonitor={handleDisableMonitor}
        onOpenAdd={() => setShowAdd(true)}
      />

      {selected && (
        <MonitorHistoryPanel
          selected={selected}
          historyRange={historyRange}
          onRangeChange={setHistoryRange}
          history={history}
          historySummary={historySummary}
          onDisableMonitor={handleDisableMonitor}
          onClose={() => setSelected(null)}
        />
      )}

      <MonitorAddHostDialog
        open={showAdd}
        onOpenChange={setShowAdd}
        onSaved={loadHosts}
      />
    </div>
  );
}
