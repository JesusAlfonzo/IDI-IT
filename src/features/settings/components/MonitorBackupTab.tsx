"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Database,
  Download,
  FileArchive,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useConfirm } from "@/components/shared/confirm-dialog";
import type {
  MonitorConfig,
  SaveSettingsHandler,
  TestChannelHandler,
} from "@/features/settings/types";

interface BackupVerificationView {
  verifiedAt: string;
  ok: boolean;
  sha256: string;
  tablesDetected: number;
  uncompressedBytes: number;
  error?: string;
}

interface BackupEntryView {
  fileName: string;
  sizeBytes: number;
  sizeKb: number;
  createdAt: string;
  compressed: boolean;
  sha256: string | null;
  verification: BackupVerificationView | null;
}

interface MonitorBackupTabProps {
  monitorConfig: MonitorConfig;
  onMonitorConfigChange: (config: MonitorConfig) => void;
  saving: boolean;
  onSave: SaveSettingsHandler;
  onTestChannel: TestChannelHandler;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-VE", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function truncateSha256(hash: string): string {
  if (hash.length <= 20) return hash;
  return `${hash.slice(0, 12)}…${hash.slice(-6)}`;
}

export function MonitorBackupTab({
  monitorConfig,
  onMonitorConfigChange,
  saving,
  onSave,
}: MonitorBackupTabProps) {
  const confirm = useConfirm();

  const [backups, setBackups] = useState<BackupEntryView[]>([]);
  const [retentionDays, setRetentionDays] = useState<number>(14);
  const [loadingBackups, setLoadingBackups] = useState<boolean>(true);
  const [creatingBackup, setCreatingBackup] = useState<boolean>(false);
  const [verifyingLatest, setVerifyingLatest] = useState<boolean>(false);
  const [verifyingFile, setVerifyingFile] = useState<string | null>(null);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);
  const [copiedHashFile, setCopiedHashFile] = useState<string | null>(null);

  const fetchBackups = useCallback(async (silent = false) => {
    if (!silent) setLoadingBackups(true);
    try {
      const res = await fetch("/api/backups");
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        if (!silent) {
          toast.error(d.error || "No se pudo consultar el listado de respaldos.");
        }
        return;
      }
      const data = (await res.json()) as {
        backups?: BackupEntryView[];
        retentionDays?: number;
      };
      setBackups(data.backups || []);
      if (typeof data.retentionDays === "number") {
        setRetentionDays(data.retentionDays);
      }
    } catch {
      if (!silent) {
        toast.error("Error de red cargando las copias de respaldo.");
      }
    } finally {
      if (!silent) setLoadingBackups(false);
    }
  }, []);

  useEffect(() => {
    void fetchBackups();
  }, [fetchBackups]);

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      const res = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create" }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.backups)) {
        setBackups(data.backups);
      } else {
        await fetchBackups(true);
      }

      if (res.ok && data.backupResult?.ok) {
        const createdLabel =
          data.backupResult.fileName || "Respaldo .sql.gz generado";
        toast.success(`Respaldo creado correctamente: ${createdLabel}`);
      } else {
        toast.error(
          data.error ||
            data.backupResult?.error ||
            "No se pudo generar el respaldo."
        );
      }
    } catch {
      toast.error("Error de conexión al ejecutar el respaldo.");
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleVerifyBackup = async (fileName?: string) => {
    if (fileName) {
      setVerifyingFile(fileName);
    } else {
      setVerifyingLatest(true);
    }

    try {
      const res = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          ...(fileName ? { fileName } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.backups)) {
        setBackups(data.backups);
      } else {
        await fetchBackups(true);
      }

      if (!res.ok) {
        toast.error(data.error || "No se pudo verificar el respaldo.");
        return;
      }

      const v = data.verification as
        | (BackupVerificationView & { fileName: string })
        | undefined;

      if (v?.ok) {
        toast.success(
          `Integridad verificada (${v.fileName}): ${v.tablesDetected} tablas válidas y cierre SQL íntegro.`
        );
      } else {
        toast.error(
          v?.error
            ? `Fallo de integridad en ${v.fileName}: ${v.error}`
            : "El respaldo no superó la prueba de integridad."
        );
      }
    } catch {
      toast.error("Error ejecutando la verificación de integridad.");
    } finally {
      if (fileName) {
        setVerifyingFile(null);
      } else {
        setVerifyingLatest(false);
      }
    }
  };

  const handleDeleteBackup = async (entry: BackupEntryView) => {
    const ok = await confirm({
      title: "Eliminar copia de respaldo",
      description: `¿Seguro que deseas eliminar permanentemente "${entry.fileName}" (${formatBytes(entry.sizeBytes)}) y su firma SHA-256? Esta acción quedará registrada en auditoría.`,
      confirmText: "Eliminar respaldo",
      cancelText: "Cancelar",
      destructive: true,
    });
    if (!ok) return;

    setDeletingFile(entry.fileName);
    try {
      const res = await fetch(
        `/api/backups/${encodeURIComponent(entry.fileName)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`Respaldo ${entry.fileName} eliminado.`);
        setBackups((prev) =>
          prev.filter((item) => item.fileName !== entry.fileName)
        );
      } else {
        toast.error(data.error || "No se pudo eliminar el respaldo.");
      }
    } catch {
      toast.error("Error de red al eliminar el respaldo.");
    } finally {
      setDeletingFile(null);
    }
  };

  const handleCopySha256 = async (fileName: string, sha256: string) => {
    try {
      await navigator.clipboard.writeText(sha256);
      setCopiedHashFile(fileName);
      toast.success("Checksum SHA-256 copiado al portapapeles.");
      setTimeout(() => {
        setCopiedHashFile((curr) => (curr === fileName ? null : curr));
      }, 2000);
    } catch {
      toast.error("No se pudo copiar el checksum al portapapeles.");
    }
  };

  const totalBytes = backups.reduce((acc, b) => acc + b.sizeBytes, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <Card className="xl:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-4 text-muted-foreground" />
              Monitoreo activo de red
            </CardTitle>
            <CardDescription>
              Umbrales de verificación y respuesta automática ante caídas de
              equipos críticos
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

        <Card className="xl:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="size-4 text-muted-foreground" />
              Política de respaldo y acciones rápidas
            </CardTitle>
            <CardDescription>
              Volcado PostgreSQL comprimido en flujo con firma criptográfica
              SHA-256 y espejo de adjuntos
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-lg border border-border bg-muted/25 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="size-3.5 shrink-0" />
                  <span>Programación</span>
                </div>
                <p className="font-semibold text-foreground">
                  Diario · 03:00 am
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Retención de {retentionDays} días
                </p>
              </div>

              <div className="rounded-lg border border-border bg-muted/25 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <HardDrive className="size-3.5 shrink-0" />
                  <span>Motor Gzip</span>
                </div>
                <p className="font-semibold text-foreground">
                  Streaming .sql.gz
                </p>
                <p className="text-[11px] text-muted-foreground">
                  SHA-256 al vuelo (0 RAM extra)
                </p>
              </div>

              <div className="rounded-lg border border-border bg-muted/25 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <ShieldCheck className="size-3.5 shrink-0" />
                  <span>Integridad</span>
                </div>
                <p className="font-semibold text-foreground">
                  Verificación semanal
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Valida DDL y cierre pg_dump
                </p>
              </div>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              Los respaldos se almacenan con permisos restringidos (
              <code className="font-mono text-foreground">0600</code>) en{" "}
              <code className="font-mono text-foreground">backups/</code> junto
              con su archivo{" "}
              <code className="font-mono text-foreground">.sha256</code> y una
              réplica sincronizada de{" "}
              <code className="font-mono text-foreground">uploads/</code>.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                onClick={handleCreateBackup}
                disabled={creatingBackup || verifyingLatest}
              >
                {creatingBackup ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Database className="size-4" />
                )}
                Crear respaldo .sql.gz ahora
              </Button>

              <Button
                variant="outline"
                onClick={() => handleVerifyBackup()}
                disabled={
                  verifyingLatest || creatingBackup || backups.length === 0
                }
              >
                {verifyingLatest ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ShieldCheck className="size-4" />
                )}
                Verificar último respaldo
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <FileArchive className="size-4 text-muted-foreground" />
              Gestor de Copias de Respaldo e Integridad SHA-256
            </CardTitle>
            <CardDescription>
              Descarga segura auditada, validación de restauración en streaming
              y control de retención en servidor
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Badge variant="outline" className="font-normal">
              {backups.length} {backups.length === 1 ? "archivo" : "archivos"} ·{" "}
              {formatBytes(totalBytes)}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchBackups()}
              disabled={loadingBackups}
            >
              <RefreshCw
                className={`size-3.5 ${loadingBackups ? "animate-spin" : ""}`}
              />
              Actualizar
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {loadingBackups ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Cargando inventario de respaldos…
            </div>
          ) : backups.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/15 px-4 py-10 text-center space-y-2">
              <Database className="size-6 mx-auto text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">
                Aún no hay respaldos registrados en <code className="font-mono">backups/</code>
              </p>
              <p className="text-xs text-muted-foreground">
                Ejecuta «Crear respaldo .sql.gz ahora» para generar la primera
                copia firmada con SHA-256.
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Archivo</TableHead>
                    <TableHead>Fecha y hora</TableHead>
                    <TableHead>Tamaño</TableHead>
                    <TableHead>Checksum SHA-256</TableHead>
                    <TableHead>Estado de verificación</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {backups.map((b) => {
                    const isVerifyingThis = verifyingFile === b.fileName;
                    const isDeletingThis = deletingFile === b.fileName;
                    const isCopied = copiedHashFile === b.fileName;

                    return (
                      <TableRow key={b.fileName}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <FileArchive className="size-4 text-muted-foreground shrink-0" />
                            <span className="font-mono text-xs text-foreground">
                              {b.fileName}
                            </span>
                            {b.compressed && (
                              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                GZIP
                              </Badge>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(b.createdAt)}
                        </TableCell>

                        <TableCell className="text-xs font-medium tabular-nums whitespace-nowrap">
                          {formatBytes(b.sizeBytes)}
                        </TableCell>

                        <TableCell>
                          {b.sha256 ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopySha256(b.fileName, b.sha256!)
                              }
                              title={`Copiar SHA-256 completo:\n${b.sha256}`}
                              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 hover:bg-muted px-2 py-1 font-mono text-[11px] text-foreground transition-colors cursor-pointer"
                            >
                              <span>{truncateSha256(b.sha256)}</span>
                              {isCopied ? (
                                <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="size-3 text-muted-foreground" />
                              )}
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>

                        <TableCell>
                          {b.verification ? (
                            b.verification.ok ? (
                              <div className="space-y-0.5">
                                <Badge variant="success">
                                  <ShieldCheck className="size-3" />
                                  Verificado · {b.verification.tablesDetected}{" "}
                                  tablas
                                </Badge>
                                <p className="text-[11px] text-muted-foreground">
                                  SQL: {formatBytes(b.verification.uncompressedBytes)}
                                </p>
                              </div>
                            ) : (
                              <div
                                className="space-y-0.5"
                                title={b.verification.error}
                              >
                                <Badge variant="destructive">
                                  <AlertTriangle className="size-3" />
                                  Error
                                </Badge>
                                {b.verification.error && (
                                  <p className="text-[11px] text-rose-600 dark:text-rose-400 line-clamp-1 max-w-xs">
                                    {b.verification.error}
                                  </p>
                                )}
                              </div>
                            )
                          ) : (
                            <Badge variant="warning">Pendiente</Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={isVerifyingThis || isDeletingThis}
                              onClick={() => handleVerifyBackup(b.fileName)}
                              title="Verificar checksum SHA-256 y estructura SQL"
                            >
                              {isVerifyingThis ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <ShieldCheck className="size-3.5" />
                              )}
                              <span className="hidden md:inline">Verificar</span>
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              asChild
                              title="Descargar respaldo firmado"
                            >
                              <a
                                href={`/api/backups/${encodeURIComponent(b.fileName)}`}
                                download={b.fileName}
                              >
                                <Download className="size-3.5" />
                                <span className="hidden md:inline">Descargar</span>
                              </a>
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              disabled={isDeletingThis || isVerifyingThis}
                              onClick={() => handleDeleteBackup(b)}
                              className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                              title="Eliminar respaldo del servidor"
                            >
                              {isDeletingThis ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="size-3.5" />
                              )}
                              <span className="sr-only">Eliminar</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
