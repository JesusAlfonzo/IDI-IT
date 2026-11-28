"use client";

import React from "react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { NotifLog } from "@/features/settings/types";

interface NotificationLogsTabProps {
  logs: NotifLog[];
}

export function NotificationLogsTab({ logs }: NotificationLogsTabProps) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Últimas 30 notificaciones enviadas</CardTitle>
      </CardHeader>
      {logs.length === 0 ? (
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Aún no se han enviado notificaciones.
          </p>
        </CardContent>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Canal</TableHead>
              <TableHead>Evento</TableHead>
              <TableHead>Destino</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Detalle</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                  {new Date(l.createdAt).toLocaleString("es-ES")}
                </TableCell>
                <TableCell className="text-xs font-medium">
                  {l.channel}
                </TableCell>
                <TableCell className="text-xs">{l.event}</TableCell>
                <TableCell className="text-xs font-mono">
                  {l.recipient}
                </TableCell>
                <TableCell>
                  <StatusBadge
                    tone={l.success ? "success" : "danger"}
                    dot={false}
                  >
                    {l.success ? "OK" : "Error"}
                  </StatusBadge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {l.error || l.message}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
