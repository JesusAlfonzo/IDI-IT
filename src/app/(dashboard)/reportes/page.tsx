"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Plus,
  FileText,
  Printer,
  MessageCircle,
  Mail,
  Download,
} from "lucide-react";
import { REPORT_TYPES, formatDateES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import {
  CardListSkeleton,
  TableLoadingSkeleton,
} from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ReportRow {
  id: number;
  reportCode: string;
  title: string;
  recipient: string;
  reportType: string;
  periodFrom: string | null;
  periodTo: string | null;
  summary: string;
  bodyContent: string;
  recommendations: string | null;
  metricsSnapshot: Record<string, number>;
  createdAt: string;
  author: { id: number; name: string } | null;
}

function buildShareText(r: ReportRow): string {
  const m = r.metricsSnapshot || {};
  const metricsLine =
    m.totalAssets !== undefined
      ? `\n📊 *Indicadores TI:*\n• Total equipos: ${m.totalAssets} (${m.operationalAssets || 0} operativos)\n• Tickets abiertos: ${m.openTickets || 0}\n• Mantenimientos pendientes: ${m.pendingMaintenances || 0}\n`
      : "";

  return (
    `*${r.reportCode} - ${r.title}*\n` +
    `Para: ${r.recipient}\n` +
    `Fecha: ${formatDateES(r.createdAt)}\n\n` +
    `*Resumen Ejecutivo:*\n${r.summary}\n` +
    metricsLine +
    (r.recommendations
      ? `\n*Recomendaciones:*\n${r.recommendations}\n`
      : "") +
    `\n— Enviado desde IDI-IT`
  );
}

function ReportesContent() {
  const searchParams = useSearchParams();
  const wantsNew =
    searchParams.get("nuevo") === "1" || searchParams.get("new") === "1";
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(wantsNew);
  const [saving, setSaving] = useState(false);

  // Form
  const [title, setTitle] = useState("");
  const [recipient, setRecipient] = useState("Gerencia General / Jefatura");
  const [reportType, setReportType] = useState("EJECUTIVO");
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [summary, setSummary] = useState(searchParams.get("resumen") || "");
  const [bodyContent, setBodyContent] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [includeMetrics, setIncludeMetrics] = useState(true);

  useEffect(() => {
    if (wantsNew) {
      setShowModal(true);
    }
  }, [wantsNew]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/reports");
    if (res.ok) {
      const d = await res.json();
      setReports(d.reports || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        recipient,
        reportType,
        periodFrom: periodFrom || null,
        periodTo: periodTo || null,
        summary,
        bodyContent,
        recommendations,
        includeMetrics,
      }),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Informe ejecutivo guardado");
      setShowModal(false);
      setTitle("");
      setSummary("");
      setBodyContent("");
      setRecommendations("");
      loadReports();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al guardar informe");
    }
  }

  async function downloadInventoryExcel() {
    const res = await fetch("/api/assets");
    if (!res.ok) return;
    const [XLSX, { assets }] = await Promise.all([import("xlsx"), res.json()]);
    const rows = (assets || []).map((a: Record<string, unknown>) => ({
      Código: a.assetCode,
      Nombre: a.name,
      Categoría: a.category,
      Subcategoría: a.subcategory,
      Marca: a.brand || "",
      Modelo: a.model || "",
      Serial: a.serialNumber || "",
      Estado: a.status,
      Ubicación: a.location || "",
      Garantía: formatDateES(a.warrantyExpiry as string | null),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inventario TI");
    XLSX.writeFile(
      wb,
      `Reporte_Inventario_TI_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    toast.success("Inventario exportado a Excel");
  }

  async function downloadMaintExcel() {
    const res = await fetch("/api/maintenances");
    if (!res.ok) return;
    const [XLSX, { maintenances }] = await Promise.all([
      import("xlsx"),
      res.json(),
    ]);
    const rows = (maintenances || []).map((m: Record<string, unknown>) => {
      const asset = m.asset as { assetCode: string; name: string } | undefined;
      return {
        Equipo: asset ? `${asset.assetCode} - ${asset.name}` : "",
        Tipo: m.type,
        Estado: m.status,
        Programado: formatDateES(m.scheduledDate as string | null),
        Completado: formatDateES(m.completedDate as string | null),
        Descripción: m.description,
        Repuestos: m.partsReplaced || "",
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Mantenimientos");
    XLSX.writeFile(
      wb,
      `Reporte_Mantenimientos_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    toast.success("Mantenimientos exportados a Excel");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={FileText}
        title="Reportes e Informes Ejecutivos"
        description="Redacta informes gerenciales, imprímelos en formato A4/PDF o compártelos por WhatsApp y correo."
        actions={
          <Button size="sm" onClick={() => setShowModal(true)}>
            <Plus className="size-3.5" />
            Escribir nuevo informe
          </Button>
        }
      />

      {/* Quick Excel Exports */}
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-sm text-foreground">
            Exportaciones rápidas a Excel
          </h2>
          <p className="text-xs text-muted-foreground">
            Tablas completas actualizadas listas para adjuntar en presentaciones.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="xs" onClick={downloadInventoryExcel}>
            <Download className="size-3.5" />
            Inventario completo (.xlsx)
          </Button>
          <Button variant="outline" size="xs" onClick={downloadMaintExcel}>
            <Download className="size-3.5" />
            Historial mantenimientos (.xlsx)
          </Button>
        </div>
      </Card>

      {/* Reports List */}
      <div className="space-y-2.5">
        {loading ? (
          <CardListSkeleton count={4} />
        ) : reports.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Sin informes redactados"
            description="Crea tu primer informe semanal o mensual con indicadores adjuntos automáticamente."
            action={
              <Button size="sm" onClick={() => setShowModal(true)}>
                <Plus className="size-3.5" />
                Escribir informe
              </Button>
            }
          />
        ) : (
          reports.map((r) => {
            const shareText = buildShareText(r);
            const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
            const mailUrl = `mailto:?subject=${encodeURIComponent(
              `${r.reportCode}: ${r.title}`
            )}&body=${encodeURIComponent(shareText)}`;

            return (
              <Card
                key={r.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono">
                      {r.reportCode}
                    </Badge>
                    <Link
                      href={`/reportes/${r.id}`}
                      className="font-semibold text-sm text-foreground hover:underline"
                    >
                      {r.title}
                    </Link>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {r.summary}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Para: <strong className="text-foreground">{r.recipient}</strong> ·{" "}
                    {formatDateES(r.createdAt)}
                    {r.author ? ` · Autor: ${r.author.name}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button size="xs" asChild>
                    <Link href={`/reportes/${r.id}`}>
                      <Printer className="size-3.5" />
                      Ver / PDF
                    </Link>
                  </Button>
                  <Button variant="outline" size="xs" asChild>
                    <a href={waUrl} target="_blank" rel="noreferrer">
                      <MessageCircle className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      WhatsApp
                    </a>
                  </Button>
                  <Button variant="outline" size="xs" asChild>
                    <a href={mailUrl}>
                      <Mail className="size-3.5" />
                      Correo
                    </a>
                  </Button>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Create Report Dialog */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Redactar informe para jefatura</DialogTitle>
            <DialogDescription>
              Genera un documento ejecutivo formal listo para imprimir o compartir.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label>Título del informe *</Label>
              <Input
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: Informe Semanal de Soporte y Estado de Equipos TI"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label>Dirigido a *</Label>
                <Input
                  required
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tipo de reporte</Label>
                <NativeSelect
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                >
                  {REPORT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Período desde</Label>
                <Input
                  type="date"
                  value={periodFrom}
                  onChange={(e) => setPeriodFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Período hasta</Label>
                <Input
                  type="date"
                  value={periodTo}
                  onChange={(e) => setPeriodTo(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Resumen ejecutivo *</Label>
              <Textarea
                rows={2}
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Síntesis clara para gerencia..."
              />
            </div>

            <div className="space-y-1.5">
              <Label>Desarrollo, actividades y hallazgos *</Label>
              <Textarea
                rows={5}
                required
                value={bodyContent}
                onChange={(e) => setBodyContent(e.target.value)}
                placeholder="Detalla trabajos realizados, equipos revisados o incidencias resueltas..."
              />
            </div>

            <div className="space-y-1.5">
              <Label>Recomendaciones / solicitudes de compra</Label>
              <Textarea
                rows={3}
                value={recommendations}
                onChange={(e) => setRecommendations(e.target.value)}
                placeholder="Ej: 1. Adquirir 2 SSD para actualizar equipos antiguos."
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <span className="pr-3">
                Adjuntar automáticamente los <strong>indicadores actuales</strong>{" "}
                (total de equipos, operativos, tickets y mantenimientos)
              </span>
              <Switch
                checked={includeMetrics}
                onCheckedChange={setIncludeMetrics}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowModal(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando..." : "Guardar informe"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ReportesPage() {
  return (
    <Suspense fallback={<TableLoadingSkeleton columns={5} rows={5} />}>
      <ReportesContent />
    </Suspense>
  );
}
