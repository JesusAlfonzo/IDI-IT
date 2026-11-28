"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  Clock,
  MessageSquare,
  CheckCircle2,
  Send,
  Monitor,
  AlertTriangle,
  BookOpen,
  LifeBuoy,
} from "lucide-react";
import { TICKET_PRIORITIES, TICKET_STATUSES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

interface TicketEventRow {
  id: number;
  userName: string | null;
  type: string;
  message: string | null;
  createdAt: string;
}

interface TicketDetail {
  id: number;
  ticketCode: string;
  reporterName: string;
  departmentName: string | null;
  title: string;
  description: string;
  priority: string;
  status: string;
  source: string;
  resolution: string | null;
  createdAt: string;
  firstResponseAt: string | null;
  responseDueAt: string | null;
  resolutionDueAt: string | null;
  resolvedAt: string | null;
  sla: {
    state: "CUMPLIDO" | "OK" | "EN_RIESGO" | "VENCIDO" | "SIN_SLA";
    label: string;
    percentUsed: number;
  };
  asset: { id: number; assetCode: string; name: string; category: string } | null;
  assignedTo: { id: number; name: string; email: string } | null;
  events: TicketEventRow[];
}

export default function TicketDetailPage() {
  const params = useParams<{ id: string }>();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState("");
  const [resolution, setResolution] = useState("");
  const [convertMaint, setConvertMaint] = useState(false);
  const [stockItems, setStockItems] = useState<
    { id: number; sku: string; name: string }[]
  >([]);
  const [stockLocations, setStockLocations] = useState<
    { id: number; name: string }[]
  >([]);
  const [stockItemId, setStockItemId] = useState("");
  const [stockLocId, setStockLocId] = useState("");
  const [stockQty, setStockQty] = useState("1");

  useEffect(() => {
    fetch("/api/stock/items")
      .then((r) => (r.ok ? r.json() : { items: [], locations: [] }))
      .then((d) => {
        setStockItems(d.items || []);
        setStockLocations(d.locations || []);
        if (d.locations?.[0]) setStockLocId(String(d.locations[0].id));
      });
  }, []);

  const load = useCallback(async () => {
    const res = await fetch(`/api/tickets/${params.id}`);
    if (res.ok) {
      const d = await res.json();
      setTicket(d.ticket);
      setResolution(d.ticket?.resolution || "");
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function updateField(patch: Record<string, unknown>, msg?: string) {
    if (!ticket) return;
    const res = await fetch(`/api/tickets/${ticket.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      if (msg) toast.success(msg);
      load();
    } else {
      toast.error("No se pudo actualizar el ticket");
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || !comment.trim()) return;
    const res = await fetch(`/api/tickets/${ticket.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: comment }),
    });
    if (res.ok) {
      toast.success("Comentario registrado");
      setComment("");
      load();
    }
  }

  if (loading) {
    return <PageLoadingSkeleton cards={0} />;
  }

  if (!ticket) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Ticket no encontrado.
      </Card>
    );
  }

  const pMeta = TICKET_PRIORITIES.find((p) => p.value === ticket.priority);
  const sMeta = TICKET_STATUSES.find((s) => s.value === ticket.status);
  const slaTone =
    ticket.sla.state === "VENCIDO"
      ? "danger"
      : ticket.sla.state === "EN_RIESGO"
        ? "warning"
        : ticket.sla.state === "CUMPLIDO"
          ? "success"
          : "info";

  const barColor =
    ticket.sla.state === "VENCIDO"
      ? "bg-rose-500"
      : ticket.sla.state === "EN_RIESGO"
        ? "bg-amber-500"
        : "bg-emerald-500";

  return (
    <div className="space-y-6">
      <PageHeader
        icon={LifeBuoy}
        backHref="/tickets"
        backLabel="Volver a tickets"
        title={ticket.title}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="font-mono">
              {ticket.ticketCode}
            </Badge>
            {ticket.source === "MONITOR" && (
              <Badge variant="secondary">Automático (Monitor)</Badge>
            )}
          </div>
        }
        description={
          <>
            Reportado por <strong className="text-foreground">{ticket.reporterName}</strong>
            {ticket.departmentName ? ` (${ticket.departmentName})` : ""} ·{" "}
            {new Date(ticket.createdAt).toLocaleString("es-ES")}
          </>
        }
        actions={
          <>
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${pMeta?.color || ""}`}
            >
              Prioridad {pMeta?.label || ticket.priority}
            </span>
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${sMeta?.color || ""}`}
            >
              {sMeta?.label || ticket.status}
            </span>
            <StatusBadge tone={slaTone} pulse={ticket.sla.state === "VENCIDO"}>
              {ticket.sla.label}
            </StatusBadge>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Description & Conversation */}
        <div className="xl:col-span-8 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Descripción del problema</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-foreground/90 whitespace-pre-line leading-relaxed">
                {ticket.description}
              </p>
              {ticket.asset && (
                <div className="pt-3 border-t border-border">
                  <Link
                    href={`/equipos/${ticket.asset.id}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs font-medium text-foreground hover:bg-muted/60 transition-colors"
                  >
                    <Monitor className="size-4 text-muted-foreground" />
                    <span>
                      Equipo afectado:{" "}
                      <span className="font-mono font-semibold">{ticket.asset.assetCode}</span> —{" "}
                      {ticket.asset.name}
                    </span>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="size-4 text-muted-foreground" />
                Línea de tiempo y notas internas
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {ticket.events.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3">
                  Aún no hay comentarios ni eventos registrados en este ticket.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {ticket.events.map((ev) => (
                    <div
                      key={ev.id}
                      className={`rounded-lg border p-3 text-xs ${
                        ev.type === "SLA_BREACH"
                          ? "border-rose-500/30 bg-rose-500/10"
                          : ev.type === "SLA_WARNING"
                            ? "border-amber-500/30 bg-amber-500/10"
                            : "border-border bg-muted/25"
                      }`}
                    >
                      <div className="flex items-center justify-between text-muted-foreground mb-1">
                        <strong className="text-foreground">
                          {ev.userName || "Sistema"}
                        </strong>
                        <span>
                          {new Date(ev.createdAt).toLocaleString("es-ES")}
                        </span>
                      </div>
                      <p className="text-foreground/90 whitespace-pre-line">
                        {ev.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={handleAddComment}
                className="pt-3 border-t border-border flex flex-col sm:flex-row gap-2"
              >
                <Input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Escribe una nota de seguimiento o diagnóstico..."
                  className="flex-1"
                />
                <Button type="submit" size="sm" className="shrink-0">
                  <Send className="size-3.5" />
                  Comentar
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Sticky Metadata, SLA & KB Sidebar */}
        <div className="xl:col-span-4 xl:sticky xl:top-20 space-y-4">
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Clock className="size-3.5 text-muted-foreground" />
                Cumplimiento SLA ({ticket.sla.percentUsed}%)
              </span>
              <StatusBadge tone={slaTone} pulse={ticket.sla.state === "VENCIDO"}>
                {ticket.sla.label}
              </StatusBadge>
            </div>
            <Progress
              value={ticket.sla.percentUsed}
              indicatorClassName={barColor}
            />
            <div className="grid grid-cols-1 gap-1.5 pt-1 text-xs text-muted-foreground">
              <div className="flex items-center justify-between gap-2">
                <span>1ra respuesta:</span>
                <strong className="text-foreground text-right">
                  {ticket.firstResponseAt
                    ? new Date(ticket.firstResponseAt).toLocaleString("es-ES")
                    : ticket.responseDueAt
                      ? `Plazo ${new Date(ticket.responseDueAt).toLocaleString("es-ES")}`
                      : "—"}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Plazo resolución:</span>
                <strong className="text-foreground text-right">
                  {ticket.resolutionDueAt
                    ? new Date(ticket.resolutionDueAt).toLocaleString("es-ES")
                    : "—"}
                </strong>
              </div>
              {ticket.assignedTo && (
                <div className="flex items-center justify-between gap-2">
                  <span>Asignado a:</span>
                  <strong className="text-foreground text-right">
                    {ticket.assignedTo.name}
                  </strong>
                </div>
              )}
            </div>
          </Card>

          {ticket.sla.state === "VENCIDO" && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-400 flex gap-2">
              <AlertTriangle className="size-4 shrink-0 mt-0.5" />
              <p>
                Este ticket superó su tiempo objetivo de SLA. Prioriza su atención y documenta la solución.
              </p>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Gestión del ticket</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Estado</Label>
                <NativeSelect
                  value={ticket.status}
                  onChange={(e) =>
                    updateField(
                      { status: e.target.value },
                      "Estado del ticket actualizado"
                    )
                  }
                >
                  {TICKET_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label>Prioridad (recalcula SLA)</Label>
                <NativeSelect
                  value={ticket.priority}
                  onChange={(e) =>
                    updateField(
                      { priority: e.target.value },
                      "Prioridad actualizada"
                    )
                  }
                >
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="pt-3 border-t border-border space-y-3">
                <div className="space-y-1.5">
                  <Label>Solución aplicada</Label>
                  <Textarea
                    rows={4}
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    placeholder="Describe cómo se resolvió el problema..."
                  />
                </div>

                {ticket.asset && (
                  <div className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs">
                    <span className="pr-2">
                      Registrar como mantenimiento correctivo
                    </span>
                    <Switch
                      checked={convertMaint}
                      onCheckedChange={setConvertMaint}
                    />
                  </div>
                )}

                {stockItems.length > 0 && (
                  <div className="rounded-lg border border-border bg-muted/30 p-2.5 space-y-2 text-xs">
                    <Label>Descontar repuesto del stock (opcional)</Label>
                    <NativeSelect
                      value={stockItemId}
                      onChange={(e) => setStockItemId(e.target.value)}
                    >
                      <option value="">-- Ningún repuesto --</option>
                      {stockItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.sku} — {it.name}
                        </option>
                      ))}
                    </NativeSelect>
                    {stockItemId && (
                      <div className="flex gap-1.5">
                        <div className="flex-1">
                          <NativeSelect
                            value={stockLocId}
                            onChange={(e) => setStockLocId(e.target.value)}
                          >
                            {stockLocations.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                          </NativeSelect>
                        </div>
                        <Input
                          type="number"
                          min={1}
                          value={stockQty}
                          onChange={(e) => setStockQty(e.target.value)}
                          className="w-20"
                        />
                      </div>
                    )}
                  </div>
                )}

                <Button
                  type="button"
                  className="w-full"
                  onClick={() => {
                    updateField(
                      {
                        status: "RESUELTO",
                        resolution,
                        convertToMaintenance: convertMaint,
                        ...(stockItemId && stockLocId
                          ? {
                              stockUsed: [
                                {
                                  itemId: Number(stockItemId),
                                  locationId: Number(stockLocId),
                                  quantity: Number(stockQty) || 1,
                                },
                              ],
                            }
                          : {}),
                      },
                      "Ticket marcado como resuelto"
                    );
                    setStockItemId("");
                  }}
                >
                  <CheckCircle2 className="size-4" />
                  Marcar como resuelto
                </Button>

                {(ticket.status === "RESUELTO" ||
                  ticket.status === "CERRADO" ||
                  resolution.trim()) && (
                  <Button variant="outline" size="sm" className="w-full" asChild>
                    <Link
                      href={`/conocimiento?nuevo=1&ticketId=${ticket.id}&title=${encodeURIComponent(
                        ticket.title
                      )}&problem=${encodeURIComponent(
                        ticket.description
                      )}&solution=${encodeURIComponent(
                        resolution || ticket.resolution || ""
                      )}`}
                    >
                      <BookOpen className="size-3.5" />
                      Convertir solución en guía TI
                    </Link>
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
