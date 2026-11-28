"use client";

import React from "react";
import Link from "next/link";
import { Plus, LifeBuoy } from "lucide-react";
import { formatDateES } from "@shared/constants";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TabsContent } from "@/components/ui/tabs";
import type { AssetDetail } from "../../types";

export function AssetVaultTab({ asset }: { asset: AssetDetail }) {
  if (!asset.vaultItems) return null;

  return (
    <TabsContent value="vault">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Credenciales vinculadas en Bóveda</CardTitle>
          <Button variant="outline" size="xs" asChild>
            <Link href="/boveda">Abrir Bóveda →</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {asset.vaultItems.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No hay contraseñas vinculadas a este equipo en la Bóveda.
            </p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {asset.vaultItems.map((v) => (
                <div
                  key={v.id}
                  className="py-2.5 flex items-center justify-between"
                >
                  <div>
                    <span className="font-medium text-foreground">
                      {v.title}
                    </span>
                    {v.username && (
                      <span className="font-mono text-muted-foreground ml-2">
                        ({v.username})
                      </span>
                    )}
                  </div>
                  <Button variant="ghost" size="xs" asChild>
                    <Link href="/boveda">Revelar</Link>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </TabsContent>
  );
}

export function AssetMaintenancesTab({ asset }: { asset: AssetDetail }) {
  return (
    <TabsContent value="maint">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Historial de Mantenimientos</CardTitle>
          <Button size="xs" asChild>
            <Link href={`/mantenimientos?assetId=${asset.id}`}>
              <Plus className="size-3.5" />
              Registrar mantenimiento
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {asset.maintenances.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Sin mantenimientos registrados aún.
            </p>
          ) : (
            <div className="space-y-2.5">
              {asset.maintenances.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-border bg-muted/20 p-3.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      {m.type} · {m.status}
                    </span>
                    <span className="text-muted-foreground">
                      {formatDateES(m.scheduledDate)}
                    </span>
                  </div>
                  <p className="text-foreground/90">{m.description}</p>
                  {m.technician && (
                    <p className="text-muted-foreground">
                      Técnico: {m.technician.name}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {asset.stockMovements && asset.stockMovements.length > 0 && (
            <div className="pt-4 border-t border-border space-y-2">
              <p className="text-xs font-semibold">
                Repuestos y consumibles instalados
              </p>
              {asset.stockMovements.map((sm) => (
                <div
                  key={sm.id}
                  className="flex justify-between rounded-md border border-border bg-muted/30 px-3 py-2 text-xs"
                >
                  <span>
                    <strong>{sm.quantity}×</strong> {sm.item.sku} —{" "}
                    {sm.item.name} ({sm.location.name})
                  </span>
                  <span className="text-muted-foreground">
                    {formatDateES(sm.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </TabsContent>
  );
}

export function AssetAssignmentsTicketsTab({ asset }: { asset: AssetDetail }) {
  return (
    <TabsContent value="assign">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Actas de Entrega</CardTitle>
            <Button variant="ghost" size="xs" asChild>
              <Link href="/personal">Nueva asignación →</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {asset.assignments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Sin actas registradas.
              </p>
            ) : (
              asset.assignments.map((asg) => (
                <div
                  key={asg.id}
                  className="rounded-lg border border-border p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      <span className="font-mono mr-1.5">{asg.actaNumber}</span>
                      {asg.employee.fullName}
                    </p>
                    <p className="text-muted-foreground mt-0.5">
                      Entregado: {formatDateES(asg.assignedDate)}
                      {asg.returnedDate
                        ? ` · Devuelto: ${formatDateES(asg.returnedDate)}`
                        : " · Vigente"}
                    </p>
                  </div>
                  <Button variant="outline" size="xs" asChild>
                    <Link href={`/actas/${asg.id}`}>Ver acta</Link>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2">
              <LifeBuoy className="size-4 text-rose-500" />
              Tickets Reportados
            </CardTitle>
            <Button variant="ghost" size="xs" asChild>
              <Link href="/tickets">Ver todos →</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {asset.tickets.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Este equipo no tiene fallas reportadas.
              </p>
            ) : (
              asset.tickets.map((t) => (
                <Link
                  key={t.id}
                  href={`/tickets/${t.id}`}
                  className="block rounded-lg border border-border p-3 hover:bg-accent/40 transition-colors text-xs"
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-foreground truncate">
                      <span className="font-mono text-muted-foreground mr-1.5">
                        {t.ticketCode}
                      </span>
                      {t.title}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {t.status}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mt-1">
                    Prioridad: {t.priority} · {formatDateES(t.createdAt)}
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </TabsContent>
  );
}
