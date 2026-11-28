"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Printer, Server } from "lucide-react";
import { getCategoryLabel, formatDateES } from "@shared/constants";
import { apiFetch, getErrorMessage } from "@/lib/api-client";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface ActaDetail {
  id: number;
  actaNumber: string;
  assignedDate: string;
  returnedDate: string | null;
  conditionNotes: string | null;
  asset: {
    id: number;
    assetCode: string;
    name: string;
    category: string;
    subcategory: string;
    brand: string | null;
    model: string | null;
    serialNumber: string | null;
    specs: Record<string, string>;
  };
  employee: {
    fullName: string;
    position: string | null;
    email: string | null;
    department: { name: string } | null;
  };
  assignedBy: { name: string } | null;
}

export default function ActaDetailPage() {
  const params = useParams<{ id: string }>();
  const [acta, setActa] = useState<ActaDetail | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ assignment: ActaDetail }>(`/api/assignments/${params.id}`)
      .then((d) => {
        setActa(d.assignment || null);
        setLoading(false);
      })
      .catch((err) => {
        setErrorMsg(getErrorMessage(err, "Acta no encontrada."));
        setLoading(false);
      });
  }, [params.id]);

  if (loading) return <PageLoadingSkeleton cards={0} />;
  if (!acta)
    return (
      <Card className="p-6 text-sm text-destructive">
        {errorMsg || "Acta no encontrada."}
      </Card>
    );

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          backHref="/personal"
          backLabel="Volver a personal y actas"
          title={`Acta ${acta.actaNumber}`}
          description={`${acta.employee.fullName} · ${acta.asset.assetCode} (${acta.asset.name})`}
          actions={
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="size-3.5" />
              Imprimir / Guardar PDF
            </Button>
          }
        />
      </div>

      {/* Printable Sheet (always crisp black-on-white even in Dark Mode) */}
      <div className="rounded-2xl border border-border/60 bg-muted/30 p-4 sm:p-8 print:border-0 print:bg-transparent print:p-0">
        <article className="print-card print-sheet mx-auto max-w-[210mm] print:max-w-none rounded-2xl border border-zinc-200 shadow-xs p-8 sm:p-10 space-y-6">
        <header className="border-b-2 border-zinc-900 pb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
              <Server className="size-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-500">
                Departamento de Tecnología · IDI-IT
              </p>
              <h1 className="text-lg font-bold text-zinc-900">
                ACTA DE ENTREGA DE EQUIPO TECNOLÓGICO
              </h1>
            </div>
          </div>
          <div className="text-right text-xs shrink-0">
            <p className="font-mono font-bold text-sm text-zinc-900">
              {acta.actaNumber}
            </p>
            <p className="text-zinc-600">
              Fecha: {formatDateES(acta.assignedDate)}
            </p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-4 text-sm bg-zinc-50 p-4 rounded-xl border border-zinc-200">
          <div>
            <p className="text-[11px] text-zinc-500 uppercase font-semibold">
              Empleado receptor
            </p>
            <p className="font-semibold text-zinc-900 mt-0.5">
              {acta.employee.fullName}
            </p>
            <p className="text-xs text-zinc-600">
              {acta.employee.position || "—"}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500 uppercase font-semibold">
              Departamento
            </p>
            <p className="font-semibold text-zinc-900 mt-0.5">
              {acta.employee.department?.name || "—"}
            </p>
            <p className="text-xs text-zinc-600">{acta.employee.email || ""}</p>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
            Detalle del equipo entregado
          </h2>
          <table className="w-full text-sm border border-zinc-200 text-zinc-900">
            <tbody className="divide-y divide-zinc-200">
              <tr>
                <td className="px-3 py-2 bg-zinc-50 font-medium text-zinc-600 w-44">
                  Código de Activo
                </td>
                <td className="px-3 py-2 font-mono font-bold">
                  {acta.asset.assetCode}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2 bg-zinc-50 font-medium text-zinc-600">
                  Equipo
                </td>
                <td className="px-3 py-2 font-semibold">{acta.asset.name}</td>
              </tr>
              <tr>
                <td className="px-3 py-2 bg-zinc-50 font-medium text-zinc-600">
                  Categoría / Tipo
                </td>
                <td className="px-3 py-2">
                  {getCategoryLabel(acta.asset.category)} (
                  {acta.asset.subcategory})
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2 bg-zinc-50 font-medium text-zinc-600">
                  Marca / Modelo
                </td>
                <td className="px-3 py-2">
                  {[acta.asset.brand, acta.asset.model]
                    .filter(Boolean)
                    .join(" ") || "—"}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2 bg-zinc-50 font-medium text-zinc-600">
                  Número de Serial
                </td>
                <td className="px-3 py-2 font-mono">
                  {acta.asset.serialNumber || "—"}
                </td>
              </tr>
              {acta.conditionNotes && (
                <tr>
                  <td className="px-3 py-2 bg-zinc-50 font-medium text-zinc-600">
                    Condición / Accesorios
                  </td>
                  <td className="px-3 py-2">{acta.conditionNotes}</td>
                </tr>
              )}
              {acta.returnedDate && (
                <tr>
                  <td className="px-3 py-2 bg-amber-50 font-medium text-amber-900">
                    Fecha de Devolución
                  </td>
                  <td className="px-3 py-2 font-semibold text-amber-900">
                    {formatDateES(acta.returnedDate)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="text-xs text-zinc-600 leading-relaxed bg-zinc-50 p-4 rounded-xl border border-zinc-200">
          <strong className="text-zinc-900">
            Cláusula de Responsabilidad:
          </strong>{" "}
          El colaborador declara recibir el equipo descrito en óptimas
          condiciones de funcionamiento, comprometiéndose a utilizarlo
          exclusivamente para fines laborales, velar por su cuidado y notificar
          oportunamente al Departamento de Tecnología ante cualquier falla, daño
          o requerimiento de mantenimiento.
        </section>

        <footer className="pt-12 grid grid-cols-2 gap-12 text-center text-xs text-zinc-600">
          <div>
            <div className="border-t border-zinc-400 pt-2 font-semibold text-zinc-900">
              {acta.assignedBy?.name || "Departamento de TI"}
            </div>
            <p>Entrega (Tecnología)</p>
          </div>
          <div>
            <div className="border-t border-zinc-400 pt-2 font-semibold text-zinc-900">
              {acta.employee.fullName}
            </div>
            <p>Recibe Conforme (Firma)</p>
          </div>
        </footer>
        </article>
      </div>
    </div>
  );
}
