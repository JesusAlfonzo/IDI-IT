"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
import { Plus, Download, CheckCircle2, Wrench, X } from "lucide-react";
import {
  MAINTENANCE_TYPES,
  MAINTENANCE_STATUSES,
  formatDateES,
} from "@/lib/constants";

interface MaintenanceRow {
  id: number;
  type: string;
  status: string;
  scheduledDate: string;
  completedDate: string | null;
  nextDueDate: string | null;
  description: string;
  partsReplaced: string | null;
  cost: string | null;
  asset: { id: number; assetCode: string; name: string; serialNumber: string | null };
  technician: { id: number; name: string } | null;
}

interface AssetOption {
  id: number;
  assetCode: string;
  name: string;
}

function MantenimientosContent() {
  const searchParams = useSearchParams();
  const [items, setItems] = useState<MaintenanceRow[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(Boolean(searchParams.get("assetId")));
  const [saving, setSaving] = useState(false);

  // Form
  const [assetId, setAssetId] = useState(searchParams.get("assetId") || "");
  const [type, setType] = useState("PREVENTIVO");
  const [status, setStatus] = useState("PROGRAMADO");
  const [scheduledDate, setScheduledDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [nextDueDate, setNextDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [partsReplaced, setPartsReplaced] = useState("");
  const [cost, setCost] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (typeFilter !== "ALL") params.set("type", typeFilter);
    const res = await fetch(`/api/maintenances?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setItems(d.maintenances || []);
    }
    setLoading(false);
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then((d) => setAssets(d.assets || []));
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/maintenances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assetId: Number(assetId),
        type,
        status,
        scheduledDate,
        nextDueDate: nextDueDate || null,
        description,
        partsReplaced,
        cost: cost ? Number(cost) : null,
      }),
    });
    setSaving(false);
    if (res.ok) {
      setShowModal(false);
      setDescription("");
      setPartsReplaced("");
      setCost("");
      setNextDueDate("");
      loadData();
    } else {
      const d = await res.json();
      alert(d.error || "Error al guardar mantenimiento");
    }
  }

  async function markStatus(id: number, newStatus: string) {
    await fetch(`/api/maintenances/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    loadData();
  }

  function exportExcel() {
    const rows = items.map((m) => ({
      Equipo: `${m.asset.assetCode} - ${m.asset.name}`,
      Serial: m.asset.serialNumber || "",
      Tipo: m.type,
      Estado: m.status,
      "Fecha Programada": formatDateES(m.scheduledDate),
      "Fecha Completada": formatDateES(m.completedDate),
      "Próximo Mantenimiento": formatDateES(m.nextDueDate),
      Técnico: m.technician?.name || "",
      Descripción: m.description,
      Repuestos: m.partsReplaced || "",
      Costo: m.cost ? Number(m.cost) : 0,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Mantenimientos");
    XLSX.writeFile(wb, `Mantenimientos_TI_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Control de Mantenimientos</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Programa mantenimientos preventivos, registra reparaciones y controla repuestos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar Excel
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Registrar Mantenimiento
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">Todos los estados</option>
          {MAINTENANCE_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">Todos los tipos</option>
          {MAINTENANCE_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {/* List */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-8 text-center text-slate-400">Cargando mantenimientos...</div>
        ) : items.length === 0 ? (
          <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-400">
            No hay mantenimientos registrados con estos filtros.
          </div>
        ) : (
          items.map((m) => {
            const stMeta = MAINTENANCE_STATUSES.find((s) => s.value === m.status);
            return (
              <div
                key={m.id}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Wrench className="w-4 h-4 text-blue-600" />
                    <Link
                      href={`/equipos/${m.asset.id}`}
                      className="font-semibold text-slate-900 hover:text-blue-600"
                    >
                      {m.asset.assetCode} · {m.asset.name}
                    </Link>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                      {m.type}
                    </span>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                        stMeta?.color || "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {stMeta?.label || m.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">{m.description}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>Programado: {formatDateES(m.scheduledDate)}</span>
                    {m.completedDate && <span>Completado: {formatDateES(m.completedDate)}</span>}
                    {m.nextDueDate && <span>Próximo: {formatDateES(m.nextDueDate)}</span>}
                    {m.technician && <span>Técnico: {m.technician.name}</span>}
                    {m.partsReplaced && <span>Repuestos: {m.partsReplaced}</span>}
                    {m.cost && <span>Costo: ${Number(m.cost).toFixed(2)}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {m.status === "PROGRAMADO" && (
                    <button
                      onClick={() => markStatus(m.id, "EN_PROCESO")}
                      className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
                    >
                      Iniciar
                    </button>
                  )}
                  {m.status !== "COMPLETADO" && (
                    <button
                      onClick={() => markStatus(m.id, "COMPLETADO")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Completar
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Registrar Mantenimiento</h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Equipo *</label>
                <select
                  required
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Selecciona un equipo...</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} - {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {MAINTENANCE_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {MAINTENANCE_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Fecha Programada / Realizada *
                  </label>
                  <input
                    type="date"
                    required
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Próximo Mantenimiento (alerta)
                  </label>
                  <input
                    type="date"
                    value={nextDueDate}
                    onChange={(e) => setNextDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Descripción del trabajo *
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ej: Limpieza interna, cambio de pasta térmica, actualización de Windows y antivirus..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Repuestos / Piezas (Opcional)
                  </label>
                  <input
                    type="text"
                    value={partsReplaced}
                    onChange={(e) => setPartsReplaced(e.target.value)}
                    placeholder="Ej: SSD 512GB, Ventilador"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Costo (Opcional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MantenimientosPage() {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Cargando mantenimientos...</div>}>
      <MantenimientosContent />
    </Suspense>
  );
}
