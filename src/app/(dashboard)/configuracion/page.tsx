"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import {
  Send,
  Mail,
  Bell,
  Clock,
  Activity,
  Database,
  Link2,
  DollarSign,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface SlaPolicy {
  priority: "CRITICA" | "ALTA" | "MEDIA" | "BAJA";
  responseMinutes: number;
  resolutionMinutes: number;
  businessHoursOnly: boolean;
}

interface NotifLog {
  id: number;
  channel: string;
  event: string;
  recipient: string;
  message: string;
  success: boolean;
  error: string | null;
  createdAt: string;
}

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

const DAY_NAMES = [
  { n: 1, label: "Lun" },
  { n: 2, label: "Mar" },
  { n: 3, label: "Mié" },
  { n: 4, label: "Jue" },
  { n: 5, label: "Vie" },
  { n: 6, label: "Sáb" },
  { n: 0, label: "Dom" },
];

export default function ConfiguracionPage() {
  const [tab, setTab] = useState("telegram");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);

  // Telegram
  const [tgConfigured, setTgConfigured] = useState(false);
  const [tgToken, setTgToken] = useState("");
  const [tgUsername, setTgUsername] = useState("");
  const [myTgLinked, setMyTgLinked] = useState(false);
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);

  // Gmail
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [smtpConfigured, setSmtpConfigured] = useState(false);

  // Events & quiet hours
  const [notifyEvents, setNotifyEvents] = useState<Record<string, boolean>>({});
  const [quietHours, setQuietHours] = useState({
    enabled: true,
    startHour: 22,
    endHour: 7,
  });

  // SLA & business hours
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicy[]>([]);
  const [businessHours, setBusinessHours] = useState({
    days: [1, 2, 3, 4, 5],
    startHour: 8,
    endHour: 17,
    holidays: [] as string[],
  });
  const [holidaysText, setHolidaysText] = useState("");

  // Monitor
  const [monitorConfig, setMonitorConfig] = useState({
    intervalSec: 60,
    failThreshold: 3,
    autoTicketCritical: true,
  });

  // Finance & locations
  const [financeConfig, setFinanceConfig] = useState({
    localCurrency: "Bs",
    exchangeRate: 50,
  });
  const [locations, setLocations] = useState<
    { id: number; name: string; details: string | null }[]
  >([]);
  const [newLocName, setNewLocName] = useState("");

  // Logs
  const [logs, setLogs] = useState<NotifLog[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [res, meRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/me/telegram"),
    ]);
    if (res.status === 403) {
      setForbidden(true);
      setLoading(false);
      return;
    }
    if (res.ok) {
      const d = await res.json();
      setTgConfigured(d.telegram.configured);
      setTgUsername(d.telegram.botUsername || "");
      setSmtpUser(d.smtp.user || "");
      setSmtpConfigured(d.smtp.configured);
      setBusinessHours(d.businessHours);
      setHolidaysText((d.businessHours.holidays || []).join(", "));
      setQuietHours(d.quietHours);
      setMonitorConfig(d.monitorConfig);
      setNotifyEvents(d.notifyEvents);
      if (d.financeConfig) setFinanceConfig(d.financeConfig);
      setSlaPolicies(d.slaPolicies || []);
      setLogs(d.recentLogs || []);
    }
    const locRes = await fetch("/api/stock/locations");
    if (locRes.ok) setLocations((await locRes.json()).locations || []);
    if (meRes.ok) {
      const m = await meRes.json();
      setMyTgLinked(m.linked);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function save(
    payload: Record<string, unknown>,
    okMsg = "Configuración guardada."
  ) {
    setSaving(true);
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (res.ok) {
      toast.success(okMsg);
      setTgToken("");
      setSmtpPass("");
      loadAll();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Error al guardar");
    }
  }

  async function testChannel(channel: "TELEGRAM" | "EMAIL" | "BACKUP") {
    const res = await fetch("/api/settings/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel }),
    });
    const d = await res.json();
    if (res.ok && d.ok) {
      toast.success(
        channel === "BACKUP"
          ? `Respaldo creado en: ${d.file}`
          : `Prueba de ${channel} enviada correctamente.`
      );
      loadAll();
    } else {
      toast.error(d.error || "Falló la prueba.");
    }
  }

  async function generateTgLink() {
    const res = await fetch("/api/me/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate" }),
    });
    const d = await res.json();
    if (res.ok) {
      setLinkCode(d.code);
      setLinkUrl(d.deepLink);
    } else {
      toast.error(d.error || "Error generando código");
    }
  }

  async function verifyTgLink() {
    const res = await fetch("/api/me/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify" }),
    });
    const d = await res.json();
    if (d.linked) {
      setMyTgLinked(true);
      setLinkCode(null);
      toast.success("Cuenta de Telegram vinculada correctamente");
    } else {
      toast.error(d.message || d.error || "Aún no se detecta el mensaje.");
    }
  }

  if (forbidden) {
    return (
      <Card className="p-6 border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm">
        Solo el Administrador IT puede modificar la configuración del sistema.
      </Card>
    );
  }

  if (loading) return <PageLoadingSkeleton cards={0} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configuración del Sistema"
        description="Alertas a Telegram y Gmail, políticas SLA, monitoreo automático, moneda local y respaldos."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="telegram">
            <Send /> Telegram
          </TabsTrigger>
          <TabsTrigger value="gmail">
            <Mail /> Gmail
          </TabsTrigger>
          <TabsTrigger value="events">
            <Bell /> Qué notificar
          </TabsTrigger>
          <TabsTrigger value="sla">
            <Clock /> SLA y horario
          </TabsTrigger>
          <TabsTrigger value="monitor">
            <Activity /> Monitoreo y respaldo
          </TabsTrigger>
          <TabsTrigger value="finance">
            <DollarSign /> Finanzas y almacenes
          </TabsTrigger>
          <TabsTrigger value="logs">
            <Database /> Registro de envíos
          </TabsTrigger>
        </TabsList>

        {/* TELEGRAM */}
        <TabsContent value="telegram">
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
                    onChange={(e) => setTgUsername(e.target.value)}
                    placeholder="Ej: mi_empresa_it_bot"
                  />
                </div>
                <Button
                  disabled={saving}
                  onClick={() =>
                    save(
                      {
                        telegram: {
                          botToken: tgToken || undefined,
                          botUsername: tgUsername,
                        },
                      },
                      "Bot de Telegram guardado."
                    )
                  }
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
                    <Button
                      size="sm"
                      onClick={() => testChannel("TELEGRAM")}
                    >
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
        </TabsContent>

        {/* GMAIL */}
        <TabsContent value="gmail">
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
                    Entra a <strong>myaccount.google.com/apppasswords</strong> y
                    crea una clave llamada &ldquo;IDI-IT&rdquo;.
                  </li>
                  <li>
                    Pega abajo los 16 caracteres generados (no tu contraseña habitual).
                  </li>
                </ol>
              </div>

              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label>Correo Gmail / Google Workspace</Label>
                  <Input
                    type="email"
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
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
                      smtpConfigured
                        ? "••••••••••••••••"
                        : "16 caracteres de Google"
                    }
                    className="font-mono"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={saving}
                    onClick={() =>
                      save(
                        {
                          smtp: {
                            user: smtpUser,
                            appPassword: smtpPass || undefined,
                          },
                        },
                        "Gmail guardado."
                      )
                    }
                  >
                    Guardar Gmail
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => testChannel("EMAIL")}
                  >
                    Enviar correo de prueba
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* EVENTS */}
        <TabsContent value="events">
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
                      <p className="text-[11px] text-muted-foreground">
                        {meta.desc}
                      </p>
                    </div>
                    <Switch
                      checked={Boolean(notifyEvents[key])}
                      onCheckedChange={(v) =>
                        setNotifyEvents({ ...notifyEvents, [key]: v })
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
                      setQuietHours({ ...quietHours, enabled: v })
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
                      setQuietHours({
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
                      setQuietHours({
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
                  save(
                    { notifyEvents, quietHours },
                    "Preferencias de alertas guardadas."
                  )
                }
              >
                Guardar preferencias
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SLA */}
        <TabsContent value="sla">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Políticas de SLA y horario laboral</CardTitle>
              <CardDescription>
                Plazos objetivo en minutos para medir tiempos de atención
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="rounded-lg border border-border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Prioridad</TableHead>
                      <TableHead>1ra respuesta (min)</TableHead>
                      <TableHead>Resolución (min)</TableHead>
                      <TableHead>Solo horario laboral</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {slaPolicies.map((p, idx) => (
                      <TableRow key={p.priority}>
                        <TableCell className="font-semibold text-xs">
                          {p.priority}
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={5}
                            value={p.responseMinutes}
                            onChange={(e) => {
                              const next = [...slaPolicies];
                              next[idx] = {
                                ...p,
                                responseMinutes: Number(e.target.value),
                              };
                              setSlaPolicies(next);
                            }}
                            className="w-24 h-8"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={15}
                            value={p.resolutionMinutes}
                            onChange={(e) => {
                              const next = [...slaPolicies];
                              next[idx] = {
                                ...p,
                                resolutionMinutes: Number(e.target.value),
                              };
                              setSlaPolicies(next);
                            }}
                            className="w-24 h-8"
                          />
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={p.businessHoursOnly}
                            onCheckedChange={(v) => {
                              const next = [...slaPolicies];
                              next[idx] = { ...p, businessHoursOnly: v };
                              setSlaPolicies(next);
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-3">
                <Label>Días y horario laboral</Label>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_NAMES.map((d) => {
                    const active = businessHours.days.includes(d.n);
                    return (
                      <Button
                        type="button"
                        key={d.n}
                        variant={active ? "default" : "outline"}
                        size="xs"
                        onClick={() => {
                          const days = active
                            ? businessHours.days.filter((x) => x !== d.n)
                            : [...businessHours.days, d.n];
                          setBusinessHours({ ...businessHours, days });
                        }}
                      >
                        {d.label}
                      </Button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span>De</span>
                  <Input
                    type="number"
                    min={0}
                    max={23}
                    value={businessHours.startHour}
                    onChange={(e) =>
                      setBusinessHours({
                        ...businessHours,
                        startHour: Number(e.target.value),
                      })
                    }
                    className="w-20"
                  />
                  <span>:00 a</span>
                  <Input
                    type="number"
                    min={1}
                    max={24}
                    value={businessHours.endHour}
                    onChange={(e) =>
                      setBusinessHours({
                        ...businessHours,
                        endHour: Number(e.target.value),
                      })
                    }
                    className="w-20"
                  />
                  <span>:00</span>
                </div>
                <div className="space-y-1.5 pt-1">
                  <Label>
                    Días feriados (separados por coma en formato AAAA-MM-DD)
                  </Label>
                  <Input
                    value={holidaysText}
                    onChange={(e) => setHolidaysText(e.target.value)}
                    placeholder="Ej: 2026-12-25, 2027-01-01"
                    className="font-mono"
                  />
                </div>
              </div>

              <Button
                disabled={saving}
                onClick={() => {
                  const holidays = holidaysText
                    .split(",")
                    .map((s) => s.trim())
                    .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));
                  save(
                    { slaPolicies, businessHours: { ...businessHours, holidays } },
                    "Políticas SLA y horario guardados."
                  );
                }}
              >
                Guardar SLA y horario
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* MONITOR & BACKUP */}
        <TabsContent value="monitor">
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
                      setMonitorConfig({
                        ...monitorConfig,
                        failThreshold: Number(e.target.value),
                      })
                    }
                    className="w-28"
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <span className="text-xs pr-3">
                    Abrir ticket CRÍTICO automáticamente cuando un equipo crítico caiga (y cerrarlo al volver)
                  </span>
                  <Switch
                    checked={monitorConfig.autoTicketCritical}
                    onCheckedChange={(v) =>
                      setMonitorConfig({
                        ...monitorConfig,
                        autoTicketCritical: v,
                      })
                    }
                  />
                </div>
                <Button
                  disabled={saving}
                  onClick={() =>
                    save(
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
                <Button
                  variant="outline"
                  onClick={() => testChannel("BACKUP")}
                >
                  Ejecutar respaldo ahora mismo
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* FINANCE & WAREHOUSES */}
        <TabsContent value="finance">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Moneda local y ubicaciones de almacén</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label>Abreviatura moneda local</Label>
                    <Input
                      value={financeConfig.localCurrency}
                      onChange={(e) =>
                        setFinanceConfig({
                          ...financeConfig,
                          localCurrency: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>
                      Tasa de referencia ({financeConfig.localCurrency} por 1 USD)
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      min={0}
                      value={financeConfig.exchangeRate}
                      onChange={(e) =>
                        setFinanceConfig({
                          ...financeConfig,
                          exchangeRate: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
                <Button
                  disabled={saving}
                  onClick={() =>
                    save(
                      { financeConfig },
                      "Configuración financiera guardada."
                    )
                  }
                >
                  Guardar moneda y tasa
                </Button>
              </div>

              <div className="border-t border-border pt-5 space-y-3">
                <h3 className="text-sm font-semibold">
                  Almacenes / ubicaciones de stock
                </h3>
                <div className="space-y-1.5 text-xs">
                  {locations.map((loc) => (
                    <div
                      key={loc.id}
                      className="rounded-lg border border-border bg-muted/25 p-2.5 flex justify-between"
                    >
                      <span className="font-medium text-foreground">
                        {loc.name}
                      </span>
                      <span className="text-muted-foreground">
                        {loc.details || ""}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={newLocName}
                    onChange={(e) => setNewLocName(e.target.value)}
                    placeholder="Nombre de nuevo almacén..."
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={async () => {
                      if (!newLocName.trim()) return;
                      const r = await fetch("/api/stock/locations", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ name: newLocName.trim() }),
                      });
                      if (r.ok) {
                        toast.success("Almacén agregado");
                        setNewLocName("");
                        loadAll();
                      }
                    }}
                  >
                    Agregar almacén
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* LOGS */}
        <TabsContent value="logs">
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
        </TabsContent>
      </Tabs>
    </div>
  );
}
