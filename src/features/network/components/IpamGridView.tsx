"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Radar,
  Plus,
  Sparkles,
  AlertTriangle,
  X,
  Building2,
  ChevronLeft,
  ChevronRight,
  Cpu,
} from "lucide-react";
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

export interface PaginationBlocks {
  blockIndex: number;
  blockCount: number;
  blockLabel: string;
  totalUsableHosts: number;
}

export type EnrichedDiscovered = NonNullable<IpCell["discovered"]> & {
  vendor?: string | null;
  deviceType?: string | null;
  openPorts?: number[];
  suggestedCategory?: string | null;
};

export type EnrichedIpCell = Omit<IpCell, "discovered"> & {
  discovered?: EnrichedDiscovered | null;
};

export type EnrichedSubnetSummary = SubnetSummary & {
  site?: string;
  summary: SubnetSummary["summary"] & {
    totalUsableHosts?: number;
  };
  paginationBlocks?: PaginationBlocks;
};

interface IpamGridViewProps {
  subnets: EnrichedSubnetSummary[];
  activeSubnetId: number | null;
  onSelectSubnet: (id: number) => void;
  cells: EnrichedIpCell[];
  blockIndex?: number;
  onBlockChange?: (blockIndex: number) => void;
  paginationBlocks?: PaginationBlocks;
  scanning: boolean;
  onScanNow: () => void;
  onAutodetect: () => void;
  onOpenNewSubnet: () => void;
  onCellActionSuccess: () => void;
}

function formatBlockOptionLabel(
  cidr: string,
  idx: number,
  totalBlocks: number
): string {
  const m = cidr.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
  if (!m) return `Bloque ${idx + 1} de ${totalBlocks}`;
  const baseInt =
    (((Number(m[1]) << 24) |
      (Number(m[2]) << 16) |
      (Number(m[3]) << 8) |
      Number(m[4])) >>>
      0);
  const blockStart = (baseInt + idx * 256) >>> 0;
  const p3 = `${(blockStart >>> 24) & 255}.${(blockStart >>> 16) & 255}.${(blockStart >>> 8) & 255}`;
  return `Bloque ${idx + 1} de ${totalBlocks} — ${p3}.x`;
}

