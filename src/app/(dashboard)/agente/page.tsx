"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Cpu,
  Bot,
  Download,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  HardDrive,
  KeyRound,
  Usb,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useConfirm } from "@/components/shared/confirm-dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AgentAsset {
  id: number;
  assetCode: string;
  name: string;
  hostname: string | null;
  specs: Record<string, string>;
  agentVersion: string | null;
  agentLastSeenAt: string;
  agentSnapshot: {
    cpu?: string | null;
    ramGb?: number | null;
    minDiskFreePct?: number | null;
    loggedUser?: string | null;
    uptimeDays?: number | null;
    avName?: string | null;
    avActive?: boolean | null;
    bitlockerProtected?: boolean | null;
  } | null;
}

function agoES(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return "hace segundos";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
}

export default function AgentePage() {
  const confirm = useConfirm();
  const [agents, setAgents] = useState<AgentAsset[]>([]);
  const [suggestedUrls, setSuggestedUrls] = useState<string[]>([]);
  const [serverUrl, setServerUrl] = useState("");
  const [tokenPreview, setTokenPreview] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/agent/config");
    if (res.ok) {
      const d = await res.json();
      setAgents(d.agents || []);
      setSuggestedUrls(d.suggestedUrls || []);
      setTokenPreview(d.tokenPreview || "");
      setServerUrl((prev) => prev || d.suggestedUrls?.[0] || window.location.origin);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRotateToken() {
    const ok = await confirm({
      title: "Regenerar token del Agente Windows",
      description:
        "Si ya instalaste el agente en algunas computadoras, deberás volver a ejecutar el nuevo instalador en ellas para reconectarlas.",
      confirmText: "Regenerar token",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch("/api/agent/config", { method: "POST" });
    if (res.ok) {
      const d = await res.json();
      setTokenPreview(d.tokenPreview);
      toast.success("Nuevo token generado. Descarga el instalador actualizado.");
    } else {
      toast.error("No tienes permisos para regenerar el token.");
    }
  }

  const encUrl = encodeURIComponent(serverUrl);

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Cpu}
        title="Agente Automático Windows"
        description="Instalador de 1 clic para Windows 10/11: sincroniza CPU, RAM, discos, antivirus, BitLocker y programas instalados cada 4 horas."
        actions={
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw className="size-3.5" />
            Actualizar
          </Button>
        }
      />

      {/* 3-Step Installer Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Usb className="size-4 text-muted-foreground" />
            Instalación rápida por pendrive o carpeta compartida
          </CardTitle>
          <CardDescription>
            Configura una sola vez en cada PC de la oficina en menos de 30 segundos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2.5">
              <Badge variant="secondary">Paso 1</Badge>
              <p className="text-xs font-semibold text-foreground">
                Dirección de este servidor en la red
              </p>
              <Input
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                className="font-mono text-xs"
              />
              {suggestedUrls.length > 1 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {suggestedUrls.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setServerUrl(u)}
                      className="rounded border border-border bg-background px-2 py-0.5 text-[11px] font-mono text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {u}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2.5">
              <Badge variant="secondary">Paso 2</Badge>
              <p className="text-xs font-semibold text-foreground">
                Descarga el instalador configurado
              </p>
              <p className="text-xs text-muted-foreground">
                Incluye automáticamente la URL y el token seguro (
                <code className="font-mono">...{tokenPreview}</code>).
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" asChild>
                  <a href={`/api/agent/download?type=installer&serverUrl=${encUrl}`}>
                    <Download className="size-3.5" />
                    Instalar-Agente-IDI-IT.bat
                  </a>
                </Button>
                <Button variant="outline" size="xs" asChild>
                  <a href={`/api/agent/download?type=script&serverUrl=${encUrl}`}>
                    Solo .ps1
                  </a>
                </Button>
                <Button variant="ghost" size="xs" asChild>
                  <a href="/api/agent/download?type=uninstaller">Desinstalador</a>
                </Button>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2.5">
              <Badge variant="secondary">Paso 3</Badge>
              <p className="text-xs font-semibold text-foreground">
                Ejecútalo como Administrador
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Haz doble clic en{" "}
                <code className="font-mono text-foreground">
                  Instalar-Agente-IDI-IT.bat
                </code>{" "}
                en la computadora destino. Creará su ficha o actualizará la existente al instante.
              </p>
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex-wrap gap-2 justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <KeyRound className="size-3.5" />
            Token activo termina en{" "}
            <strong className="font-mono text-foreground">...{tokenPreview}</strong>
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={handleRotateToken}
            className="text-destructive hover:text-destructive"
          >
            Regenerar token
          </Button>
        </CardFooter>
      </Card>

      {/* Reporting PCs Table */}
      {loading ? (
        <TableLoadingSkeleton columns={7} rows={5} />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border py-3.5">
            <CardTitle>
              Equipos sincronizados por agente ({agents.length})
            </CardTitle>
          </CardHeader>
          {agents.length === 0 ? (
            <EmptyState
              icon={Bot}
              title="Aún ninguna PC ha reportado"
              description="Descarga el instalador del Paso 2 y ejecútalo en cualquier PC Windows de la red."
              className="border-0 rounded-none"
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Equipo / Hostname</TableHead>
                  <TableHead>Usuario Windows</TableHead>
                  <TableHead>CPU / RAM</TableHead>
                  <TableHead>Disco libre</TableHead>
                  <TableHead>Antivirus</TableHead>
                  <TableHead>Encendido</TableHead>
                  <TableHead className="text-right">Último reporte</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agents.map((a) => {
                  const snap = a.agentSnapshot || {};
                  const freePct = snap.minDiskFreePct;
                  return (
                    <TableRow key={a.id}>
                      <TableCell>
                        <Link
                          href={`/equipos/${a.id}`}
                          className="font-medium text-foreground hover:underline"
                        >
                          {a.name}
                        </Link>
                        <p className="text-xs text-muted-foreground font-mono">
                          {a.assetCode} · {a.hostname || "—"}
                          {a.specs?.ipAddress ? ` · ${a.specs.ipAddress}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {snap.loggedUser || "Sin sesión"}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="block text-muted-foreground">
                          {snap.cpu || a.specs?.cpu || "—"}
                        </span>
                        <span className="font-medium">
                          {snap.ramGb != null ? `${snap.ramGb} GB RAM` : a.specs?.ram}
                        </span>
                      </TableCell>
                      <TableCell>
                        {freePct != null ? (
                          <StatusBadge
                            dot={false}
                            tone={
                              freePct < 10
                                ? "danger"
                                : freePct < 20
                                  ? "warning"
                                  : "success"
                            }
                          >
                            <HardDrive className="size-3" />
                            {Math.round(freePct)}% libre
                          </StatusBadge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {snap.avActive === false ? (
                          <StatusBadge tone="danger" dot={false}>
                            <ShieldOff className="size-3" />
                            Apagado
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="success" dot={false}>
                            <ShieldCheck className="size-3" />
                            {snap.avName || "Activo"}
                          </StatusBadge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {snap.uptimeDays != null ? (
                          <span
                            className={
                              snap.uptimeDays > 15
                                ? "text-amber-600 dark:text-amber-400 font-semibold"
                                : "text-muted-foreground"
                            }
                          >
                            {snap.uptimeDays} d
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {agoES(a.agentLastSeenAt)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}
