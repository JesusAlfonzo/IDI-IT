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
  ShieldAlert,
  HardDrive,
  KeyRound,
  Terminal,
  Copy,
  Check,
  Link2,
  UserX,
  LockOpen,
  Lock,
  Sparkles,
  ArrowUpRight,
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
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

interface ReconciledAssetItem {
  id: number;
  assetCode: string;
  name: string;
  hostname: string | null;
  matchedSoftware: string;
  assignedEmployee: {
    id: number;
    fullName: string;
    email: string | null;
  } | null;
  agentLastSeenAt: string | null;
  hasActiveSeat: boolean;
}

interface IdleSeatItem {
  seatId: number;
  assetId: number;
  assetCode: string;
  assetName: string;
  hostname: string | null;
  employeeName: string | null;
  agentLastSeenAt: string;
  reason: "INACTIVE_60D" | "SOFTWARE_NOT_DETECTED";
}

interface LicenseReconciliationItem {
  licenseId: number;
  name: string;
  vendor: string | null;
  matchPattern: string | null;
  licenseType: string;
  seatsTotal: number;
  seatsAssigned: number;
  seatsAvailable: number;
  detectedAssets: ReconciledAssetItem[];
  unlicensedAssets: ReconciledAssetItem[];
  idleSeats: IdleSeatItem[];
}

interface CustodyMismatchItem {
  assetId: number;
  assetCode: string;
  assetName: string;
  hostname: string | null;
  loggedUser: string;
  custodian: {
    id: number;
    fullName: string;
    email: string | null;
  };
  activeAssignmentId: number | null;
  agentLastSeenAt: string | null;
}

interface UnencryptedLaptopItem {
  assetId: number;
  assetCode: string;
  assetName: string;
  hostname: string | null;
  subcategory: string | null;
  chassis: string;
  loggedUser: string | null;
  custodianName: string | null;
  os: string | null;
  agentLastSeenAt: string | null;
}

interface ReconcilePayload {
  summary: {
    totalLicenses: number;
    totalDetectedInstalls: number;
    totalUnlicensedInstalls: number;
    totalIdleSeats: number;
    custodyMismatchCount: number;
    unencryptedLaptopCount: number;
  };
  licenses: LicenseReconciliationItem[];
  custodyMismatches: CustodyMismatchItem[];
  unencryptedLaptops: UnencryptedLaptopItem[];
}

