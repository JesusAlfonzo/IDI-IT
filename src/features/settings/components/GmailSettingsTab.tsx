"use client";

import React, { useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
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
import type {
  SaveSettingsHandler,
  TestChannelHandler,
} from "@/features/settings/types";

interface GmailSettingsTabProps {
  smtpUser: string;
  onSmtpUserChange: (value: string) => void;
  smtpConfigured: boolean;
  saving: boolean;
  onSave: SaveSettingsHandler;
  onTestChannel: TestChannelHandler;
}

export function GmailSettingsTab({
  smtpUser,
  onSmtpUserChange,
  smtpConfigured,
  saving,
  onSave,
  onTestChannel,
}: GmailSettingsTabProps) {
  const [smtpPass, setSmtpPass] = useState("");

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <Card className="xl:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="size-4 text-muted-foreground" />
            Correo electrónico (Gmail / Google Workspace)
          </CardTitle>
          <CardDescription>
            Envío automático de alertas críticas, reportes ejecutivos y resúmenes diarios por SMTP seguro
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Correo Gmail / Google Workspace</Label>
              <Input
                type="email"
                value={smtpUser}
                onChange={(e) => onSmtpUserChange(e.target.value)}
                placeholder="tu-correo@empresa.com"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label>Contraseña de aplicación</Label>
                {smtpConfigured && (
                  <StatusBadge tone="success">Configurada</StatusBadge>
                )}
              </div>
              <Input
                type="password"
                value={smtpPass}
                onChange={(e) => setSmtpPass(e.target.value)}
                placeholder={
                  smtpConfigured ? "••••••••••••••••" : "16 caracteres de Google"
                }
                className="font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              disabled={saving}
              onClick={async () => {
                const ok = await onSave(
                  {
                    smtp: {
                      user: smtpUser,
                      appPassword: smtpPass || undefined,
                    },
                  },
                  "Gmail guardado."
                );
                if (ok) setSmtpPass("");
              }}
            >
              Guardar Gmail
            </Button>
            <Button variant="outline" onClick={() => onTestChannel("EMAIL")}>
              Enviar correo de prueba
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="xl:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldCheck className="size-4 text-muted-foreground" />
            Estado del servicio y guía de configuración
          </CardTitle>
          <CardDescription>
            Credenciales dedicadas sin exponer la contraseña principal de tu cuenta
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Estado SMTP</span>
              <StatusBadge tone={smtpConfigured ? "success" : "warning"}>
                {smtpConfigured ? "Activo" : "Pendiente"}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Cuenta remitente</span>
              <span className="font-mono text-foreground truncate">
                {smtpUser || "Sin definir"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Servidor / Cifrado</span>
              <span className="font-mono text-foreground">
                smtp.gmail.com · TLS
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-1.5">
            <p className="font-semibold text-foreground">
              Cómo obtener la Contraseña de aplicación en Google:
            </p>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground leading-relaxed">
              <li>Activa la verificación en 2 pasos en tu cuenta Google.</li>
              <li>
                Entra a <strong>myaccount.google.com/apppasswords</strong> y crea
                una clave llamada &ldquo;IDI-IT&rdquo;.
              </li>
              <li>
                Pega en el formulario los 16 caracteres generados (nunca uses tu
                contraseña habitual).
              </li>
            </ol>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
