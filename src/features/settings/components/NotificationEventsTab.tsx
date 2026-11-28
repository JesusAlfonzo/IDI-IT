"use client";

import React from "react";
import { Bell, Moon } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import type {
  QuietHoursConfig,
  SaveSettingsHandler,
} from "@/features/settings/types";

const EVENT_LABELS: Record<string, { label: string; desc: string }> = {
  TICKET_NEW: {
    label: "Ticket nuevo",
    desc: "Cuando se crea un ticket normal",
  },
  TICKET_CRITICAL: {
    label: "Ticket CRÍTICO",
    desc: "Avisa por Telegram y Gmail inmediatamente",
  },
  SLA_WARNING: {
    label: "SLA por vencer (75%)",
    desc: "Cuando queda poco tiempo para resolver",
  },
  SLA_BREACH: {
    label: "SLA vencido",
    desc: "Cuando un ticket supera su plazo",
  },
  HOST_DOWN: {
    label: "Equipo caído en red",
    desc: "Cuando un equipo deja de responder",
  },
  HOST_UP: {
    label: "Equipo recuperado",
    desc: "Cuando vuelve a responder",
  },
  DAILY_DIGEST: {
    label: "Resumen diario (7:30 am)",
    desc: "Pendientes, renovaciones y stock bajo",
  },
  BACKUP_FAIL: {
    label: "Fallo de respaldo diario",
    desc: "Si falla la copia automática de la BD",
  },
  RENEWAL_DUE: {
    label: "Renovaciones próximas (60/30/7 días)",
    desc: "Licencias, contratos y garantías por vencer",
  },
  CONTRACT_NOTICE: {
    label: "Fecha límite de preaviso",
    desc: "Aviso antes de renovación automática de contratos",
  },
  STOCK_LOW: {
    label: "Stock bajo mínimo",
    desc: "Cuando un repuesto o tóner llega a su mínimo",
  },
  LICENSE_OVERUSE: {
    label: "Exceso de puestos en licencias",
    desc: "Más puestos ocupados que contratados",
  },
  PASSWORD_ROTATION: {
    label: "Rotación de contraseñas",
    desc: "Recordatorio para cambiar claves periódicas",
  },
  AGENT_NEW_ASSET: {
    label: "Agente: Nueva PC registrada",
    desc: "Cuando el agente detecta y crea una PC nueva",
  },
  AGENT_HW_CHANGE: {
    label: "Agente: Cambio físico de hardware",
    desc: "Disminución de RAM, cambio de CPU o disco",
  },
  AGENT_DISK_ALERT: {
    label: "Agente: Disco lleno (<10%) o fallo SMART",
    desc: "Riesgo de falta de espacio o daño físico",
  },
  AGENT_AV_OFF: {
    label: "Agente: Antivirus desactivado",
    desc: "Cuando una PC Windows tiene el antivirus apagado",
  },
  AGENT_UPTIME: {
    label: "Agente: Más de 15 días sin reiniciar",
    desc: "PCs que necesitan reinicio preventivo",
  },
  IP_CONFLICT_OR_ROGUE: {
    label: "Red: IP duplicada o equipo desconocido",
    desc: "Detectado al escanear subredes en IPAM",
  },
};

interface NotificationEventsTabProps {
  notifyEvents: Record<string, boolean>;
  onNotifyEventsChange: (events: Record<string, boolean>) => void;
  quietHours: QuietHoursConfig;
  onQuietHoursChange: (quietHours: QuietHoursConfig) => void;
  saving: boolean;
  onSave: SaveSettingsHandler;
}

export function NotificationEventsTab({
  notifyEvents,
  onNotifyEventsChange,
  quietHours,
  onQuietHoursChange,
  saving,
  onSave,
}: NotificationEventsTabProps) {
  const entries = Object.entries(EVENT_LABELS);
  const enabledCount = entries.filter(([key]) => Boolean(notifyEvents[key])).length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <Card className="xl:col-span-8">
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Bell className="size-4 text-muted-foreground" />
              Eventos que disparan notificaciones
            </CardTitle>
            <CardDescription>
              Elige qué situaciones operativas deben avisarte automáticamente por tus canales activos
            </CardDescription>
          </div>
          <Badge variant="secondary" className="tabular-nums shrink-0">
            {enabledCount} de {entries.length} activos
          </Badge>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {entries.map(([key, meta]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/15 p-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground">
                    {meta.label}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {meta.desc}
                  </p>
                </div>
                <Switch
                  checked={Boolean(notifyEvents[key])}
                  onCheckedChange={(v) =>
                    onNotifyEventsChange({ ...notifyEvents, [key]: v })
                  }
                />
              </div>
            ))}
          </div>

          <Button
            disabled={saving}
            onClick={() =>
              onSave(
                { notifyEvents, quietHours },
                "Preferencias de alertas guardadas."
              )
            }
          >
            Guardar preferencias
          </Button>
        </CardContent>
      </Card>

      <Card className="xl:col-span-4 xl:sticky xl:top-20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Moon className="size-4 text-muted-foreground" />
            Horario de silencio nocturno
          </CardTitle>
          <CardDescription>
            Filtra notificaciones no urgentes durante las horas de descanso
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3">
            <div>
              <Label>Activar silencio nocturno</Label>
              <p className="text-xs text-muted-foreground mt-0.5">
                Durante la noche solo pasan alertas CRÍTICAS
              </p>
            </div>
            <Switch
              checked={quietHours.enabled}
              onCheckedChange={(v) =>
                onQuietHoursChange({ ...quietHours, enabled: v })
              }
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Ventana horaria (24 h)</Label>
            <div className="flex items-center gap-2 text-xs">
              <span>Desde</span>
              <Input
                type="number"
                min={0}
                max={23}
                value={quietHours.startHour}
                onChange={(e) =>
                  onQuietHoursChange({
                    ...quietHours,
                    startHour: Number(e.target.value),
                  })
                }
                className="w-20"
              />
              <span>:00 hasta</span>
              <Input
                type="number"
                min={0}
                max={23}
                value={quietHours.endHour}
                onChange={(e) =>
                  onQuietHoursChange({
                    ...quietHours,
                    endHour: Number(e.target.value),
                  })
                }
                className="w-20"
              />
              <span>:00</span>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground leading-relaxed">
            Los tickets de prioridad <strong className="text-foreground">CRÍTICA</strong>, caídas de infraestructura clave y fallos de respaldo omiten el silencio nocturno para garantizar continuidad operativa.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
