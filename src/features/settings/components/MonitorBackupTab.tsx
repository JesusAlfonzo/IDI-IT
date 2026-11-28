"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  MonitorConfig,
  SaveSettingsHandler,
  TestChannelHandler,
} from "@/features/settings/types";

interface MonitorBackupTabProps {
  monitorConfig: MonitorConfig;
  onMonitorConfigChange: (config: MonitorConfig) => void;
  saving: boolean;
  onSave: SaveSettingsHandler;
  onTestChannel: TestChannelHandler;
}

export function MonitorBackupTab({
  monitorConfig,
  onMonitorConfigChange,
  saving,
  onSave,
  onTestChannel,
}: MonitorBackupTabProps) {
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Monitoreo de red y copias de respaldo</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label>
              Fallos consecutivos antes de alertar (evita falsas alarmas)
            </Label>
            <Input
              type="number"
              min={1}
              max={10}
              value={monitorConfig.failThreshold}
              onChange={(e) =>
                onMonitorConfigChange({
                  ...monitorConfig,
                  failThreshold: Number(e.target.value),
                })
              }
              className="w-28"
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <span className="text-xs pr-3">
              Abrir ticket CRÍTICO automáticamente cuando un equipo crítico
              caiga (y cerrarlo al volver)
            </span>
            <Switch
              checked={monitorConfig.autoTicketCritical}
              onCheckedChange={(v) =>
                onMonitorConfigChange({
                  ...monitorConfig,
                  autoTicketCritical: v,
                })
              }
            />
          </div>
          <Button
            disabled={saving}
            onClick={() =>
              onSave(
                { monitorConfig },
                "Configuración de monitoreo guardada."
              )
            }
          >
            Guardar monitoreo
          </Button>
        </div>

        <div className="border-t border-border pt-5 space-y-2.5">
          <h3 className="text-sm font-semibold">
            Respaldo automático de base de datos y adjuntos
          </h3>
          <p className="text-xs text-muted-foreground">
            El sistema genera un respaldo diario a las 3:00 am en la carpeta{" "}
            <code className="font-mono text-foreground">backups/</code> y
            conserva los últimos 14 días.
          </p>
          <Button variant="outline" onClick={() => onTestChannel("BACKUP")}>
            Ejecutar respaldo ahora mismo
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
