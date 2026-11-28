"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Link2 } from "lucide-react";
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

interface TelegramSettingsTabProps {
  tgConfigured: boolean;
  tgUsername: string;
  onTgUsernameChange: (value: string) => void;
  myTgLinked: boolean;
  onTgLinked: () => void;
  saving: boolean;
  onSave: SaveSettingsHandler;
  onTestChannel: TestChannelHandler;
}

export function TelegramSettingsTab({
  tgConfigured,
  tgUsername,
  onTgUsernameChange,
  myTgLinked,
  onTgLinked,
  saving,
  onSave,
  onTestChannel,
}: TelegramSettingsTabProps) {
  const [tgToken, setTgToken] = useState("");
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);

  async function generateTgLink() {
    try {
      const res = await fetch("/api/me/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate" }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setLinkCode(d.code);
        setLinkUrl(d.deepLink);
      } else {
        toast.error(d.error || "Error generando código");
      }
    } catch {
      toast.error("Error generando código");
    }
  }

  async function verifyTgLink() {
    try {
      const res = await fetch("/api/me/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify" }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.linked) {
        onTgLinked();
        setLinkCode(null);
        toast.success("Cuenta de Telegram vinculada correctamente");
      } else {
        toast.error(d.message || d.error || "Aún no se detecta el mensaje.");
      }
    } catch {
      toast.error("Aún no se detecta el mensaje.");
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Alertas instantáneas por Telegram</CardTitle>
        <CardDescription>
          Configura tu bot gratuito de @BotFather en 2 minutos
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-lg border border-border bg-muted/40 p-4 text-xs space-y-1.5">
          <p className="font-semibold text-foreground">
            ¿Cómo crear tu bot de Telegram?
          </p>
          <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
            <li>
              Abre Telegram y escribe a <strong>@BotFather</strong>.
            </li>
            <li>
              Envía <code className="font-mono">/newbot</code> y asígnale
              nombre (ej. <em>Alertas IDI-IT</em>).
            </li>
            <li>
              Pega el <strong>Token</strong> recibido abajo y guarda.
            </li>
            <li>
              Pulsa &ldquo;Vincular mi Telegram&rdquo; para enlazar tu chat.
            </li>
          </ol>
        </div>

        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Token del Bot</Label>
              {tgConfigured && (
                <StatusBadge tone="success">Configurado</StatusBadge>
              )}
            </div>
            <Input
              type="password"
              value={tgToken}
              onChange={(e) => setTgToken(e.target.value)}
              placeholder={
                tgConfigured
                  ? "•••••••• (dejar vacío para mantener el actual)"
                  : "Pega aquí el token de @BotFather"
              }
              className="font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Usuario del Bot (opcional)</Label>
            <Input
              value={tgUsername}
              onChange={(e) => onTgUsernameChange(e.target.value)}
              placeholder="Ej: mi_empresa_it_bot"
            />
          </div>
          <Button
            disabled={saving}
            onClick={async () => {
              const ok = await onSave(
                {
                  telegram: {
                    botToken: tgToken || undefined,
                    botUsername: tgUsername,
                  },
                },
                "Bot de Telegram guardado."
              );
              if (ok) setTgToken("");
            }}
          >
            Guardar bot
          </Button>
        </div>

        <div className="border-t border-border pt-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Link2 className="size-4 text-muted-foreground" />
              Mi cuenta de Telegram
            </h3>
            <StatusBadge tone={myTgLinked ? "success" : "warning"}>
              {myTgLinked ? "Vinculada" : "No vinculada"}
            </StatusBadge>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={generateTgLink}>
              {myTgLinked
                ? "Re-vincular mi Telegram"
                : "Vincular mi Telegram"}
            </Button>
            {myTgLinked && (
              <Button size="sm" onClick={() => onTestChannel("TELEGRAM")}>
                Enviar mensaje de prueba
              </Button>
            )}
          </div>

          {linkCode && (
            <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-2.5 text-xs">
              <p>
                1. Abre tu bot en Telegram{" "}
                {linkUrl && (
                  <a
                    href={linkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold underline"
                  >
                    haciendo clic aquí
                  </a>
                )}{" "}
                y envíale este mensaje:
              </p>
              <p className="font-mono font-semibold text-sm bg-background border border-border rounded-md px-3 py-1.5 inline-block">
                /start {linkCode}
              </p>
              <div>
                <Button size="xs" onClick={verifyTgLink}>
                  2. Ya lo envié — Verificar ahora
                </Button>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
