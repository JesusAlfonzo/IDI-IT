"use client";

import React from "react";
import Link from "next/link";
import {
  Copy,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Plus,
  QrCode,
  Search,
  Trash2,
} from "lucide-react";
import { VAULT_KINDS } from "@shared/constants";
import { EmptyState } from "@/components/shared/empty-state";
import { CardListSkeleton } from "@/components/shared/loading-skeleton";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type {
  AccessHistoryModalState,
  RevealedData,
  VaultItemRow,
} from "@/features/vault/types";

interface VaultCredentialsListProps {
  items: VaultItemRow[];
  loading: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  revealed: Record<number, RevealedData>;
  copiedId: number | null;
  onReveal: (itemId: number) => void;
  onHide: (itemId: number) => void;
  onCopy: (item: VaultItemRow) => void;
  onShowWifiQr: (item: VaultItemRow) => void;
  onShowHistory: (state: AccessHistoryModalState) => void;
  onDelete: (id: number, title: string) => void;
  onOpenCreate: () => void;
}

export function VaultCredentialsList({
  items,
  loading,
  search,
  onSearchChange,
  revealed,
  copiedId,
  onReveal,
  onHide,
  onCopy,
  onShowWifiQr,
  onShowHistory,
  onDelete,
  onOpenCreate,
}: VaultCredentialsListProps) {
  return (
    <div className="xl:col-span-9 space-y-3">
      <Card className="p-3">
        <div className="relative">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar por nombre, usuario, IP/host o URL..."
            className="pl-9"
          />
        </div>
      </Card>

      {loading ? (
        <CardListSkeleton count={4} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="Sin credenciales en esta carpeta"
          description="Guarda claves de switches, servidores, cuentas cloud o redes Wi-Fi de forma cifrada."
          action={
            <Button size="sm" onClick={onOpenCreate}>
              <Plus className="size-3.5" />
              Guardar credencial
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const rev = revealed[item.id];
            const kindLabel =
              VAULT_KINDS.find((k) => k.value === item.kind)?.label ||
              item.kind;

            return (
              <Card key={item.id} className="card-interactive p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">
                        {item.title}
                      </span>
                      <Badge variant="outline">{kindLabel}</Badge>
                      <StatusBadge
                        dot={false}
                        tone={
                          item.visibility === "SOLO_ADMIN" ? "warning" : "info"
                        }
                      >
                        {item.visibility === "SOLO_ADMIN"
                          ? "Solo Admin"
                          : "Compartida"}
                      </StatusBadge>
                      {item.rotationDue && (
                        <StatusBadge tone="danger">Rotar clave</StatusBadge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {item.username && (
                        <span>
                          {item.kind === "WIFI" ? "SSID:" : "Usuario:"}{" "}
                          <strong className="text-foreground font-mono">
                            {item.username}
                          </strong>
                        </span>
                      )}
                      {item.host && (
                        <span>
                          Host:{" "}
                          <span className="font-mono text-foreground">
                            {item.host}
                          </span>
                        </span>
                      )}
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-foreground hover:underline"
                        >
                          {item.url}
                        </a>
                      )}
                      {item.asset && (
                        <Link
                          href={`/equipos/${item.asset.id}`}
                          className="text-foreground hover:underline font-mono"
                        >
                          {item.asset.assetCode}
                        </Link>
                      )}
                      <span>Cambiada hace {item.daysSinceChange} d</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {rev ? (
                      <Button size="xs" onClick={() => onHide(item.id)}>
                        <EyeOff className="size-3.5" /> Ocultar (
                        {rev.secondsLeft}s)
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => onReveal(item.id)}
                      >
                        <Eye className="size-3.5" /> Revelar
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => onCopy(item)}
                    >
                      <Copy className="size-3.5" />
                      {copiedId === item.id ? "Copiada" : "Copiar"}
                    </Button>
                    {item.kind === "WIFI" && (
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={() => onShowWifiQr(item)}
                      >
                        <QrCode className="size-3.5" /> QR Wi-Fi
                      </Button>
                    )}
                    {rev && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() =>
                          onShowHistory({
                            title: item.title,
                            rows: rev.accessHistory,
                          })
                        }
                        title="Historial de lecturas"
                      >
                        <History className="size-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onDelete(item.id, item.title)}
                      className="text-destructive hover:text-destructive"
                      title="Eliminar"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>

                {rev && (
                  <div className="rounded-lg border border-border bg-zinc-950 text-zinc-100 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-sm text-emerald-400 select-all break-all">
                        {rev.secret}
                      </span>
                      <span className="text-[11px] text-zinc-400 shrink-0">
                        Fortaleza: {rev.strength.label}
                      </span>
                    </div>
                    {rev.notes && (
                      <p className="text-zinc-300 border-t border-zinc-800 pt-1.5 whitespace-pre-line">
                        {rev.notes}
                      </p>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
