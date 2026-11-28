"use client";

import React from "react";
import Link from "next/link";
import { X } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  timeAgoES,
  type HistoryCheck,
  type HistorySummary,
  type MonitoredHost,
} from "@/features/network/types";

interface MonitorHistoryPanelProps {
  selected: MonitoredHost;
  historyRange: "24h" | "7d";
  onRangeChange: (range: "24h" | "7d") => void;
  history: HistoryCheck[];
  historySummary: HistorySummary | null;
  onDisableMonitor: (id: number) => void;
  onClose: () => void;
}

export function MonitorHistoryPanel({
  selected,
  historyRange,
  onRangeChange,
  history,
  historySummary,
  onDisableMonitor,
  onClose,
}: MonitorHistoryPanelProps) {
  return (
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
            onClick={() => onRangeChange("24h")}
          >
            24 horas
          </Button>
          <Button
            variant={historyRange === "7d" ? "default" : "outline"}
            size="xs"
            onClick={() => onRangeChange("7d")}
          >
            7 días
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => onDisableMonitor(selected.id)}
            className="text-destructive hover:text-destructive"
          >
            Quitar monitoreo
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onClose}>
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
          <span className="text-muted-foreground block">Latencia promedio</span>
          <strong className="text-base font-semibold tabular-nums">
            {historySummary?.avgLatencyMs != null
              ? `${historySummary.avgLatencyMs} ms`
              : "—"}
          </strong>
        </div>
        <div className="rounded-lg border border-border bg-muted/30 p-3 col-span-2 sm:col-span-1">
          <span className="text-muted-foreground block">Última respuesta</span>
          <strong className="text-sm font-semibold">
            {timeAgoES(selected.lastSeenAt)}
          </strong>
        </div>
      </div>

      <div className="h-56 w-full">
        {history.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
            Aún no hay suficientes chequeos registrados. Pulsa
            &ldquo;Probar&rdquo;.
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
  );
}
