"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Server, Monitor, Link2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import type { TopoNode } from "@/features/network/types";

interface NetworkTopologyViewProps {
  nodes: TopoNode[];
  onTopologyUpdated: () => void;
}

export function NetworkTopologyView({
  nodes,
  onTopologyUpdated,
}: NetworkTopologyViewProps) {
  const [linkChildId, setLinkChildId] = useState("");
  const [linkParentId, setLinkParentId] = useState("");
  const [linkPort, setLinkPort] = useState("");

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
      onTopologyUpdated();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Error vinculando conexión");
    }
  }

  const rootNodes = nodes.filter(
    (n) =>
      !n.parentAssetId &&
      (n.category === "RED" || nodes.some((c) => c.parentAssetId === n.id))
  );
  const unlinkedNodes = nodes.filter(
    (n) => !n.parentAssetId && !rootNodes.some((r) => r.id === n.id)
  );

  return (
    <div className="space-y-4">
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
                <Badge variant="outline">{children.length} conectado(s)</Badge>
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
    </div>
  );
}
