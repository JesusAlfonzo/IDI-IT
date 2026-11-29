"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import {
  ClipboardList,
  Shield,
  Download,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AuditRow {
  id: number;
  userId: number | null;
  userName: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  entityLabel: string | null;
  changes: Record<string, { antes?: unknown; despues?: unknown } | unknown> | null;
  ip: string | null;
  createdAt: string;
}

const ACTION_LABELS: Record<string, { label: string; tone: StatusTone }> = {
  CREATE: { label: "Creación", tone: "success" },
  UPDATE: { label: "Edición", tone: "info" },
  STATUS_CHANGE: { label: "Cambio estado", tone: "warning" },
  DELETE: { label: "Eliminación", tone: "danger" },
  LOGIN: { label: "Inicio sesión", tone: "info" },
  LOGIN_FAILED: { label: "Login fallido", tone: "danger" },
  COMMENT: { label: "Comentario", tone: "neutral" },
  VIEW_SECRET: { label: "Lectura secreto", tone: "warning" },
  VAULT_UNLOCK: { label: "Desbloqueo bóveda", tone: "warning" },
  SEAT_ASSIGN: { label: "Asignación puesto", tone: "success" },
  SEAT_RELEASE: { label: "Liberación puesto", tone: "neutral" },
  STOCK_ENTRADA: { label: "Entrada stock", tone: "success" },
  STOCK_SALIDA: { label: "Salida stock", tone: "warning" },
  STOCK_TRANSFERENCIA: { label: "Transferencia stock", tone: "info" },
  STOCK_AJUSTE: { label: "Ajuste stock", tone: "info" },
  RENEW: { label: "Renovación", tone: "success" },
  SUBNET_SCAN: { label: "Escaneo subred", tone: "info" },
  AGENT_AUTOCREATE: { label: "Auto-registro agente", tone: "success" },
};

const ENTITY_LABELS: Record<string, string> = {
  Asset: "Inventario",
  AssetSoftware: "Software",
  Ticket: "Tickets",
  Maintenance: "Mantenimientos",
  Assignment: "Actas",
  Report: "Reportes",
  User: "Usuarios",
  Department: "Departamentos",
  Employee: "Personal",
  Setting: "Configuración",
  VaultItem: "Credenciales (Bóveda)",
  VaultFolder: "Carpetas de Bóveda",
  License: "Licencias",
  Contract: "Contratos",
  Supplier: "Proveedores",
  StockItem: "Artículos de Stock",
  StockLocation: "Almacenes",
  KbArticle: "Base de Conocimiento",
  Subnet: "Subredes IP",
  IpReservation: "Reservas IP",
  Attachment: "Adjuntos",
  Agent: "Agentes",
};

