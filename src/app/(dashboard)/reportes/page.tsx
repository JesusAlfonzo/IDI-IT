"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
import {
  Plus,
  FileText,
  Printer,
  MessageCircle,
  Mail,
  Download,
  X,
} from "lucide-react";
import { REPORT_TYPES, formatDateES } from "@/lib/constants";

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
    (r.recommendations ? `\n*Recomendaciones:*\n${r.recommendations}\n` : "") +
    `\n— Enviado desde IDI-IT`
  );
}

function ReportesContent() {
  const searchParams = useSearchParams();
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(searchParams.get("nuevo") === "1");
  const [saving, setSaving] = useState(false);

  // Form
  const [title, setTitle] = useState("");
  const [recipient, setRecipient] = useState("Gerencia General / Jefatura");
  const [reportType, setReportType] = useState("EJECUTIVO");
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [summary, setSummary] = useState("");
  const [bodyContent, setBodyContent] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [includeMetrics, setIncludeMetrics] = useState(true);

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
      setShowModal(false);
      setTitle("");
      setSummary("");
      setBodyContent("");
      setRecommendations("");
      loadReports();
    } else {
      const d = await res.json();
      alert(d.error || "Error al guardar informe");
    }
  }

  async function downloadInventoryExcel() {
    const res = await fetch("/api/assets");
    if (!res.ok) return;
    const { assets } = await res.json();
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
    XLSX.writeFile(wb, `Reporte_Inventario_TI_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  async function downloadMaintExcel() {
    const res = await fetch("/api/maintenances");
    if (!res.ok) return;
    const { maintenances } = await res.json();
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
    XLSX.writeFile(wb, `Reporte_Mantenimientos_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Centro de Reportes para Jefatura</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Redacta informes ejecutivos, imprímelos en PDF, exporta Excel o envíalos por WhatsApp y Correo.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Escribir Nuevo Informe
        </button>
      </div>

      {/* Quick Excel exports */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold text-slate-900 text-sm">Exportaciones Rápidas a Excel</h2>
          <p className="text-xs text-slate-500">
            Descarga las tablas actualizadas listas para adjuntar o analizar en Excel.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={downloadInventoryExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            Inventario Completo (.xlsx)
          </button>
          <button
            onClick={downloadMaintExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4 text-blue-600" />
            Historial Mantenimientos (.xlsx)
          </button>
        </div>
      </div>

      {/* Reports list */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-8 text-center text-slate-400">Cargando informes...</div>
        ) : reports.length === 0 ? (
          <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-400">
            Aún no has redactado informes. Haz clic en &quot;Escribir Nuevo Informe&quot; para comenzar.
          </div>
        ) : (
          reports.map((r) => {
            const shareText = buildShareText(r);
            const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
            const mailUrl = `mailto:?subject=${encodeURIComponent(
              `${r.reportCode}: ${r.title}`
            )}&body=${encodeURIComponent(shareText)}`;

            return (
              <div
                key={r.id}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span className="font-mono text-xs font-bold text-slate-600">
                      {r.reportCode}
                    </span>
                    <Link
                      href={`/reportes/${r.id}`}
                      className="font-semibold text-slate-900 hover:text-blue-600"
                    >
                      {r.title}
                    </Link>
                  </div>
                  <p className="text-sm text-slate-600 line-clamp-2">{r.summary}</p>
                  <p className="text-xs text-slate-500">
                    Para: <strong>{r.recipient}</strong> · Fecha: {formatDateES(r.createdAt)}
                    {r.author ? ` · Autor: ${r.author.name}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    href={`/reportes/${r.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Ver / PDF
                  </Link>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                  <a
                    href={mailUrl}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Correo
                  </a>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create Report Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Redactar Informe para Jefatura
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Título del Informe *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Informe Semanal de Soporte y Estado de Equipos TI"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Dirigido a (Jefe / Gerencia) *
                  </label>
                  <input
                    type="text"
                    required
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tipo de Reporte
                  </label>
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {REPORT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Período Desde (Opcional)
                  </label>
                  <input
                    type="date"
                    value={periodFrom}
                    onChange={(e) => setPeriodFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Período Hasta (Opcional)
                  </label>
                  <input
                    type="date"
                    value={periodTo}
                    onChange={(e) => setPeriodTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Resumen Ejecutivo (se incluye al compartir por WhatsApp/Correo) *
                </label>
                <textarea
                  rows={2}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Resumen corto y claro para que jefatura entienda la situación en 10 segundos..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Desarrollo, Actividades y Hallazgos *
                </label>
                <textarea
                  rows={5}
                  required
                  value={bodyContent}
                  onChange={(e) => setBodyContent(e.target.value)}
                  placeholder="Detalla los trabajos realizados, equipos revisados, fallas atendidas o estado de la red..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Recomendaciones / Solicitudes de Compra (Opcional)
                </label>
                <textarea
                  rows={3}
                  value={recommendations}
                  onChange={(e) => setRecommendations(e.target.value)}
                  placeholder="Ej: 1. Comprar 2 discos SSD para actualizar equipos antiguos. 2. Renovar antivirus."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 bg-blue-50 p-3 rounded-xl border border-blue-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeMetrics}
                  onChange={(e) => setIncludeMetrics(e.target.checked)}
                />
                <span>
                  Adjuntar automáticamente los <strong>indicadores actuales del sistema</strong>{" "}
                  (total de equipos, operativos, tickets y mantenimientos).
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? "Guardando..." : "Guardar Informe"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReportesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Cargando reportes...</div>}>
      <ReportesContent />
    </Suspense>
  );
}
