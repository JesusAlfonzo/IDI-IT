"use client";

import React, { useState } from "react";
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
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Correo electrónico (Gmail / Google Workspace)</CardTitle>
        <CardDescription>
          Envío automático de alertas críticas y resúmenes diarios
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="rounded-lg border border-border bg-muted/40 p-4 text-xs space-y-1">
          <p className="font-semibold text-foreground">
            Cómo obtener la Contraseña de aplicación en Google:
          </p>
          <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
            <li>Activa la verificación en 2 pasos en tu cuenta Google.</li>
            <li>
              Entra a <strong>myaccount.google.com/apppasswords</strong> y crea
              una clave llamada &ldquo;IDI-IT&rdquo;.
            </li>
            <li>
              Pega abajo los 16 caracteres generados (no tu contraseña
              habitual).
            </li>
          </ol>
        </div>

        <div className="space-y-3.5">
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
            <div className="flex items-center justify-between">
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
          <div className="flex flex-wrap gap-2">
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
        </div>
      </CardContent>
    </Card>
  );
}