function agoES(iso: string | null | undefined): string {
  if (!iso) return "—";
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
  const [reconcile, setReconcile] = useState<ReconcilePayload | null>(null);
  const [suggestedUrls, setSuggestedUrls] = useState<string[]>([]);
  const [serverUrl, setServerUrl] = useState("");
  const [tokenPreview, setTokenPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [reconcilingLicenseId, setReconcilingLicenseId] = useState<number | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [cfgRes, recRes] = await Promise.all([
      fetch("/api/agent/config"),
      fetch("/api/agent/reconcile"),
    ]);

    if (cfgRes.ok) {
      const d = await cfgRes.json();
      setAgents(d.agents || []);
      setSuggestedUrls(d.suggestedUrls || []);
      setTokenPreview(d.tokenPreview || "");
      setServerUrl((prev) => prev || d.suggestedUrls?.[0] || window.location.origin);
    }

    if (recRes.ok) {
      setReconcile(await recRes.json());
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRotateToken() {
    const ok = await confirm({
      title: "Regenerar token del Agente Autónomo",
      description:
        "Si ya instalaste el agente en equipos Windows o Linux, deberás volver a ejecutar el nuevo instalador en ellos para reconectarlos.",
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

  async function handleAutoLinkSeats(lic: LicenseReconciliationItem) {
    setReconcilingLicenseId(lic.licenseId);
    try {
      const res = await fetch("/api/agent/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ licenseId: lic.licenseId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "No se pudieron vincular los puestos.");
        return;
      }
      if (data.assignedCount > 0) {
        toast.success(
          data.remainingUnlicensed > 0
            ? `Se vincularon ${data.assignedCount} puesto(s). Quedan ${data.remainingUnlicensed} sin cubrir por límite contratado.`
            : `Se vincularon ${data.assignedCount} puesto(s) automáticamente.`
        );
      } else {
        toast.info("No hay puestos libres disponibles para cubrir estas instalaciones.");
      }
      await load();
    } finally {
      setReconcilingLicenseId(null);
    }
  }

  const encUrl = encodeURIComponent(serverUrl);
  const linuxInstallCmd = "sudo bash instalar-agente-idi-it-linux.sh";

  async function copyLinuxCmd() {
    try {
      await navigator.clipboard.writeText(linuxInstallCmd);
      setCopiedCmd(true);
      toast.success("Comando copiado al portapapeles");
      setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      toast.error("No se pudo copiar el comando");
    }
  }

  const unlicensedTotal = reconcile?.summary.totalUnlicensedInstalls ?? 0;
  const idleTotal = reconcile?.summary.totalIdleSeats ?? 0;
  const securityAlertsTotal =
    (reconcile?.summary.custodyMismatchCount ?? 0) +
    (reconcile?.summary.unencryptedLaptopCount ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Cpu}
        title="Agente Autónomo v3 (Windows + Linux · Conciliación y Auditoría)"
        description="Telemetría cada 4 horas vía Tarea SYSTEM (Windows) o systemd timer (Linux), conciliación automática de licencias y auditoría de custodia y cifrado."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" asChild>
              <a href={`/api/agent/download?type=installer&serverUrl=${encUrl}`}>
                <Download className="size-3.5" />
                Descargar Instalador Windows (.bat GPO/SYSTEM)
              </a>
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <a href={`/api/agent/download?os=linux&serverUrl=${encUrl}`}>
                <Terminal className="size-3.5" />
                Descargar Instalador Linux (.sh + systemd)
              </a>
            </Button>
            <Button variant="outline" size="sm" onClick={load}>
              <RefreshCw className="size-3.5" />
              Actualizar
            </Button>
          </div>
        }
      />

      {/* Multi-OS Deployment Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="size-4 text-muted-foreground" />
            Despliegue rápido multiplataforma (Windows 10/11 & Linux systemd)
          </CardTitle>
          <CardDescription>
            Ambos instaladores son idempotentes y protegen el token de autenticación a nivel de sistema operativo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2.5">
              <Badge variant="secondary">Paso 1 · Servidor</Badge>
              <p className="text-xs font-semibold text-foreground">
                URL accesible desde las estaciones y servidores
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
              <Badge variant="secondary">Paso 2 · Windows (GPO / SYSTEM)</Badge>
              <p className="text-xs font-semibold text-foreground">
                Instalador de 1 clic para Windows 10/11 y Server
              </p>
              <p className="text-xs text-muted-foreground">
                Registra tarea programada silenciosa como <code className="font-mono">SYSTEM</code> y valida BitLocker, SMART y Antivirus.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" asChild>
                  <a href={`/api/agent/download?type=installer&serverUrl=${encUrl}`}>
                    <Download className="size-3.5" />
                    Descargar Instalador Windows (.bat GPO/SYSTEM)
                  </a>
                </Button>
                <Button variant="outline" size="xs" asChild>
                  <a href={`/api/agent/download?type=ps1&serverUrl=${encUrl}`}>
                    Solo .ps1
                  </a>
                </Button>
                <Button variant="ghost" size="xs" asChild>
                  <a href="/api/agent/download?type=uninstaller">Desinstalador</a>
                </Button>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2.5">
              <Badge variant="secondary">Paso 3 · Linux (systemd timer)</Badge>
              <p className="text-xs font-semibold text-foreground">
                Ubuntu, Debian, RHEL, Rocky y Fedora
              </p>
              <p className="text-xs text-muted-foreground">
                Instala <code className="font-mono">/opt/idi-it-agent/agent.sh</code> con <code className="font-mono">chmod 700</code> (solo root) y timer cada 4 h.
              </p>
              <div className="flex flex-wrap gap-2 pt-0.5">
                <Button variant="secondary" size="sm" asChild>
                  <a href={`/api/agent/download?os=linux&serverUrl=${encUrl}`}>
                    <Terminal className="size-3.5" />
                    Descargar Instalador Linux (.sh + systemd)
                  </a>
                </Button>
              </div>
              <div className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5">
                <code className="flex-1 truncate font-mono text-[11px] text-foreground">
                  {linuxInstallCmd}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={copyLinuxCmd}
                  title="Copiar comando"
                >
                  {copiedCmd ? (
                    <Check className="size-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                </Button>
              </div>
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

      {/* Main Agent v3 Tabs */}
      <Tabs defaultValue="equipos" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="equipos" className="gap-1.5">
            Equipos Reportando
            <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px]">
              {agents.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="licencias" className="gap-1.5">
            Conciliación de Licencias (Shadow IT)
            {unlicensedTotal > 0 ? (
              <Badge variant="destructive" className="ml-1 px-1.5 py-0 text-[10px]">
                {unlicensedTotal}
              </Badge>
            ) : (
              <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px]">
                OK
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="seguridad" className="gap-1.5">
            Custodia y Cifrado (BitLocker)
            {securityAlertsTotal > 0 ? (
              <Badge variant="destructive" className="ml-1 px-1.5 py-0 text-[10px]">
                {securityAlertsTotal}
              </Badge>
            ) : (
              <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px]">
                OK
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: EQUIPOS REPORTANDO */}
        <TabsContent value="equipos">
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
                  title="Aún ningún equipo ha reportado"
                  description="Descarga el instalador para Windows (.bat) o Linux (.sh) y ejecútalo como administrador/root."
                  className="border-0 rounded-none"
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Equipo / Hostname</TableHead>
                      <TableHead>Usuario en sesión</TableHead>
                      <TableHead>CPU / RAM / SO</TableHead>
                      <TableHead>Disco libre</TableHead>
                      <TableHead>Seguridad / Cifrado</TableHead>
                      <TableHead>Encendido</TableHead>
                      <TableHead className="text-right">Último reporte</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {agents.map((a) => {
                      const snap = a.agentSnapshot || {};
                      const freePct = snap.minDiskFreePct;
                      const isLinux = (a.agentVersion || "").includes("linux");
                      return (
                        <TableRow key={a.id}>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={`/equipos/${a.id}`}
                                className="font-medium text-foreground hover:underline"
                              >
                                {a.name}
                              </Link>
                              <Badge
                                variant="outline"
                                className="px-1.5 py-0 text-[10px] font-mono"
                              >
                                {isLinux ? "Linux" : "Win"}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground font-mono">
                              {a.assetCode} · {a.hostname || "—"}
                              {a.specs?.ipAddress ? ` · ${a.specs.ipAddress}` : ""}
                            </p>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {snap.loggedUser || "Sin sesión"}
                          </TableCell>
                          <TableCell className="text-xs">
                            <span className="block text-muted-foreground truncate max-w-[230px]">
                              {snap.cpu || a.specs?.cpu || "—"}
                            </span>
                            <span className="font-medium">
                              {snap.ramGb != null ? `${snap.ramGb} GB RAM` : a.specs?.ram}
                              {a.specs?.os ? ` · ${a.specs.os}` : ""}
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
                            <div className="flex flex-wrap items-center gap-1.5">
                              {snap.avActive === false ? (
                                <StatusBadge tone="danger" dot={false}>
                                  <ShieldOff className="size-3" />
                                  AV Apagado
                                </StatusBadge>
                              ) : (
                                <StatusBadge tone="success" dot={false}>
                                  <ShieldCheck className="size-3" />
                                  {snap.avName || "Activo"}
                                </StatusBadge>
                              )}
                              {snap.bitlockerProtected === true && (
                                <StatusBadge tone="info" dot={false}>
                                  <Lock className="size-3" />
                                  Cifrado
                                </StatusBadge>
                              )}
                            </div>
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
        </TabsContent>

        {/* TAB 2: CONCILIACIÓN DE LICENCIAS (SHADOW IT) */}
        <TabsContent value="licencias" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Instalaciones detectadas</p>
              <p className="text-2xl font-bold tabular-nums mt-1">
                {reconcile?.summary.totalDetectedInstalls ?? 0}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Cruzadas contra {reconcile?.summary.totalLicenses ?? 0} licencias registradas
              </p>
            </Card>
            <Card className="p-4 border-rose-500/30 bg-rose-500/5">
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Brechas sin puesto asignado (Shadow IT)
              </p>
              <p className="text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                {unlicensedTotal}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Equipos con software detectado sin asiento activo
              </p>
            </Card>
            <Card className="p-4 border-sky-500/30 bg-sky-500/5">
              <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
                Puestos ociosos / recuperables
              </p>
              <p className="text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400 mt-1">
                {idleTotal}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Sin software instalado o equipo inactivo &gt; 60 días
              </p>
            </Card>
          </div>

          {loading ? (
            <TableLoadingSkeleton columns={5} rows={4} />
          ) : !reconcile || reconcile.licenses.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="Sin licencias para conciliar"
              description="Registra tus licencias en el módulo de Licencias para auditar instalaciones automáticamente."
            />
          ) : (
            <div className="space-y-4">
              {reconcile.licenses.map((lic) => {
                const hasBreach = lic.unlicensedAssets.length > 0;
                const hasIdle = lic.idleSeats.length > 0;
                const canAutoLink = hasBreach && lic.seatsAvailable > 0;

                return (
                  <Card
                    key={lic.licenseId}
                    className={
                      hasBreach
                        ? "border-rose-500/40"
                        : hasIdle
                          ? "border-sky-500/30"
                          : undefined
                    }
                  >
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/licencias/${lic.licenseId}`}
                              className="font-semibold text-base text-foreground hover:underline inline-flex items-center gap-1"
                            >
                              {lic.name}
                              <ArrowUpRight className="size-3.5 text-muted-foreground" />
                            </Link>
                            {hasBreach ? (
                              <StatusBadge tone="danger" dot={false}>
                                {lic.unlicensedAssets.length} sin puesto (Shadow IT)
                              </StatusBadge>
                            ) : (
                              <StatusBadge tone="success" dot={false}>
                                En cumplimiento
                              </StatusBadge>
                            )}
                            {hasIdle && (
                              <StatusBadge tone="info" dot={false}>
                                {lic.idleSeats.length} puesto(s) ocioso(s)
                              </StatusBadge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {lic.vendor || "Software"} · Puestos ocupados:{" "}
                            <strong className="text-foreground tabular-nums">
                              {lic.seatsAssigned}/{lic.seatsTotal}
                            </strong>{" "}
                            ({lic.seatsAvailable} libres) · Detectado en{" "}
                            <strong className="text-foreground tabular-nums">
                              {lic.detectedAssets.length}
                            </strong>{" "}
                            equipo(s)
                            {lic.matchPattern ? (
                              <>
                                {" "}
                                · Patrón:{" "}
                                <code className="font-mono text-foreground">
                                  {lic.matchPattern}
                                </code>
                              </>
                            ) : null}
                          </p>
                        </div>

                        {hasBreach && (
                          <Button
                            size="sm"
                            disabled={!canAutoLink || reconcilingLicenseId === lic.licenseId}
                            onClick={() => handleAutoLinkSeats(lic)}
                          >
                            <Link2 className="size-3.5" />
                            {reconcilingLicenseId === lic.licenseId
                              ? "Vinculando..."
                              : canAutoLink
                                ? "Vincular puestos disponibles"
                                : "Sin puestos libres"}
                          </Button>
                        )}
                      </div>
                    </CardHeader>

                    {(hasBreach || hasIdle) && (
                      <CardContent className="space-y-3 pt-0">
                        {hasBreach && (
                          <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 space-y-2">
                            <p className="text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                              <Sparkles className="size-3.5" />
                              Instalaciones detectadas sin asiento de licencia ({lic.unlicensedAssets.length})
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {lic.unlicensedAssets.map((ua) => (
                                <div
                                  key={ua.id}
                                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <Link
                                      href={`/equipos/${ua.id}`}
                                      className="font-medium text-foreground hover:underline"
                                    >
                                      {ua.assetCode} · {ua.name}
                                    </Link>
                                    <p className="text-[11px] text-muted-foreground truncate">
                                      {ua.matchedSoftware}
                                      {ua.assignedEmployee
                                        ? ` · ${ua.assignedEmployee.fullName}`
                                        : ""}
                                    </p>
                                  </div>
                                  <Badge
                                    variant="outline"
                                    className="border-amber-500/40 text-amber-700 dark:text-amber-300 shrink-0"
                                  >
                                    Sin asiento
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {hasIdle && (
                          <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 space-y-2">
                            <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                              Puestos asignados sin uso reciente ({lic.idleSeats.length})
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {lic.idleSeats.map((idle) => (
                                <div
                                  key={idle.seatId}
                                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <Link
                                      href={`/equipos/${idle.assetId}`}
                                      className="font-medium text-foreground hover:underline"
                                    >
                                      {idle.assetCode} · {idle.assetName}
                                    </Link>
                                    <p className="text-[11px] text-muted-foreground truncate">
                                      {idle.employeeName
                                        ? `${idle.employeeName} · `
                                        : ""}
                                      Último reporte: {agoES(idle.agentLastSeenAt)}
                                    </p>
                                  </div>
                                  <Badge variant="secondary" className="shrink-0 text-[10px]">
                                    {idle.reason === "INACTIVE_60D"
                                      ? "Inactivo > 60d"
                                      : "No instalado"}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </CardContent>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: CUSTODIA Y CIFRADO (BITLOCKER) */}
        <TabsContent value="seguridad" className="space-y-6">
          {/* Custody Mismatch Table */}
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-border py-3.5">
              <CardTitle className="flex items-center gap-2">
                <UserX className="size-4 text-amber-600 dark:text-amber-400" />
                Discrepancias de Custodia: Usuario en sesión vs Custodio en Acta (
                {reconcile?.custodyMismatches.length ?? 0})
              </CardTitle>
              <CardDescription>
                Detecta préstamos informales o reasignaciones sin actualizar el acta de entrega. Se excluyen cuentas técnicas y de sistema.
              </CardDescription>
            </CardHeader>

            {!reconcile || reconcile.custodyMismatches.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="Sin discrepancias de custodia"
                description="Todos los usuarios en sesión coinciden con el empleado asignado en acta."
                className="border-0 rounded-none"
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Equipo / Hostname</TableHead>
                    <TableHead>Usuario en sesión (Agente)</TableHead>
                    <TableHead>Custodio en Acta</TableHead>
                    <TableHead>Último reporte</TableHead>
                    <TableHead className="text-right">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reconcile.custodyMismatches.map((m) => (
                    <TableRow key={m.assetId}>
                      <TableCell>
                        <Link
                          href={`/equipos/${m.assetId}`}
                          className="font-medium text-foreground hover:underline"
                        >
                          {m.assetName}
                        </Link>
                        <p className="text-xs text-muted-foreground font-mono">
                          {m.assetCode} · {m.hostname || "—"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone="warning" dot={false}>
                          <span className="font-mono">{m.loggedUser}</span>
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-medium text-foreground block">
                          {m.custodian.fullName}
                        </span>
                        <span className="text-muted-foreground">
                          {m.custodian.email || "Sin correo registrado"}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {agoES(m.agentLastSeenAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="xs" asChild>
                          <Link href={`/equipos/${m.assetId}`}>
                            Revisar ficha
                            <ArrowUpRight className="size-3.5" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          {/* Unencrypted Laptops Security Alerts */}
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-border py-3.5">
              <CardTitle className="flex items-center gap-2">
                <LockOpen className="size-4 text-rose-600 dark:text-rose-400" />
                Portátiles sin Cifrado de Disco BitLocker / LUKS (
                {reconcile?.unencryptedLaptops.length ?? 0})
              </CardTitle>
              <CardDescription>
                Equipos portátiles expuestos a fuga de información en caso de robo o extravío fuera de oficina.
              </CardDescription>
            </CardHeader>

            {!reconcile || reconcile.unencryptedLaptops.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="Sin portátiles desprotegidos"
                description="Todos los equipos portátiles reportando por agente tienen el cifrado de disco activo."
                className="border-0 rounded-none"
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Portátil</TableHead>
                    <TableHead>Chasis / SO</TableHead>
                    <TableHead>Custodio / Sesión</TableHead>
                    <TableHead>Estado Cifrado</TableHead>
                    <TableHead className="text-right">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reconcile.unencryptedLaptops.map((lap) => (
                    <TableRow key={lap.assetId}>
                      <TableCell>
                        <Link
                          href={`/equipos/${lap.assetId}`}
                          className="font-medium text-foreground hover:underline"
                        >
                          {lap.assetName}
                        </Link>
                        <p className="text-xs text-muted-foreground font-mono">
                          {lap.assetCode} · {lap.hostname || "—"}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-medium block">{lap.chassis}</span>
                        <span className="text-muted-foreground">{lap.os || "—"}</span>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="block font-medium">
                          {lap.custodianName || "Sin custodio"}
                        </span>
                        <span className="font-mono text-muted-foreground">
                          {lap.loggedUser || "—"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone="danger" dot={false}>
                          <LockOpen className="size-3" />
                          Sin cifrar
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="xs" asChild>
                          <Link href={`/equipos/${lap.assetId}`}>
                            Ver equipo
                            <ArrowUpRight className="size-3.5" />
                          </Link>
                        </Button>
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
