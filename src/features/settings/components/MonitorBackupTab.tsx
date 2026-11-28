"use client";

import React from "react";
import { Activity, Database } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <Card className="xl:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="size-4 text-muted-foreground" />
            Monitoreo activo de red
          </CardTitle>
          <CardDescription>
            Umbrales de verificación y respuesta automática ante caídas de equipos críticos
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>
              Fallos consecutivos antes de alertar (evita falsas alarmas)
            </Label>
            <div className="flex items-center gap-3">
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
              <span className="text-xs text-muted-foreground">
                intentos fallidos seguidos antes de marcar estado CAÍDO
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-muted/20 p-3.5">
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-foreground">
                Gestión automática de incidentes críticos
              </p>
              <p className="text-xs text-muted-foreground">
                Abrir ticket CRÍTICO automáticamente cuando un equipo crítico
                caiga (y cerrarlo al volver)
              </p>
            </div>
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
        </CardContent>
      </Card>

      <Card className="xl:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="size-4 text-muted-foreground" />
            Copias de respaldo locales
          </CardTitle>
          <CardDescription>
            Respaldo automático de base de datos y adjuntos del sistema
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Programación diaria</span>
              <span className="font-medium text-foreground">03:00 am</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Retención histórica</span>
              <span className="font-medium text-foreground">Últimos 14 días</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Directorio destino</span>
              <code className="font-mono text-foreground">backups/</code>
            </div>
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed">
            El sistema genera un respaldo diario a las 3:00 am en la carpeta{" "}
            <code className="font-mono text-foreground">backups/</code> y
            conserva los últimos 14 días. Se recomienda sincronizar esa carpeta
            con almacenamiento externo.
          </p>

          <Button variant="outline" onClick={() => onTestChannel("BACKUP")}>
            Ejecutar respaldo ahora mismo
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
