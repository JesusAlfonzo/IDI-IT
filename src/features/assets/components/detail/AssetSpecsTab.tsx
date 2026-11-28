"use client";

import React from "react";
import Link from "next/link";
import {
  CATEGORY_SPEC_FIELDS,
  getCategoryLabel,
  formatDateES,
} from "@shared/constants";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TabsContent } from "@/components/ui/tabs";
import type { AssetDetail } from "../../types";

export function AssetSpecsTab({ asset }: { asset: AssetDetail }) {
  const specDefs = CATEGORY_SPEC_FIELDS[asset.category] || [];

  return (
    <TabsContent value="specs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Información General</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid grid-cols-2 gap-y-2.5 text-xs">
              <dt className="text-muted-foreground">Categoría</dt>
              <dd className="font-medium text-right">
                {getCategoryLabel(asset.category)} ({asset.subcategory})
              </dd>
              <dt className="text-muted-foreground">Marca / Modelo</dt>
              <dd className="font-medium text-right">
                {[asset.brand, asset.model].filter(Boolean).join(" ") || "—"}
              </dd>
              <dt className="text-muted-foreground">Número de Serial</dt>
              <dd className="font-mono font-medium text-right">
                {asset.serialNumber || "—"}
              </dd>
              <dt className="text-muted-foreground">Departamento</dt>
              <dd className="font-medium text-right">
                {asset.department?.name || "—"}
              </dd>
              <dt className="text-muted-foreground">Responsable</dt>
              <dd className="font-medium text-right">
                {asset.assignedEmployee?.fullName || "Sin asignar"}
              </dd>
              <dt className="text-muted-foreground">Ubicación física</dt>
              <dd className="font-medium text-right">
                {asset.location || "—"}
              </dd>
              <dt className="text-muted-foreground">Fecha de compra</dt>
              <dd className="text-right">{formatDateES(asset.purchaseDate)}</dd>
              <dt className="text-muted-foreground">Vence garantía</dt>
              <dd className="font-medium text-right">
                {formatDateES(asset.warrantyExpiry)}
              </dd>
              <dt className="text-muted-foreground">Proveedor</dt>
              <dd className="text-right">{asset.supplier || "—"}</dd>
              <dt className="text-muted-foreground">Costo</dt>
              <dd className="tabular-nums text-right">
                {asset.purchaseCost
                  ? `${Number(asset.purchaseCost).toFixed(2)} ${asset.currency || "USD"}`
                  : "—"}
              </dd>
              <dt className="text-muted-foreground">Conexión de red</dt>
              <dd className="text-right">
                {asset.parentAsset ? (
                  <Link
                    href={`/equipos/${asset.parentAsset.id}`}
                    className="font-medium hover:underline"
                  >
                    {asset.parentAsset.assetCode} ({asset.parentAsset.name})
                    {asset.uplinkPort ? ` · ${asset.uplinkPort}` : ""}
                  </Link>
                ) : (
                  <Link
                    href="/red"
                    className="text-muted-foreground hover:text-foreground"
                  >
                    Vincular en Mapa de Red →
                  </Link>
                )}
              </dd>
            </dl>

            {asset.agentLastSeenAt && asset.agentSnapshot && (
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs space-y-1">
                <p className="font-medium text-foreground">
                  Agente Windows · Último reporte {formatDateES(asset.agentLastSeenAt)}
                </p>
                <p className="text-muted-foreground">
                  Usuario:{" "}
                  <strong className="text-foreground">
                    {asset.agentSnapshot.loggedUser || "—"}
                  </strong>{" "}
                  · Antivirus:{" "}
                  <strong
                    className={
                      asset.agentSnapshot.avActive === false
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }
                  >
                    {asset.agentSnapshot.avActive === false
                      ? "Apagado"
                      : asset.agentSnapshot.avName || "Activo"}
                  </strong>{" "}
                  · Encendido:{" "}
                  <strong className="text-foreground">
                    {asset.agentSnapshot.uptimeDays ?? 0} días
                  </strong>
                  {asset.agentSnapshot.bitlockerProtected ? " · BitLocker activo" : ""}
                </p>
              </div>
            )}

            {asset.notes && (
              <div className="pt-3 border-t border-border">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Notas
                </p>
                <p className="text-xs text-foreground/90 mt-1 whitespace-pre-line">
                  {asset.notes}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Hardware, Red y Sistema Operativo</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border text-xs">
              {specDefs.map((f) => (
                <div
                  key={f.key}
                  className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0"
                >
                  <dt className="text-muted-foreground">{f.label}</dt>
                  <dd className="font-medium text-right font-mono">
                    {asset.specs?.[f.key] || "—"}
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>
    </TabsContent>
  );
}