export default function AuditoriaPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  const [entity, setEntity] = useState("ALL");
  const [action, setAction] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), pageSize: "40" });
    if (entity !== "ALL") params.set("entity", entity);
    if (action !== "ALL") params.set("action", action);
    if (from) params.set("from", from);
    if (to) params.set("to", to);

    const res = await fetch(`/api/audit?${params.toString()}`);
    if (res.status === 403) {
      setForbidden(true);
      setLoading(false);
      return;
    }
    if (res.ok) {
      const d = await res.json();
      setLogs(d.logs || []);
      setTotal(d.total || 0);
      setTotalPages(d.totalPages || 1);
    }
    setLoading(false);
  }, [page, entity, action, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  async function exportExcel() {
    setExporting(true);
    try {
      const params = new URLSearchParams({
        page: "1",
        pageSize: "5000",
        export: "1",
      });
      if (entity !== "ALL") params.set("entity", entity);
      if (action !== "ALL") params.set("action", action);
      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const res = await fetch(`/api/audit?${params.toString()}`);
      if (!res.ok) {
        toast.error("No se pudo exportar la bitácora.");
        return;
      }
      const d = await res.json();
      const exportLogs: AuditRow[] = d.logs || [];
      const rows = exportLogs.map((l) => ({
        Fecha: new Date(l.createdAt).toLocaleString("es-ES"),
        Usuario: l.userName || "Sistema",
        Acción: ACTION_LABELS[l.action]?.label || l.action,
        Módulo: ENTITY_LABELS[l.entity] || l.entity,
        Elemento: l.entityLabel || l.entityId || "",
        Cambios: l.changes ? JSON.stringify(l.changes) : "",
        IP: l.ip || "",
      }));
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(rows),
        "Auditoría"
      );
      XLSX.writeFile(
        wb,
        `auditoria_idi_it_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      toast.success(`Bitácora exportada a Excel (${rows.length} registros)`);
    } catch {
      toast.error("Error de conexión al exportar la bitácora.");
    } finally {
      setExporting(false);
    }
  }

  if (forbidden) {
    return (
      <Card className="p-6 border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm">
        Solo el Administrador IT puede consultar la bitácora completa de auditoría.
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ClipboardList}
        title="Bitácora de Auditoría"
        description="Registro completo de creaciones, modificaciones, lecturas sensibles e inicios de sesión."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={load}>
              <RefreshCw className="size-3.5" />
              Actualizar
            </Button>
            <Button
              size="sm"
              disabled={logs.length === 0 || exporting}
              onClick={exportExcel}
            >
              <Download className="size-3.5" />
              {exporting ? "Exportando..." : "Exportar Excel"}
            </Button>
          </>
        }
      />

      {/* Filter Bar */}
      <Card className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <NativeSelect
          value={entity}
          onChange={(e) => {
            setEntity(e.target.value);
            setPage(1);
          }}
        >
          <option value="ALL">Todos los módulos</option>
          {Object.entries(ENTITY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>

        <NativeSelect
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
        >
          <option value="ALL">Todas las acciones</option>
          {Object.entries(ACTION_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </NativeSelect>

        <Input
          type="date"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
          title="Desde"
        />

        <Input
          type="date"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
          title="Hasta"
        />
      </Card>

      {/* Audit Table */}
      {loading ? (
        <TableLoadingSkeleton columns={6} rows={8} />
      ) : (
        <Card className="overflow-hidden">
          {logs.length === 0 ? (
            <EmptyState
              icon={Shield}
              title="Sin registros en bitácora"
              description="No se encontraron eventos con los filtros seleccionados."
              className="border-0 rounded-none"
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha y hora</TableHead>
                  <TableHead>Usuario</TableHead>
                  <TableHead>Acción</TableHead>
                  <TableHead>Módulo / elemento</TableHead>
                  <TableHead>Detalle de cambios</TableHead>
                  <TableHead>IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((l) => {
                  const act = ACTION_LABELS[l.action] || {
                    label: l.action,
                    tone: "neutral" as StatusTone,
                  };
                  return (
                    <TableRow key={l.id} className="align-top">
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                        {new Date(l.createdAt).toLocaleString("es-ES")}
                      </TableCell>
                      <TableCell className="font-medium text-xs whitespace-nowrap">
                        {l.userName || "Sistema"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <StatusBadge tone={act.tone} dot={false}>
                          {act.label}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="text-[11px] font-medium text-muted-foreground block">
                          {ENTITY_LABELS[l.entity] || l.entity}
                        </span>
                        <span className="text-foreground">
                          {l.entityLabel || l.entityId || "—"}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground break-words">
                        {l.changes && Object.keys(l.changes).length > 0 ? (
                          <div className="space-y-0.5">
                            {Object.entries(l.changes).map(([field, val]) => {
                              const isDiff =
                                val &&
                                typeof val === "object" &&
                                ("antes" in (val as Record<string, unknown>) ||
                                  "despues" in (val as Record<string, unknown>));
                              if (isDiff) {
                                const d = val as {
                                  antes?: unknown;
                                  despues?: unknown;
                                };
                                return (
                                  <div key={field}>
                                    <strong className="text-foreground">
                                      {field}:
                                    </strong>{" "}
                                    <span className="line-through opacity-70">
                                      {d.antes == null
                                        ? "vacío"
                                        : String(d.antes)}
                                    </span>{" "}
                                    →{" "}
                                    <span className="text-foreground font-medium">
                                      {d.despues == null
                                        ? "vacío"
                                        : String(d.despues)}
                                    </span>
                                  </div>
                                );
                              }
                              return (
                                <div key={field}>
                                  <strong className="text-foreground">
                                    {field}:
                                  </strong>{" "}
                                  {typeof val === "object"
                                    ? JSON.stringify(val)
                                    : String(val)}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-muted-foreground">
                        {l.ip || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular-nums">Total: {total} registros</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="tabular-nums">
            Página {page} de {totalPages}
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
