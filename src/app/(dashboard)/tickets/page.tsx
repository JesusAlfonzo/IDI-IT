"use client";

import React, { useEffect, useRef, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Plus,
  LifeBuoy,
  CheckCircle2,
  Wrench,
  BookOpen,
  RotateCcw,
  Flame,
  Clock,
} from "lucide-react";
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  formatDateES,
} from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { CardListSkeleton } from "@/components/shared/loading-skeleton";
import { PaginationBar } from "@/components/shared/pagination-bar";
import type { PaginationMeta } from "@/shared/schemas/pagination";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface TicketRow {
  id: number;
  ticketCode: string;
  reporterName: string;
  departmentName: string | null;
  title: string;
  description: string;
  priority: string;
  status: string;
  resolution: string | null;
  createdAt: string;
  source?: string;
  sla?: {
    state: "CUMPLIDO" | "OK" | "EN_RIESGO" | "VENCIDO" | "SIN_SLA";
    label: string;
    percentUsed: number;
  };
  asset: { id: number; assetCode: string; name: string } | null;
  assignedTo: { id: number; name: string } | null;
}

interface AssetOption {
  id: number;
  assetCode: string;
  name: string;
}

function TicketsContent() {
  const searchParams = useSearchParams();
  const openFromQuery =
    searchParams.get("nuevo") === "1" || searchParams.get("new") === "1";
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [slaFilter, setSlaFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("urgent");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(openFromQuery);
  const [resolvingTicket, setResolvingTicket] = useState<TicketRow | null>(null);
  const [resolutionText, setResolutionText] = useState("");
  const [convertToMaint, setConvertToMaint] = useState(false);

  useEffect(() => {
    if (openFromQuery) setShowCreate(true);
  }, [openFromQuery]);

  const activeFilters =
    (statusFilter !== "ALL" ? 1 : 0) +
    (priorityFilter !== "ALL" ? 1 : 0) +
    (slaFilter !== "ALL" ? 1 : 0);

  const resetFilters = () => {
    setStatusFilter("ALL");
    setPriorityFilter("ALL");
    setSlaFilter("ALL");
    setPage(1);
  };

  // Create form
  const [reporterName, setReporterName] = useState("");
  const [departmentName, setDepartmentName] = useState("");
  const [assetId, setAssetId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("MEDIA");
  const [suggestedKb, setSuggestedKb] = useState<
    { id: number; title: string; category: string }[]
  >([]);

  useEffect(() => {
    const q = title.trim();
    if (q.length < 3) {
      setSuggestedKb([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/kb?suggest=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : { articles: [] }))
        .then((d) => setSuggestedKb(d.articles || []));
    }, 250);
    return () => clearTimeout(timer);
  }, [title]);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (priorityFilter !== "ALL") params.set("priority", priorityFilter);
    if (slaFilter !== "ALL") params.set("sla", slaFilter);
    if (sortBy) params.set("sort", sortBy);
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    const res = await fetch(`/api/tickets?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setTickets(data.tickets || []);
      if (data.pagination) {
        setPagination(data.pagination);
        if (page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages);
        }
      }
    }
    setLoading(false);
  }, [statusFilter, priorityFilter, slaFilter, sortBy, page, pageSize]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const assetsLoaded = useRef(false);

  useEffect(() => {
    if (!showCreate || assetsLoaded.current) return;
    assetsLoaded.current = true;
    fetch("/api/assets?compact=1")
      .then((r) => (r.ok ? r.json() : { assets: [] }))
      .then((d) => setAssets(d.assets || []))
      .catch(() => {
        assetsLoaded.current = false;
      });
  }, [showCreate]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reporterName,
        departmentName,
        assetId: assetId ? Number(assetId) : null,
        title,
        description,
        priority,
      }),
    });
    if (res.ok) {
      toast.success("Ticket registrado");
      setShowCreate(false);
      setReporterName("");
      setDepartmentName("");
      setAssetId("");
      setTitle("");
      setDescription("");
      loadTickets();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al crear ticket");
    }
  }

  async function handleResolve(e: React.FormEvent) {
    e.preventDefault();
    if (!resolvingTicket) return;
    const res = await fetch(`/api/tickets/${resolvingTicket.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "RESUELTO",
        resolution: resolutionText,
        convertToMaintenance: convertToMaint,
      }),
    });
    if (res.ok) {
      toast.success(`Ticket ${resolvingTicket.ticketCode} marcado como resuelto`);
      setResolvingTicket(null);
      setResolutionText("");
      setConvertToMaint(false);
      loadTickets();
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={LifeBuoy}
        title="Tickets y Registro de Fallas"
        description="Mesa de ayuda interna con seguimiento de tiempos objetivo de respuesta y resolución (SLA)."
        actions={
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="size-3.5" />
            Nuevo ticket
          </Button>
        }
      />

      {/* Quick Filter Pills & Filter Bar */}
      <Card className="p-3 space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <Button
            type="button"
            variant={
              statusFilter === "ALL" && slaFilter === "ALL"
                ? "default"
                : "outline"
            }
            size="xs"
            onClick={() => {
              setStatusFilter("ALL");
              setSlaFilter("ALL");
              setPage(1);
            }}
            className="rounded-full shrink-0"
          >
            Todos
          </Button>
          <Button
            type="button"
            variant={slaFilter === "VENCIDO" ? "destructive" : "outline"}
            size="xs"
            onClick={() => {
              setSlaFilter(slaFilter === "VENCIDO" ? "ALL" : "VENCIDO");
              setPage(1);
            }}
            className="rounded-full shrink-0"
          >
            <Flame className="size-3" />
            SLA vencido
          </Button>
          <Button
            type="button"
            variant={slaFilter === "EN_RIESGO" ? "default" : "outline"}
            size="xs"
            onClick={() => {
              setSlaFilter(slaFilter === "EN_RIESGO" ? "ALL" : "EN_RIESGO");
              setPage(1);
            }}
            className="rounded-full shrink-0"
          >
            <Clock className="size-3" />
            En riesgo
          </Button>
          <span className="h-4 w-px bg-border mx-1 shrink-0" />
          {TICKET_STATUSES.map((s) => {
            const active = statusFilter === s.value;
            return (
              <Button
                key={s.value}
                type="button"
                variant={active ? "secondary" : "ghost"}
                size="xs"
                onClick={() => {
                  setStatusFilter(active ? "ALL" : s.value);
                  setPage(1);
                }}
                className={`rounded-full shrink-0 ${
                  active ? "ring-1 ring-border font-semibold" : "text-muted-foreground"
                }`}
              >
                {s.label}
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-border/60">
          <div className="w-full sm:w-44">
            <NativeSelect
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Todos los estados</option>
              {TICKET_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-full sm:w-48">
            <NativeSelect
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Todas las prioridades</option>
              {TICKET_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  Prioridad: {p.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-full sm:w-48">
            <NativeSelect
              value={slaFilter}
              onChange={(e) => {
                setSlaFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Todos los SLA</option>
              <option value="ATENCION">En riesgo o vencidos</option>
              <option value="VENCIDO">Solo vencidos</option>
              <option value="EN_RIESGO">Solo por vencer</option>
            </NativeSelect>
          </div>
          {activeFilters > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3.5" />
              Limpiar
              <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px]">
                {activeFilters}
              </Badge>
            </Button>
          )}
          <div className="w-full sm:w-56 sm:ml-auto">
            <NativeSelect
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
            >
              <option value="urgent">Orden: Más urgentes (SLA)</option>
              <option value="recent">Orden: Más recientes</option>
            </NativeSelect>
          </div>
        </div>
      </Card>

      {/* Tickets List */}
      <div className="space-y-2.5">
        {loading ? (
          <CardListSkeleton count={5} />
        ) : tickets.length === 0 ? (
          <EmptyState
            icon={LifeBuoy}
            title="Sin tickets registrados"
            description="No hay incidencias que coincidan con los filtros actuales."
            action={
              <Button size="sm" onClick={() => setShowCreate(true)}>
                <Plus className="size-3.5" />
                Reportar falla
              </Button>
            }
          />
        ) : (
          <>
            {tickets.map((t) => {
              const prMeta = TICKET_PRIORITIES.find((p) => p.value === t.priority);
              const stMeta = TICKET_STATUSES.find((s) => s.value === t.status);
              const slaTone =
                t.sla?.state === "VENCIDO"
                  ? "danger"
                  : t.sla?.state === "EN_RIESGO"
                    ? "warning"
                    : t.sla?.state === "CUMPLIDO"
                      ? "success"
                      : "info";

              const borderAccent =
                t.status === "RESUELTO" || t.status === "CERRADO"
                  ? "border-l-emerald-500"
                  : t.sla?.state === "VENCIDO" || t.priority === "CRITICA"
                    ? "border-l-rose-500"
                    : t.sla?.state === "EN_RIESGO" || t.priority === "ALTA"
                      ? "border-l-amber-500"
                      : "border-l-primary/50";

              return (
                <Card
                  key={t.id}
                  className={`card-interactive border-l-4 ${borderAccent} p-4 flex flex-col md:flex-row md:items-start justify-between gap-4`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {t.ticketCode}
                      </span>
                      <Link
                        href={`/tickets/${t.id}`}
                        className="font-semibold text-sm text-foreground hover:underline"
                      >
                        {t.title}
                      </Link>
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${prMeta?.color}`}
                      >
                        {prMeta?.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${stMeta?.color}`}
                      >
                        {stMeta?.label}
                      </span>
                      {t.sla && t.sla.state !== "SIN_SLA" && (
                        <StatusBadge
                          tone={slaTone}
                          pulse={t.sla.state === "VENCIDO"}
                        >
                          {t.sla.label}
                        </StatusBadge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {t.description}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground pt-0.5">
                      <span>Reporta: {t.reporterName}</span>
                      {t.departmentName && <span>Área: {t.departmentName}</span>}
                      {t.asset && (
                        <Link
                          href={`/equipos/${t.asset.id}`}
                          className="text-foreground hover:underline font-medium"
                        >
                          Equipo: {t.asset.assetCode} ({t.asset.name})
                        </Link>
                      )}
                      <span>{formatDateES(t.createdAt)}</span>
                    </div>
                    {t.resolution && (
                      <div className="mt-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400">
                        <strong>Solución:</strong> {t.resolution}
                      </div>
                    )}
                  </div>

                  {t.status !== "RESUELTO" && t.status !== "CERRADO" && (
                    <Button
                      size="xs"
                      onClick={() => {
                        setResolvingTicket(t);
                        setResolutionText("");
                        setConvertToMaint(Boolean(t.asset));
                      }}
                      className="shrink-0"
                    >
                      <CheckCircle2 className="size-3.5" />
                      Resolver
                    </Button>
                  )}
                </Card>
              );
            })}
            {pagination && pagination.total > 0 && (
              <Card className="overflow-hidden [&>div]:border-t-0">
                <PaginationBar
                  page={pagination.page}
                  pageSize={pagination.pageSize}
                  total={pagination.total}
                  totalPages={pagination.totalPages}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                  itemLabel="tickets"
                />
              </Card>
            )}
          </>
        )}
      </div>

      {/* Create Ticket Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reportar nueva falla / ticket</DialogTitle>
            <DialogDescription>
              El sistema calculará automáticamente el plazo de respuesta según la prioridad.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 pt-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Quien reporta *</Label>
                <Input
                  required
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Nombre del empleado"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Departamento / área</Label>
                <Input
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  placeholder="Ej: Contabilidad"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Equipo afectado</Label>
                <NativeSelect
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                >
                  <option value="">General / Sin equipo</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} - {a.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Prioridad</Label>
                <NativeSelect
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Título breve de la falla *</Label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: Sin acceso a internet / Impresora atascada"
              />
              {suggestedKb.length > 0 && (
                <div className="mt-2 rounded-lg border border-border bg-muted/40 p-2.5 text-xs space-y-1">
                  <p className="font-medium text-foreground flex items-center gap-1.5">
                    <BookOpen className="size-3.5 text-muted-foreground" />
                    Guías relacionadas disponibles:
                  </p>
                  {suggestedKb.map((kb) => (
                    <Link
                      key={kb.id}
                      href={`/conocimiento/${kb.id}`}
                      target="_blank"
                      className="block text-muted-foreground hover:text-foreground hover:underline"
                    >
                      • {kb.title} ({kb.category})
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Descripción detallada *</Label>
              <Textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explica qué ocurre, mensajes de error o desde cuándo sucede..."
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreate(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Crear ticket</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Resolve Ticket Dialog */}
      <Dialog
        open={Boolean(resolvingTicket)}
        onOpenChange={(o) => {
          if (!o) setResolvingTicket(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Resolver {resolvingTicket?.ticketCode}
            </DialogTitle>
            <DialogDescription>
              Registra el diagnóstico final para cerrar el tiempo de SLA.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResolve} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label>Diagnóstico y solución aplicada *</Label>
              <Textarea
                rows={3}
                required
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
                placeholder="Describe cómo se solucionó la falla..."
              />
            </div>
            {resolvingTicket?.asset && (
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-3 text-xs">
                <div className="flex items-center gap-2 pr-2">
                  <Wrench className="size-4 text-muted-foreground shrink-0" />
                  <span>
                    Registrar como mantenimiento correctivo en{" "}
                    <strong className="font-mono">
                      {resolvingTicket.asset.assetCode}
                    </strong>
                  </span>
                </div>
                <Switch
                  checked={convertToMaint}
                  onCheckedChange={setConvertToMaint}
                />
              </div>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResolvingTicket(null)}
              >
                Cancelar
              </Button>
              <Button type="submit">Marcar resuelto</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function TicketsPage() {
  return (
    <Suspense fallback={<CardListSkeleton count={5} />}>
      <TicketsContent />
    </Suspense>
  );
}
