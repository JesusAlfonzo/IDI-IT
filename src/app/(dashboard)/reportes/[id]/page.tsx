"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  Printer,
  MessageCircle,
  Mail,
  Copy,
  Check,
  Server,
} from "lucide-react";
import { formatDateES } from "@shared/constants";
import { apiFetch, getErrorMessage } from "@/lib/api-client";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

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
  metricsSnapshot: Record<string, unknown>;
  createdAt: string;
  author: { name: string; email: string } | null;
}

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch<{ report: ReportDetail }>(`/api/reports/${params.id}`)
      .then((d) => {
        setReport(d.report || null);
        setLoading(false);
      })
      .catch((err) => {
        setErrorMsg(getErrorMessage(err, "Informe no encontrado."));
        setLoading(false);
      });
  }, [params.id]);

  if (loading) return <PageLoadingSkeleton cards={0} />;
  if (!report)
    return (
      <Card className="p-6 text-sm text-destructive">
        {errorMsg || "Informe no encontrado."}
      </Card>
    );

  const m = report.metricsSnapshot || {};
  const hasMetrics = typeof m.totalAssets === "number";
  const isPazYSalvo =
    report.reportCode.startsWith("PZS-") || m.kind === "PAZ_Y_SALVO";

  const shareText =
    `*${report.reportCode} - ${report.title}*\n` +
    `Para: ${report.recipient}\n` +
    `Fecha: ${formatDateES(report.createdAt)}\n\n` +
    `*Resumen Ejecutivo:*\n${report.summary}\n` +
    (hasMetrics
      ? `\n📊 *Indicadores TI:*\n• Total Equipos: ${Number(m.totalAssets)} (${Number(m.operationalAssets || 0)} operativos)\n• Tickets abiertos: ${Number(m.openTickets || 0)}\n• Mantenimientos pendientes: ${Number(m.pendingMaintenances || 0)}\n`
      : "") +
    (report.recommendations
      ? `\n*Recomendaciones:*\n${report.recommendations}\n`
      : "") +
    `\n— ${report.author?.name || "Departamento de TI"}`;

  const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const mailUrl = `mailto:?subject=${encodeURIComponent(
    `${report.reportCode}: ${report.title}`
  )}&body=${encodeURIComponent(shareText)}`;

  async function copySummary() {
    await navigator.clipboard.writeText(shareText);
    setCopied(true);
    toast.success("Resumen copiado al portapapeles");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          backHref="/reportes"
          backLabel="Volver a reportes"
          title={report.title}
          description={`${report.reportCode} · Dirigido a ${report.recipient}`}
          actions={
            <>
              <Button size="sm" onClick={() => window.print()}>
                <Printer className="size-3.5" />
                Imprimir / PDF
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={waUrl} target="_blank" rel="noreferrer">
                  <MessageCircle className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  WhatsApp
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={mailUrl}>
                  <Mail className="size-3.5" />
                  Correo
                </a>
              </Button>
              <Button variant="outline" size="sm" onClick={copySummary}>
                {copied ? (
                  <Check className="size-3.5 text-emerald-500" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                {copied ? "Copiado" : "Copiar texto"}
              </Button>
            </>
          }
        />
      </div>

      {/* Printable Document Sheet (forced light surface even in Dark Mode) */}
      <div className="rounded-2xl border border-border/60 bg-muted/30 p-4 sm:p-8 print:border-0 print:bg-transparent print:p-0">
        <article className="print-card print-sheet mx-auto max-w-[210mm] print:max-w-none rounded-2xl border border-zinc-200 shadow-xs p-8 sm:p-10 space-y-8">
        {/* Letterhead */}
        <header className="border-b-2 border-zinc-900 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-zinc-900 text-white flex items-center justify-center">
              <Server className="size-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold tracking-widest uppercase text-zinc-500">
                Departamento de Tecnología · IDI-IT
              </p>
              <h1 className="text-xl font-bold text-zinc-900">{report.title}</h1>
            </div>
          </div>
          <div className="text-left sm:text-right text-xs text-zinc-600 space-y-0.5">
            <p className="font-mono font-bold text-sm text-zinc-900">
              {report.reportCode}
            </p>
            <p>Fecha: {formatDateES(report.createdAt)}</p>
            <p>Tipo: {report.reportType}</p>
          </div>
        </header>

        {/* Meta grid */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-zinc-50 p-4 rounded-xl border border-zinc-200 text-sm">
          <div>
            <p className="text-[11px] text-zinc-500 uppercase font-semibold">
              Dirigido a
            </p>
            <p className="font-semibold text-zinc-900 mt-0.5">
              {report.recipient}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500 uppercase font-semibold">
              Elaborado por
            </p>
            <p className="font-semibold text-zinc-900 mt-0.5">
              {report.author?.name || "Departamento de TI"}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500 uppercase font-semibold">
              Período
            </p>
            <p className="font-medium text-zinc-900 mt-0.5">
              {report.periodFrom || report.periodTo
                ? `${formatDateES(report.periodFrom)} — ${formatDateES(report.periodTo)}`
                : "General / Fecha de emisión"}
            </p>
          </div>
        </section>

        {/* Metrics Snapshot */}
        {hasMetrics && (
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              Indicadores clave de infraestructura
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-zinc-200 text-center">
                <p className="text-2xl font-bold tabular-nums text-zinc-900">
                  {Number(m.totalAssets)}
                </p>
                <p className="text-xs text-zinc-500">Total Equipos</p>
              </div>
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 text-center">
                <p className="text-2xl font-bold tabular-nums text-emerald-700">
                  {Number(m.operationalAssets || 0)}
                </p>
                <p className="text-xs text-zinc-600">Operativos</p>
              </div>
              <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/50 text-center">
                <p className="text-2xl font-bold tabular-nums text-rose-700">
                  {Number(m.openTickets || 0)}
                </p>
                <p className="text-xs text-zinc-600">Tickets Abiertos</p>
              </div>
              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 text-center">
                <p className="text-2xl font-bold tabular-nums text-amber-700">
                  {Number(m.pendingMaintenances || 0)}
                </p>
                <p className="text-xs text-zinc-600">Mant. Pendientes</p>
              </div>
            </div>
          </section>
        )}

        {/* Paz y Salvo Summary Snapshot */}
        {isPazYSalvo && (
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              Resumen de solvencia tecnológica
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 text-center">
                <p className="text-2xl font-bold tabular-nums text-emerald-700">
                  {Number(m.returnedAssetsCount ?? 0)}
                </p>
                <p className="text-xs text-zinc-600">Equipos devueltos a TI</p>
              </div>
              <div className="p-3.5 rounded-xl border border-zinc-200 text-center">
                <p className="text-2xl font-bold tabular-nums text-zinc-900">
                  {Number(m.releasedSeatsCount ?? 0)}
                </p>
                <p className="text-xs text-zinc-500">Licencias liberadas</p>
              </div>
              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 text-center">
                <p className="text-2xl font-bold tabular-nums text-amber-700">
                  {Number(m.flaggedVaultCount ?? 0)}
                </p>
                <p className="text-xs text-zinc-600">Credenciales por rotar</p>
              </div>
            </div>
          </section>
        )}

        {/* Executive Summary */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
            1. Resumen ejecutivo
          </h2>
          <p className="text-sm text-zinc-800 leading-relaxed whitespace-pre-line bg-zinc-50 p-4 rounded-xl border border-zinc-200">
            {report.summary}
          </p>
        </section>

        {/* Body */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
            2. Desarrollo y hallazgos
          </h2>
          <div className="text-sm text-zinc-800 leading-relaxed whitespace-pre-line">
            {report.bodyContent}
          </div>
        </section>

        {/* Recommendations */}
        {report.recommendations && (
          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
              3. Recomendaciones y próximos pasos
            </h2>
            <div className="text-sm text-zinc-800 leading-relaxed whitespace-pre-line bg-zinc-50 p-4 rounded-xl border border-zinc-200">
              {report.recommendations}
            </div>
          </section>
        )}

        {/* Signatures */}
        {isPazYSalvo ? (
          <footer className="pt-14 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-10 text-center text-xs text-zinc-600">
              <div className="pt-8">
                <div className="border-t-2 border-zinc-800 pt-2.5 font-bold text-zinc-900">
                  {typeof m.employeeName === "string" && m.employeeName
                    ? m.employeeName
                    : "Colaborador Saliente"}
                </div>
                <p className="font-semibold text-zinc-700 mt-0.5">
                  Entregué conforme — Empleado Saliente
                </p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  {typeof m.employeePosition === "string" && m.employeePosition
                    ? `${m.employeePosition} · `
                    : ""}
                  C.I. / Firma y Fecha
                </p>
              </div>
              <div className="pt-8">
                <div className="border-t-2 border-zinc-800 pt-2.5 font-bold text-zinc-900">
                  {report.author?.name || "Responsable de TI"}
                </div>
                <p className="font-semibold text-zinc-700 mt-0.5">
                  Recibí conforme y certifico Paz y Salvo — Departamento de TI
                </p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Firma, Sello TI y Fecha de Certificación
                </p>
              </div>
            </div>
            <p className="text-[10px] text-center text-zinc-500 border-t border-zinc-200 pt-3">
              Documento oficial de solvencia tecnológica ({report.reportCode}) válido para trámites ante{" "}
              {report.recipient}.
            </p>
          </footer>
        ) : (
          <footer className="pt-10 grid grid-cols-2 gap-10 text-center text-xs text-zinc-600">
            <div>
              <div className="border-t border-zinc-400 pt-2 font-semibold text-zinc-800">
                {report.author?.name || "Responsable de TI"}
              </div>
              <p>Departamento de Tecnología</p>
            </div>
            <div>
              <div className="border-t border-zinc-400 pt-2 font-semibold text-zinc-800">
                {report.recipient}
              </div>
              <p>Recibido / Revisado</p>
            </div>
          </footer>
        )}
        </article>
      </div>
    </div>
  );
}
