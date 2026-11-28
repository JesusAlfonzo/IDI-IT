"use client";

import React from "react";
import { Activity, Plus, Play, X } from "lucide-react";
import { getCategoryLabel } from "@shared/constants";
import { EmptyState } from "@/components/shared/empty-state";
import { CardGridSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { timeAgoES, type MonitoredHost } from "@/features/network/types";

interface MonitorHostGridProps {
  hosts: MonitoredHost[];
  loading: boolean;
  selectedId: number | null;
  checkingId: number | null;
  onSelect: (host: MonitoredHost) => void;
  onCheckNow: (id: number) => void;
  onDisableMonitor: (id: number) => void;
  onOpenAdd: () => void;
}

export function MonitorHostGrid({
  hosts,
  loading,
  selectedId,
  checkingId,
  onSelect,
  onCheckNow,
  onDisableMonitor,
  onOpenAdd,
}: MonitorHostGridProps) {
  if (loading) {
    return (
      <CardGridSkeleton
        count={8}
        className="md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
      />
    );
  }

  if (hosts.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="Sin equipos monitoreados"
        description="Agrega servidores, routers, switches o impresoras para vigilar su disponibilidad cada minuto."
        action={
          <Button size="sm" onClick={onOpenAdd}>
            <Plus className="size-3.5" />
            Agregar a monitoreo
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
      {hosts.map((h) => {
        const isUp = h.hostState === "UP";
        const isDown = h.hostState === "DOWN";
        const isSelected = selectedId === h.id;
        return (
          <Card
            key={h.id}
            onClick={() => onSelect(h)}
            className={`card-interactive p-4 cursor-pointer ${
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
                {h.uptime7d != null && (
                  <>
                    {" · 7d: "}
                    <strong className="text-foreground tabular-nums">
                      {h.uptime7d}%
                    </strong>
                  </>
                )}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={checkingId === h.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCheckNow(h.id);
                  }}
                >
                  <Play className="size-3" />
                  {checkingId === h.id ? "Probando..." : "Probar"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  title="Quitar monitoreo"
                  className="text-muted-foreground hover:text-destructive px-1.5"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDisableMonitor(h.id);
                  }}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
