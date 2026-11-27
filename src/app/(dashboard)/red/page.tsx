"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Network,
  Radar,
  Plus,
  Sparkles,
  AlertTriangle,
  Server,
  Monitor,
  X,
  Link2,
} from "lucide-react";
import { ASSET_CATEGORIES, getCategoryLabel } from "@/lib/constants";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface SubnetSummary {
  id: number;
  name: string;
  cidr: string;
  vlanId: number | null;
  gateway: string | null;
  dhcpStart: string | null;
  dhcpEnd: string | null;
  lastScanAt: string | null;
  summary: {
    usedCount: number;
    freeCount: number;
    conflictCount: number;
    rogueCount: number;
  };
}

interface IpCell {
  ip: string;
  octet: number;
  state:
    | "GATEWAY"
    | "CONFLICT"
    | "ASSIGNED"
    | "RESERVED"
    | "ROGUE"
    | "DHCP_POOL"
    | "FREE";
  assets: {
    id: number;
    assetCode: string;
    name: string;
    category: string;
    hostState: string;
  }[];
  reservation?: { id: number; label: string; macAddress: string | null } | null;
  discovered?: {
    macAddress: string | null;
    hostname: string | null;
    latencyMs: number | null;
    lastSeenAt: string;
  } | null;
}

interface TopoNode {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  subcategory: string;
  ipAddress: string | null;
  hostState: "UP" | "DOWN" | "UNKNOWN";
  lastLatencyMs: number | null;
  parentAssetId: number | null;
  uplinkPort: string | null;
}

const CELL_COLORS: Record<IpCell["state"], string> = {
  GATEWAY:
    "bg-emerald-600 text-white font-semibold border border-emerald-700/30",
  CONFLICT:
    "bg-rose-600 text-white font-semibold animate-pulse border border-rose-700/30",
  ASSIGNED:
    "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 font-semibold border border-border",
  RESERVED:
    "bg-sky-600 text-white font-semibold border border-sky-700/30",
  ROGUE:
    "bg-amber-500 text-white font-semibold border border-amber-600/30",
  DHCP_POOL:
    "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/25",
  FREE: "bg-muted/50 text-muted-foreground hover:bg-accent border border-border/60",
};

