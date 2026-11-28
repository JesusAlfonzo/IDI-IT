"use client";

import React from "react";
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
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Eventos que disparan notificaciones</CardTitle>
        <CardDescription>
          Elige qué situaciones deben avisarte automáticamente
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="divide-y divide-border rounded-lg border border-border">
          {Object.entries(EVENT_LABELS).map(([key, meta]) => (
            <div
              key={key}
              className="flex items-center justify-between gap-4 p-3"
            >
              <div>
                <p className="text-xs font-medium text-foreground">
                  {meta.label}
                </p>
                <p className="text-[11px] text-muted-foreground">{meta.desc}</p>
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

        <div className="border-t border-border pt-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <Label>Horario de silencio nocturno</Label>
              <p className="text-xs text-muted-foreground">
                Durante la noche solo pasan alertas de prioridad CRÍTICA
              </p>
            </div>
            <Switch
              checked={quietHours.enabled}
              onCheckedChange={(v) =>
                onQuietHoursChange({ ...quietHours, enabled: v })
              }
            />
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span>Desde las</span>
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
            <span>:00 hasta las</span>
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
  );
}
