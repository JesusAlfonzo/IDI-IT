"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Plus, LifeBuoy, CheckCircle2, X, Wrench } from "lucide-react";
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  formatDateES,
} from "@/lib/constants";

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
  asset: { id: number; assetCode: string; name: string } | null;
  assignedTo: { id: number; name: string } | null;
}

interface AssetOption {
  id: number;
  assetCode: string;
  name: string;
}

export default function TicketsPage() {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [resolvingTicket, setResolvingTicket] = useState<TicketRow | null>(null);
  const [resolutionText, setResolutionText] = useState("");
  const [convertToMaint, setConvertToMaint] = useState(false);

  // Create form
  const [reporterName, setReporterName] = useState("");
  const [departmentName, setDepartmentName] = useState("");
  const [assetId, setAssetId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("MEDIA");

  const loadTickets = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (priorityFilter !== "ALL") params.set("priority", priorityFilter);
    const res = await fetch(`/api/tickets?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setTickets(d.tickets || []);
    }
    setLoading(false);
  }, [statusFilter, priorityFilter]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then((d) => setAssets(d.assets || []));
  }, []);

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
      setShowCreate(false);
      setReporterName("");
      setDepartmentName("");
      setAssetId("");
      setTitle("");
      setDescription("");
      loadTickets();
    } else {
      const d = await res.json();
      alert(d.error || "Error al crear ticket");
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
      setResolvingTicket(null);
      setResolutionText("");
      setConvertToMaint(false);
      loadTickets();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tickets y Registro de Fallas</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Registra incidencias reportadas por usuarios y haz seguimiento hasta su solución.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nuevo Ticket
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">Todos los estados</option>
          {TICKET_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">Todas las prioridades</option>
          {TICKET_PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              Prioridad: {p.label}
            </option>
          ))}
        </select>
      </div>

      {/* Tickets List */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-8 text-center text-slate-400">Cargando tickets...</div>
        ) : tickets.length === 0 ? (
          <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-400">
            No hay tickets registrados.
          </div>
        ) : (
          tickets.map((t) => {
            const prMeta = TICKET_PRIORITIES.find((p) => p.value === t.priority);
            const stMeta = TICKET_STATUSES.find((s) => s.value === t.status);
            return (
              <div
                key={t.id}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <LifeBuoy className="w-4 h-4 text-rose-600" />
                    <span className="font-mono text-xs font-bold text-slate-600">
                      {t.ticketCode}
                    </span>
                    <span className="font-semibold text-slate-900">{t.title}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${prMeta?.color}`}>
                      {prMeta?.label}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${stMeta?.color}`}>
                      {stMeta?.label}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">{t.description}</p>
                  <div className="flex flex-wrap gap-x-4 text-xs text-slate-500">
                    <span>Reporta: {t.reporterName}</span>
                    {t.departmentName && <span>Área: {t.departmentName}</span>}
                    {t.asset && (
                      <Link
                        href={`/equipos/${t.asset.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        Equipo: {t.asset.assetCode} ({t.asset.name})
                      </Link>
                    )}
                    <span>Fecha: {formatDateES(t.createdAt)}</span>
                  </div>
                  {t.resolution && (
                    <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                      <strong>Solución:</strong> {t.resolution}
                    </div>
                  )}
                </div>

                {t.status !== "RESUELTO" && t.status !== "CERRADO" && (
                  <button
                    onClick={() => {
                      setResolvingTicket(t);
                      setResolutionText("");
                      setConvertToMaint(Boolean(t.asset));
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Resolver Ticket
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Reportar Nueva Falla / Ticket</h2>
              <button
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quien reporta *
                  </label>
                  <input
                    type="text"
                    required
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    placeholder="Nombre del empleado"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Departamento / Área
                  </label>
                  <input
                    type="text"
                    value={departmentName}
                    onChange={(e) => setDepartmentName(e.target.value)}
                    placeholder="Ej: Contabilidad"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Equipo afectado (Opcional)
                  </label>
                  <select
                    value={assetId}
                    onChange={(e) => setAssetId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">General / Sin equipo</option>
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.assetCode} - {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Prioridad</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {TICKET_PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Título breve de la falla *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Sin acceso a internet / Impresora atascada"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Descripción detallada *
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explica qué sucede, mensajes de error, desde cuándo ocurre..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Crear Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Modal */}
      {resolvingTicket && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Resolver {resolvingTicket.ticketCode}
              </h2>
              <button
                onClick={() => setResolvingTicket(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResolve} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Diagnóstico y Solución aplicada *
                </label>
                <textarea
                  rows={3}
                  required
                  value={resolutionText}
                  onChange={(e) => setResolutionText(e.target.value)}
                  placeholder="Describe cómo se solucionó la falla..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              {resolvingTicket.asset && (
                <label className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={convertToMaint}
                    onChange={(e) => setConvertToMaint(e.target.checked)}
                  />
                  <Wrench className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    Registrar automáticamente como mantenimiento correctivo en{" "}
                    <strong>{resolvingTicket.asset.assetCode}</strong>
                  </span>
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolvingTicket(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Marcar Resuelto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