export default function RedIpamPage() {
  const [tab, setTab] = useState("ipam");
  const [subnets, setSubnets] = useState<SubnetSummary[]>([]);
  const [activeSubnetId, setActiveSubnetId] = useState<number | null>(null);
  const [cells, setCells] = useState<IpCell[]>([]);
  const [scanning, setScanning] = useState(false);
  const [selectedCell, setSelectedCell] = useState<IpCell | null>(null);

  // Modal crear subred
  const [showNewSubnet, setShowNewSubnet] = useState(false);
  const [sName, setSName] = useState("");
  const [sCidr, setSCidr] = useState("192.168.1.0/24");
  const [sVlan, setSVlan] = useState("");
  const [sGw, setSGw] = useState("192.168.1.1");
  const [sDhcpStart, setSDhcpStart] = useState("192.168.1.100");
  const [sDhcpEnd, setSDhcpEnd] = useState("192.168.1.220");

  // Acciones en celda
  const [cellLabel, setCellLabel] = useState("");
  const [cellCategory, setCellCategory] = useState("COMPUTADORA");

  // Topología
  const [nodes, setNodes] = useState<TopoNode[]>([]);
  const [linkChildId, setLinkChildId] = useState("");
  const [linkParentId, setLinkParentId] = useState("");
  const [linkPort, setLinkPort] = useState("");

  const loadSubnets = useCallback(async () => {
    const res = await fetch("/api/ipam/subnets");
    if (res.ok) {
      const list = (await res.json()).subnets || [];
      setSubnets(list);
      if (list.length > 0 && !activeSubnetId) {
        setActiveSubnetId(list[0].id);
      }
    }
  }, [activeSubnetId]);

  const loadGrid = useCallback(async (id: number) => {
    const res = await fetch(`/api/ipam/subnets/${id}`);
    if (res.ok) {
      const d = await res.json();
      setCells(d.cells || []);
    }
  }, []);

  const loadTopology = useCallback(async () => {
    const res = await fetch("/api/ipam/topology");
    if (res.ok) setNodes((await res.json()).nodes || []);
  }, []);

  useEffect(() => {
    loadSubnets();
    loadTopology();
  }, [loadSubnets, loadTopology]);

  useEffect(() => {
    if (activeSubnetId) loadGrid(activeSubnetId);
  }, [activeSubnetId, loadGrid]);

  async function handleScanNow() {
    if (!activeSubnetId) return;
    setScanning(true);
    const res = await fetch(`/api/ipam/subnets/${activeSubnetId}/scan`, {
      method: "POST",
    });
    setScanning(false);
    if (res.ok) {
      toast.success("Escaneo de subred completado");
      await loadSubnets();
      await loadGrid(activeSubnetId);
    } else {
      toast.error((await res.json()).error || "Error al escanear subred");
    }
  }

  async function handleAutodetect() {
    const res = await fetch("/api/ipam/subnets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "autodetect" }),
    });
    if (res.ok) {
      toast.success("Subredes locales detectadas");
      loadSubnets();
    }
  }

  async function handleCreateSubnet(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/ipam/subnets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: sName,
        cidr: sCidr,
        vlanId: sVlan ? Number(sVlan) : null,
        gateway: sGw,
        dhcpStart: sDhcpStart || null,
        dhcpEnd: sDhcpEnd || null,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      toast.success("Subred registrada");
      setShowNewSubnet(false);
      setSName("");
      await loadSubnets();
      setActiveSubnetId(d.subnet.id);
    } else {
      toast.error((await res.json()).error || "Error al crear subred");
    }
  }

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
      loadSubnets();
      loadGrid(activeSubnetId);
      loadTopology();
    }
  }

  async function handleSaveLink(e: React.FormEvent) {
    e.preventDefault();
    if (!linkChildId) return;
    const res = await fetch("/api/ipam/topology", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assetId: Number(linkChildId),
        parentAssetId: linkParentId ? Number(linkParentId) : null,
        uplinkPort: linkPort || null,
      }),
    });
    if (res.ok) {
      toast.success("Conexión física vinculada");
      setLinkChildId("");
      setLinkPort("");
      loadTopology();
    } else {
      toast.error((await res.json()).error || "Error vinculando conexión");
    }
  }

  const currentSubnet = subnets.find((s) => s.id === activeSubnetId);
  const rootNodes = nodes.filter(
    (n) =>
      !n.parentAssetId &&
      (n.category === "RED" || nodes.some((c) => c.parentAssetId === n.id))
  );
  const unlinkedNodes = nodes.filter(
    (n) => !n.parentAssetId && !rootNodes.some((r) => r.id === n.id)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mapa de Red y Direcciones IP (IPAM)"
        description="Cuadrícula visual de 254 IPs por subred, detección de IPs duplicadas o desconocidas y diagrama topológico."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="ipam">
            <Network /> Plan de IPs (Subredes)
          </TabsTrigger>
          <TabsTrigger value="topology">
            <Link2 /> Diagrama Topológico
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ipam" className="space-y-4">
          {/* Subnet Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {subnets.map((s) => {
              const active = activeSubnetId === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setActiveSubnetId(s.id)}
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
            <Button variant="outline" size="sm" onClick={handleAutodetect}>
              <Sparkles className="size-3.5" />
              Auto-detectar red
            </Button>
            <Button size="sm" onClick={() => setShowNewSubnet(true)}>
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

                <Button
                  size="sm"
                  disabled={scanning}
                  onClick={handleScanNow}
                >
                  <Radar
                    className={`size-3.5 ${scanning ? "animate-spin" : ""}`}
                  />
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
                        {currentSubnet.summary.conflictCount} IP(s) duplicada(s) en inventario.
                      </strong>
                    )}
                    {currentSubnet.summary.rogueCount > 0 && (
                      <strong>
                        {currentSubnet.summary.rogueCount} equipo(s) activo(s) sin registrar (haz clic en las celdas ámbar para adoptarlos).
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
                  <span className="size-2.5 rounded-xs bg-amber-500" />{" "}
                  No registrado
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
                    cell.assets[0]?.name ||
                    cell.reservation?.label ||
                    cell.state;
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
        </TabsContent>

        <TabsContent value="topology" className="space-y-4">
          <Card className="p-4">
            <form
              onSubmit={handleSaveLink}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-[200px] space-y-1.5">
                <Label>Equipo conectado</Label>
                <NativeSelect
                  value={linkChildId}
                  onChange={(e) => setLinkChildId(e.target.value)}
                >
                  <option value="">-- Elegir equipo --</option>
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.assetCode} — {n.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex-1 min-w-[200px] space-y-1.5">
                <Label>Se conecta a (Switch / Router / Servidor)</Label>
                <NativeSelect
                  value={linkParentId}
                  onChange={(e) => setLinkParentId(e.target.value)}
                >
                  <option value="">-- Nodo raíz (sin padre) --</option>
                  {nodes
                    .filter(
                      (n) => n.category === "RED" || n.category === "SERVIDOR"
                    )
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.assetCode} — {n.name}
                      </option>
                    ))}
                </NativeSelect>
              </div>
              <div className="w-44 space-y-1.5">
                <Label>Puerto / boca</Label>
                <Input
                  value={linkPort}
                  onChange={(e) => setLinkPort(e.target.value)}
                  placeholder="Ej: Puerto 12 / PoE 4"
                />
              </div>
              <Button type="submit">
                <Link2 className="size-3.5" />
                Vincular
              </Button>
            </form>
          </Card>

          <div className="space-y-4">
            {rootNodes.map((root) => {
              const children = nodes.filter((c) => c.parentAssetId === root.id);
              return (
                <Card key={root.id}>
                  <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border pb-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`size-2.5 rounded-full ${
                          root.hostState === "UP"
                            ? "bg-emerald-500"
                            : root.hostState === "DOWN"
                              ? "bg-rose-500 animate-pulse"
                              : "bg-zinc-400"
                        }`}
                      />
                      <Server className="size-4 text-muted-foreground" />
                      <div>
                        <Link
                          href={`/equipos/${root.id}`}
                          className="text-sm font-semibold hover:underline"
                        >
                          <span className="font-mono text-muted-foreground mr-1.5">
                            {root.assetCode}
                          </span>
                          {root.name}
                        </Link>
                        <p className="text-xs font-mono text-muted-foreground">
                          {root.ipAddress || "Sin IP"} · {root.subcategory}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline">
                      {children.length} conectado(s)
                    </Badge>
                  </CardHeader>

                  {children.length > 0 && (
                    <CardContent className="pt-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pl-4 border-l-2 border-border">
                        {children.map((ch) => (
                          <Link
                            key={ch.id}
                            href={`/equipos/${ch.id}`}
                            className="rounded-lg border border-border bg-muted/20 hover:bg-accent/50 p-3 flex items-start justify-between gap-2 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`size-2 rounded-full shrink-0 ${
                                    ch.hostState === "UP"
                                      ? "bg-emerald-500"
                                      : ch.hostState === "DOWN"
                                        ? "bg-rose-500 animate-pulse"
                                        : "bg-zinc-400"
                                  }`}
                                />
                                <span className="text-xs font-medium truncate">
                                  {ch.name}
                                </span>
                              </div>
                              <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                                {ch.assetCode}
                                {ch.ipAddress ? ` · ${ch.ipAddress}` : ""}
                              </p>
                            </div>
                            {ch.uplinkPort && (
                              <Badge variant="secondary" className="text-[10px]">
                                {ch.uplinkPort}
                              </Badge>
                            )}
                          </Link>
                        ))}
                      </div>
                    </CardContent>
                  )}
                </Card>
              );
            })}

            {unlinkedNodes.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
                    Equipos sin puerto de switch asignado ({unlinkedNodes.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {unlinkedNodes.map((u) => (
                      <Link
                        key={u.id}
                        href={`/equipos/${u.id}`}
                        className="rounded-lg border border-border p-2.5 text-xs flex items-center gap-2 hover:bg-accent/40 transition-colors"
                      >
                        <Monitor className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">
                          <strong className="font-mono">{u.assetCode}</strong> —{" "}
                          {u.name}
                        </span>
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* New Subnet Dialog */}
      <Dialog open={showNewSubnet} onOpenChange={setShowNewSubnet}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar subred / VLAN (/24)</DialogTitle>
            <DialogDescription>
              Define el segmento IP para visualizar y escanear sus 254 direcciones.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubnet} className="space-y-3.5 pt-1">
            <div className="space-y-1.5">
              <Label>Nombre *</Label>
              <Input
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="Ej: Red Cámaras CCTV / VLAN Voz IP"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Rango CIDR (/24) *</Label>
                <Input
                  required
                  value={sCidr}
                  onChange={(e) => setSCidr(e.target.value)}
                  placeholder="192.168.30.0/24"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>VLAN ID</Label>
                <Input
                  type="number"
                  value={sVlan}
                  onChange={(e) => setSVlan(e.target.value)}
                  placeholder="Ej: 30"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Gateway</Label>
              <Input
                value={sGw}
                onChange={(e) => setSGw(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>DHCP inicio</Label>
                <Input
                  value={sDhcpStart}
                  onChange={(e) => setSDhcpStart(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>DHCP fin</Label>
                <Input
                  value={sDhcpEnd}
                  onChange={(e) => setSDhcpEnd(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowNewSubnet(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Guardar subred</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
