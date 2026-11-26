"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer, Server } from "lucide-react";
import { getCategoryLabel, formatDateES } from "@/lib/constants";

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
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/assignments/${params.id}`)
      .then((r) => r.json())
      .then((d) => {
        setActa(d.assignment || null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [params.id]);

  if (loading) return <div className="p-6 text-slate-500">Cargando acta...</div>;
  if (!acta) return <div className="p-6 text-rose-600">Acta no encontrada.</div>;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="no-print flex items-center justify-between">
        <Link
          href="/personal"
          className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a Personal y Actas
        </Link>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Imprimir / Guardar PDF
        </button>
      </div>

      <article className="print-card bg-white rounded-2xl border border-slate-200 shadow-sm p-8 sm:p-10 space-y-6">
        <header className="border-b-2 border-slate-900 pb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                Departamento de Tecnología · IDI-IT
              </p>
              <h1 className="text-lg font-bold text-slate-900">
                ACTA DE ENTREGA DE EQUIPO TECNOLÓGICO
              </h1>
            </div>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-bold text-sm text-slate-900">{acta.actaNumber}</p>
            <p className="text-slate-600">Fecha: {formatDateES(acta.assignedDate)}</p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-4 text-sm bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Empleado Receptor</p>
            <p className="font-semibold text-slate-900 mt-0.5">{acta.employee.fullName}</p>
            <p className="text-xs text-slate-600">{acta.employee.position || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Departamento</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {acta.employee.department?.name || "—"}
            </p>
            <p className="text-xs text-slate-600">{acta.employee.email || ""}</p>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Detalle del Equipo Entregado
          </h2>
          <table className="w-full text-sm border border-slate-200">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="px-3 py-2 bg-slate-50 font-medium text-slate-600 w-44">Código de Activo</td>
                <td className="px-3 py-2 font-mono font-bold text-slate-900">{acta.asset.assetCode}</td>
              </tr>
              <tr>
                <td className="px-3 py-2 bg-slate-50 font-medium text-slate-600">Equipo</td>
                <td className="px-3 py-2 font-semibold text-slate-900">{acta.asset.name}</td>
              </tr>
              <tr>
                <td className="px-3 py-2 bg-slate-50 font-medium text-slate-600">Categoría / Tipo</td>
                <td className="px-3 py-2">{getCategoryLabel(acta.asset.category)} ({acta.asset.subcategory})</td>
              </tr>
              <tr>
                <td className="px-3 py-2 bg-slate-50 font-medium text-slate-600">Marca / Modelo</td>
                <td className="px-3 py-2">{[acta.asset.brand, acta.asset.model].filter(Boolean).join(" ") || "—"}</td>
              </tr>
              <tr>
                <td className="px-3 py-2 bg-slate-50 font-medium text-slate-600">Número de Serial</td>
                <td className="px-3 py-2 font-mono">{acta.asset.serialNumber || "—"}</td>
              </tr>
              {acta.conditionNotes && (
                <tr>
                  <td className="px-3 py-2 bg-slate-50 font-medium text-slate-600">Condición / Accesorios</td>
                  <td className="px-3 py-2">{acta.conditionNotes}</td>
                </tr>
              )}
              {acta.returnedDate && (
                <tr>
                  <td className="px-3 py-2 bg-amber-50 font-medium text-amber-900">Fecha de Devolución</td>
                  <td className="px-3 py-2 font-semibold text-amber-900">
                    {formatDateES(acta.returnedDate)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200">
          <strong>Cláusula de Responsabilidad:</strong> El colaborador declara recibir el equipo
          descrito en óptimas condiciones de funcionamiento, comprometiéndose a utilizarlo
          exclusivamente para fines laborales, velar por su cuidado y notificar oportunamente al
          Departamento de Tecnología ante cualquier falla, daño o requerimiento de mantenimiento.
        </section>

        <footer className="pt-12 grid grid-cols-2 gap-12 text-center text-xs text-slate-600">
          <div>
            <div className="border-t border-slate-400 pt-2 font-semibold text-slate-900">
              {acta.assignedBy?.name || "Departamento de TI"}
            </div>
            <p>Entrega (Tecnología)</p>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-2 font-semibold text-slate-900">
              {acta.employee.fullName}
            </div>
            <p>Recibe Conforme (Firma)</p>
          </div>
        </footer>
      </article>
    </div>
  );
}