export function IpamGridView({
  subnets,
  activeSubnetId,
  onSelectSubnet,
  cells,
  blockIndex = 0,
  onBlockChange,
  paginationBlocks,
  scanning,
  onScanNow,
  onAutodetect,
  onOpenNewSubnet,
  onCellActionSuccess,
}: IpamGridViewProps) {
  const [selectedCell, setSelectedCell] = useState<EnrichedIpCell | null>(null);
  const [cellLabel, setCellLabel] = useState("");
  const [cellCategory, setCellCategory] = useState("COMPUTADORA");

  const currentSubnet = subnets.find((s) => s.id === activeSubnetId);
  const effectivePagination = paginationBlocks ?? currentSubnet?.paginationBlocks;
  const blockCount = effectivePagination?.blockCount ?? 1;
  const currentTotalUsable =
    effectivePagination?.totalUsableHosts ??
    currentSubnet?.summary.totalUsableHosts ??
    (cells.length || 254);

  const blockOptions = useMemo(() => {
    if (!currentSubnet || blockCount <= 1) return [];
    return Array.from({ length: blockCount }, (_, i) => ({
      value: i,
      label: formatBlockOptionLabel(currentSubnet.cidr, i, blockCount),
    }));
  }, [currentSubnet, blockCount]);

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
          const totalHosts =
            s.summary.totalUsableHosts ??
            s.paginationBlocks?.totalUsableHosts ??
            254;
          const siteName = s.site || "Principal";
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
              <span className="font-semibold flex items-center gap-1.5">
                <span>{s.name}</span>
                <span className="text-[10px] font-normal opacity-80 px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">
                  {siteName}
                </span>
              </span>
              <span className="font-mono text-[11px] opacity-80">
                {s.cidr}
                {s.vlanId ? ` · VLAN ${s.vlanId}` : ""} · {s.summary.usedCount}/
                {totalHosts}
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
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-base text-foreground">
                  {currentSubnet.name}{" "}
                  <span className="font-mono text-sm text-muted-foreground">
                    ({currentSubnet.cidr})
                  </span>
                </h2>
                <Badge variant="secondary" className="gap-1">
                  <Building2 className="size-3" />
                  Sede: {currentSubnet.site || "Principal"}
                </Badge>
                {currentSubnet.vlanId && (
                  <Badge variant="outline">VLAN {currentSubnet.vlanId}</Badge>
                )}
                <Badge variant="outline" className="font-mono">
                  {currentSubnet.summary.usedCount}/{currentTotalUsable} IPs
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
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
              {scanning
                ? `Escaneando ${cells.length || currentTotalUsable} IPs...`
                : blockCount > 1
                  ? `Escanear bloque ${blockIndex + 1}/${blockCount}`
                  : "Escanear subred ahora"}
            </Button>
          </div>

          {/* Paginador de bloques (/16 a /23) */}
          {blockCount > 1 && onBlockChange && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
              <span className="font-medium text-foreground font-mono">
                Bloque {blockIndex + 1} de {blockCount} —{" "}
                {effectivePagination?.blockLabel || ""}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={blockIndex <= 0}
                  onClick={() => {
                    setSelectedCell(null);
                    onBlockChange(Math.max(0, blockIndex - 1));
                  }}
                >
                  <ChevronLeft className="size-3.5" />
                  Anterior
                </Button>
                <div className="w-56">
                  <NativeSelect
                    value={String(blockIndex)}
                    onChange={(e) => {
                      setSelectedCell(null);
                      onBlockChange(Number(e.target.value));
                    }}
                  >
                    {blockOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={blockIndex >= blockCount - 1}
                  onClick={() => {
                    setSelectedCell(null);
                    onBlockChange(Math.min(blockCount - 1, blockIndex + 1));
                  }}
                >
                  Siguiente
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          )}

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

          {/* Dynamic CIDR Block IP Grid */}
          <div className="grid grid-cols-10 sm:grid-cols-16 md:grid-cols-20 lg:grid-cols-26 gap-1">
            {cells.map((cell) => {
              const label =
                cell.assets[0]?.name ||
                cell.reservation?.label ||
                cell.discovered?.deviceType ||
                cell.state;
              const fpHint = cell.discovered?.vendor
                ? ` (${cell.discovered.vendor})`
                : "";
              return (
                <Tooltip key={cell.ip}>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => {
                        setSelectedCell(cell);
                        setCellLabel(
                          cell.reservation?.label ||
                            (cell.state === "ROGUE"
                              ? cell.discovered?.hostname || ""
                              : "")
                        );
                        const suggested = cell.discovered?.suggestedCategory;
                        const isValidCategory = ASSET_CATEGORIES.some(
                          (c) => c.value === suggested
                        );
                        setCellCategory(
                          isValidCategory && suggested
                            ? suggested
                            : "COMPUTADORA"
                        );
                      }}
                      className={`h-7 rounded text-[11px] font-mono tabular-nums flex items-center justify-center transition-transform hover:scale-105 cursor-pointer ${CELL_COLORS[cell.state]}`}
                    >
                      .{cell.octet}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <span className="font-mono">{cell.ip}</span> — {label}
                    {fpHint}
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
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-mono font-semibold text-sm">
                {selectedCell.ip}
              </h3>
              <Badge variant="outline">{selectedCell.state}</Badge>
              {selectedCell.discovered?.deviceType && (
                <Badge variant="secondary" className="font-mono gap-1">
                  <Cpu className="size-3" />
                  {selectedCell.discovered.deviceType}
                </Badge>
              )}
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
            <div className="text-xs text-muted-foreground rounded-lg border border-border bg-muted/20 p-3 font-mono space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  Ping:{" "}
                  <strong className="text-foreground">
                    {selectedCell.discovered.latencyMs ?? 1} ms
                  </strong>
                </span>
                <span>
                  MAC:{" "}
                  <strong className="text-foreground">
                    {selectedCell.discovered.macAddress ||
                      "No visible fuera de VLAN"}
                  </strong>
                </span>
                {selectedCell.discovered.vendor && (
                  <span>
                    Fabricante:{" "}
                    <strong className="text-foreground">
                      {selectedCell.discovered.vendor}
                    </strong>
                  </span>
                )}
              </div>

              {(selectedCell.discovered.hostname ||
                (selectedCell.discovered.openPorts &&
                  selectedCell.discovered.openPorts.length > 0)) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                  {selectedCell.discovered.hostname && (
                    <span>
                      Hostname:{" "}
                      <strong className="text-foreground">
                        {selectedCell.discovered.hostname}
                      </strong>
                    </span>
                  )}
                  {selectedCell.discovered.openPorts &&
                    selectedCell.discovered.openPorts.length > 0 && (
                      <span>
                        Puertos TCP abiertos:{" "}
                        <strong className="text-foreground">
                          {selectedCell.discovered.openPorts
                            .map((p) => `:${p}`)
                            .join(", ")}
                        </strong>
                      </span>
                    )}
                </div>
              )}
            </div>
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
