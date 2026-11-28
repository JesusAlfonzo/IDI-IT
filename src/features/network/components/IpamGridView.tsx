"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Radar, Plus, Sparkles, AlertTriangle, X } from "lucide-react";
import { ASSET_CATEGORIES, getCategoryLabel } from "@shared/constants";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  CELL_COLORS,
  type IpCell,
  type SubnetSummary,
} from "@/features/network/types";

interface IpamGridViewProps {
  subnets: SubnetSummary[];
  activeSubnetId: number | null;
  onSelectSubnet: (id: number) => void;
  cells: IpCell[];
  scanning: boolean;
  onScanNow: () => void;
  onAutodetect: () => void;
  onOpenNewSubnet: () => void;
  onCellActionSuccess: () => void;
}

export function IpamGridView({
  subnets,
  activeSubnetId,
  onSelectSubnet,
  cells,
  scanning,
  onScanNow,
  onAutodetect,
  onOpenNewSubnet,
  onCellActionSuccess,
}: IpamGridViewProps) {
  const [selectedCell, setSelectedCell] = useState<IpCell | null>(null);
  const [cellLabel, setCellLabel] = useState("");
  const [cellCategory, setCellCategory] = useState("COMPUTADORA");

  const currentSubnet = subnets.find((s) => s.id === activeSubnetId);

  async function handleCellAction(action: "reserve" | "adopt_rogue") {
    if (!selectedCell || !activeSubnetId || !cellLabel.trim()) return;
    const res = await fetch("/api/ipam/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        subnetId: activeSubnetId,
        ipAddress: selectedCell.ip,
        label: cellLabel.trim(),
        macAddress: selectedCell.discovered?.macAddress || null,
        category: cellCategory,
      }),
    });
    if (res.ok) {
      toast.success(
        action === "adopt_rogue"
          ? "Equipo incorporado al inventario"
          : "Reserva IP guardada"
      );
      setSelectedCell(null);
      setCellLabel("");
      onCellActionSuccess();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Error al procesar la acción sobre la IP");
    }
  }

  return (
    <div className="space-y-4">
      {/* Subnet Selector */}
      <div className="flex flex-wrap items-center gap-2">
        {subnets.map((s) => {
          const active = activeSubnetId === s.id;
          return (
            <button
              key={s.id}
              onClick={() => {
                setSelectedCell(null);
                onSelectSubnet(s.id);
              }}
              className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                active
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground border-border hover:bg-accent"
              }`}
            >
              <span className="font-semibold block">{s.name}</span>
              <span className="font-mono text-[11px] opacity-80">
                {s.cidr}
                {s.vlanId ? ` · VLAN ${s.vlanId}` : ""} ·{" "}
                {s.summary.usedCount}/254
              </span>
            </button>
          );
        })}
        <Button variant="outline" size="sm" onClick={onAutodetect}>
          <Sparkles className="size-3.5" />
          Auto-detectar red
        </Button>
        <Button size="sm" onClick={onOpenNewSubnet}>
          <Plus className="size-3.5" />
          Nueva subred
        </Button>
      </div>

      {currentSubnet && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-base text-foreground">
                {currentSubnet.name}{" "}
                <span className="font-mono text-sm text-muted-foreground">
                  ({currentSubnet.cidr})
                </span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Gateway:{" "}
                <code className="font-mono text-foreground">
                  {currentSubnet.gateway || "—"}
                </code>
                {currentSubnet.dhcpStart
                  ? ` · DHCP: ${currentSubnet.dhcpStart} – ${currentSubnet.dhcpEnd}`
                  : ""}
                {currentSubnet.lastScanAt
                  ? ` · Último escaneo: ${new Date(currentSubnet.lastScanAt).toLocaleString("es-ES")}`
                  : " · Sin escanear aún"}
              </p>
            </div>

            <Button size="sm" disabled={scanning} onClick={onScanNow}>
              <Radar className={`size-3.5 ${scanning ? "animate-spin" : ""}`} />
              {scanning ? "Escaneando 254 IPs..." : "Escanear subred ahora"}
            </Button>
          </div>

          {(currentSubnet.summary.conflictCount > 0 ||
            currentSubnet.summary.rogueCount > 0) && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" />
              <span>
                {currentSubnet.summary.conflictCount > 0 && (
                  <strong className="text-rose-600 dark:text-rose-400 mr-3">
                    {currentSubnet.summary.conflictCount} IP(s) duplicada(s) en
                    inventario.
                  </strong>
                )}
                {currentSubnet.summary.rogueCount > 0 && (
                  <strong>
                    {currentSubnet.summary.rogueCount} equipo(s) activo(s) sin
                    registrar (haz clic en las celdas ámbar para adoptarlos).
                  </strong>
                )}
              </span>
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-emerald-600" /> Gateway
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-zinc-900 dark:bg-zinc-100" />{" "}
              Inventario
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-sky-600" /> Reservada
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-amber-500" /> No
              registrado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-rose-600" /> Conflicto
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-amber-500/15 border border-amber-500/40" />{" "}
              DHCP
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-muted border border-border" />{" "}
              Libre
            </span>
          </div>

          {/* 254 IP Grid */}
          <div className="grid grid-cols-10 sm:grid-cols-16 md:grid-cols-20 lg:grid-cols-26 gap-1">
            {cells.map((cell) => {
              const label =
                cell.assets[0]?.name || cell.reservation?.label || cell.state;
              return (
                <Tooltip key={cell.octet}>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => {
                        setSelectedCell(cell);
                        setCellLabel(cell.reservation?.label || "");
                      }}
                      className={`h-7 rounded text-[11px] font-mono tabular-nums flex items-center justify-center transition-transform hover:scale-105 cursor-pointer ${CELL_COLORS[cell.state]}`}
                    >
                      .{cell.octet}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <span className="font-mono">{cell.ip}</span> — {label}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </Card>
      )}

      {/* Selected Cell Detail */}
      {selectedCell && (
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-mono font-semibold text-sm">
                {selectedCell.ip}
              </h3>
              <Badge variant="outline">{selectedCell.state}</Badge>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setSelectedCell(null)}
            >
              <X className="size-4" />
            </Button>
          </div>

          {selectedCell.assets.length > 0 && (
            <div className="space-y-1.5">
              {selectedCell.assets.map((a) => (
                <Link
                  key={a.id}
                  href={`/equipos/${a.id}`}
                  className="block rounded-lg border border-border bg-muted/40 p-3 text-xs font-medium hover:bg-accent transition-colors"
                >
                  <span className="font-mono text-muted-foreground mr-1.5">
                    {a.assetCode}
                  </span>
                  {a.name} ({getCategoryLabel(a.category)})
                </Link>
              ))}
            </div>
          )}

          {selectedCell.discovered && (
            <p className="text-xs text-muted-foreground rounded-lg border border-border bg-muted/20 p-3 font-mono">
              Respondió ping ({selectedCell.discovered.latencyMs ?? 1} ms) ·
              MAC:{" "}
              <strong className="text-foreground">
                {selectedCell.discovered.macAddress ||
                  "No visible fuera de VLAN"}
              </strong>
            </p>
          )}

          {selectedCell.state === "ROGUE" && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Input
                value={cellLabel}
                onChange={(e) => setCellLabel(e.target.value)}
                placeholder="Nombre del equipo detectado (ej: Impresora Recepción)"
                className="flex-1 min-w-[220px]"
              />
              <div className="w-48">
                <NativeSelect
                  value={cellCategory}
                  onChange={(e) => setCellCategory(e.target.value)}
                >
                  {ASSET_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <Button
                size="sm"
                onClick={() => handleCellAction("adopt_rogue")}
              >
                <Plus className="size-3.5" />
                Incorporar al inventario
              </Button>
            </div>
          )}

          {(selectedCell.state === "FREE" ||
            selectedCell.state === "DHCP_POOL" ||
            selectedCell.state === "RESERVED") && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Input
                value={cellLabel}
                onChange={(e) => setCellLabel(e.target.value)}
                placeholder="Etiqueta para reservar esta IP fija..."
                className="flex-1"
              />
              <Button size="sm" onClick={() => handleCellAction("reserve")}>
                Guardar reserva IP
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
