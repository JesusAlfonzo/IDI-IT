"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Printer,
  MessageCircle,
  Mail,
  Copy,
  Check,
  Server,
} from "lucide-react";
import { formatDateES } from "@/lib/constants";

interface ReportDetail {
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
  author: { name: string; email: string } | null;
}

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/reports/${params.id}`)
      .then((r) => r.json())
      .then((d) => {
        setReport(d.report || null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [params.id]);

  if (loading) return <div className="p-6 text-slate-500">Cargando informe...</div>;
  if (!report) return <div className="p-6 text-rose-600">Informe no encontrado.</div>;

  const m = report.metricsSnapshot || {};
  const hasMetrics = m.totalAssets !== undefined;

  const shareText =
    `*${report.reportCode} - ${report.title}*\n` +
    `Para: ${report.recipient}\n` +
    `Fecha: ${formatDateES(report.createdAt)}\n\n` +
    `*Resumen Ejecutivo:*\n${report.summary}\n` +
    (hasMetrics
      ? `\n📊 *Indicadores TI:*\n• Total Equipos: ${m.totalAssets} (${m.operationalAssets || 0} operativos)\n• Tickets abiertos: ${m.openTickets || 0}\n• Mantenimientos pendientes: ${m.pendingMaintenances || 0}\n`
      : "") +
    (report.recommendations ? `\n*Recomendaciones:*\n${report.recommendations}\n` : "") +
    `\n— ${report.author?.name || "Departamento de TI"}`;

  const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const mailUrl = `mailto:?subject=${encodeURIComponent(
    `${report.reportCode}: ${report.title}`
  )}&body=${encodeURIComponent(shareText)}`;

  async function copySummary() {
    await navigator.clipboard.writeText(shareText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/reportes"
          className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a Reportes
        </Link>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Imprimir / Guardar PDF
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
          >
            <MessageCircle className="w-4 h-4" />
            Enviar por WhatsApp
          </a>
          <a
            href={mailUrl}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
          >
            <Mail className="w-4 h-4" />
            Enviar por Correo
          </a>
          <button
            onClick={copySummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? "Copiado" : "Copiar texto"}
          </button>
        </div>
      </div>

      {/* Printable Document */}
      <article className="print-card bg-white rounded-2xl border border-slate-200 shadow-sm p-8 sm:p-10 space-y-8">
        {/* Letterhead */}
        <header className="border-b-2 border-slate-900 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Server className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-widest uppercase text-blue-700">
                Departamento de Tecnología · IDI-IT
              </p>
              <h1 className="text-xl font-bold text-slate-900">{report.title}</h1>
            </div>
          </div>
          <div className="text-left sm:text-right text-xs text-slate-600 space-y-0.5">
            <p className="font-mono font-bold text-sm text-slate-900">{report.reportCode}</p>
            <p>Fecha: {formatDateES(report.createdAt)}</p>
            <p>Tipo: {report.reportType}</p>
          </div>
        </header>

        {/* Meta grid */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm">
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Dirigido a</p>
            <p className="font-semibold text-slate-900 mt-0.5">{report.recipient}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Elaborado por</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {report.author?.name || "Departamento de TI"}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Período</p>
            <p className="font-medium text-slate-900 mt-0.5">
              {report.periodFrom || report.periodTo
                ? `${formatDateES(report.periodFrom)} — ${formatDateES(report.periodTo)}`
                : "General / Fecha de emisión"}
            </p>
          </div>
        </section>

        {/* Metrics Snapshot */}
        {hasMetrics && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
              Indicadores Clave de Infraestructura
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-slate-200 text-center">
                <p className="text-2xl font-bold text-slate-900">{m.totalAssets}</p>
                <p className="text-xs text-slate-500">Total Equipos</p>
              </div>
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 text-center">
                <p className="text-2xl font-bold text-emerald-700">{m.operationalAssets || 0}</p>
                <p className="text-xs text-slate-600">Operativos</p>
              </div>
              <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/40 text-center">
                <p className="text-2xl font-bold text-rose-700">{m.openTickets || 0}</p>
                <p className="text-xs text-slate-600">Tickets Abiertos</p>
              </div>
              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 text-center">
                <p className="text-2xl font-bold text-amber-700">{m.pendingMaintenances || 0}</p>
                <p className="text-xs text-slate-600">Mant. Pendientes</p>
              </div>
            </div>
          </section>
        )}

        {/* Executive Summary */}
        <section className="space-y-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            1. Resumen Ejecutivo
          </h2>
          <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line bg-blue-50/50 p-4 rounded-xl border border-blue-100">
            {report.summary}
          </p>
        </section>

        {/* Body */}
        <section className="space-y-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            2. Desarrollo y Hallazgos
          </h2>
          <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
            {report.bodyContent}
          </div>
        </section>

        {/* Recommendations */}
        {report.recommendations && (
          <section className="space-y-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
              3. Recomendaciones y Próximos Pasos
            </h2>
            <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-line bg-slate-50 p-4 rounded-xl border border-slate-200">
              {report.recommendations}
            </div>
          </section>
        )}

        {/* Signatures */}
        <footer className="pt-10 grid grid-cols-2 gap-10 text-center text-xs text-slate-600">
          <div>
            <div className="border-t border-slate-400 pt-2 font-semibold text-slate-800">
              {report.author?.name || "Responsable de TI"}
            </div>
            <p>Departamento de Tecnología</p>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-2 font-semibold text-slate-800">
              {report.recipient}
            </div>
            <p>Recibido / Revisado</p>
          </div>
        </footer>
      </article>
    </div>
  );
}
