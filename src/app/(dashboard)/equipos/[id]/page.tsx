"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  ArrowLeft,
  QrCode,
  Printer,
  Trash2,
  Plus,
  Cpu,
  Package,
  Wrench,
  FileCheck,
  LifeBuoy,
} from "lucide-react";
import {
  ASSET_STATUSES,
  CATEGORY_SPEC_FIELDS,
  getCategoryLabel,
  getStatusMeta,
  formatDateES,
} from "@/lib/constants";

interface AssetDetail {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  subcategory: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  status: string;
  location: string | null;
  specs: Record<string, string>;
  purchaseDate: string | null;
  warrantyExpiry: string | null;
  supplier: string | null;
  purchaseCost: string | null;
  notes: string | null;
  department: { id: number; name: string } | null;
  assignedEmployee: { id: number; fullName: string; position: string | null } | null;
  software: {
    id: number;
    name: string;
    version: string | null;
    licenseType: string | null;
    licenseKey: string | null;
    expiryDate: string | null;
  }[];
  maintenances: {
    id: number;
    type: string;
    status: string;
    scheduledDate: string;
    completedDate: string | null;
    description: string;
    technician: { name: string } | null;
  }[];
  tickets: {
    id: number;
    ticketCode: string;
    title: string;
    priority: string;
    status: string;
    createdAt: string;
  }[];
  assignments: {
    id: number;
    actaNumber: string;
    assignedDate: string;
    returnedDate: string | null;
    conditionNotes: string | null;
    employee: { fullName: string; department: { name: string } | null };
  }[];
}

export default function AssetDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [asset, setAsset] = useState<AssetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"specs" | "software" | "maint" | "assign" | "qr">("specs");
  const [qrDataUrl, setQrDataUrl] = useState("");

  // Add software form
  const [swName, setSwName] = useState("");
  const [swVersion, setSwVersion] = useState("");
  const [swLicenseType, setSwLicenseType] = useState("Suscripción");
  const [swLicenseKey, setSwLicenseKey] = useState("");
  const [swExpiry, setSwExpiry] = useState("");

  const loadAsset = useCallback(async () => {
    const res = await fetch(`/api/assets/${params.id}`);
    if (res.ok) {
      const data = await res.json();
      setAsset(data.asset);
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    loadAsset();
  }, [loadAsset]);

  useEffect(() => {
    if (!asset) return;
    const url = `${window.location.origin}/equipos/${asset.id}`;
    QRCode.toDataURL(url, { width: 240, margin: 2 }).then(setQrDataUrl);
  }, [asset]);

  async function handleStatusChange(newStatus: string) {
    if (!asset) return;
    await fetch(`/api/assets/${asset.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    loadAsset();
  }

  async function handleAddSoftware(e: React.FormEvent) {
    e.preventDefault();
    if (!asset || !swName.trim()) return;
    const res = await fetch(`/api/assets/${asset.id}/software`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: swName,
        version: swVersion,
        licenseType: swLicenseType,
        licenseKey: swLicenseKey,
        expiryDate: swExpiry || null,
      }),
    });
    if (res.ok) {
      setSwName("");
      setSwVersion("");
      setSwLicenseKey("");
      setSwExpiry("");
      loadAsset();
    }
  }

  async function handleDeleteSoftware(softwareId: number) {
    if (!asset) return;
    await fetch(`/api/assets/${asset.id}/software?softwareId=${softwareId}`, {
      method: "DELETE",
    });
    loadAsset();
  }

  async function handleDeleteAsset() {
    if (!asset) return;
    if (!confirm(`¿Seguro que deseas eliminar ${asset.assetCode} (${asset.name})?`)) return;
    const res = await fetch(`/api/assets/${asset.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/equipos");
    } else {
      const d = await res.json();
      alert(d.error || "No se pudo eliminar.");
    }
  }

  if (loading) return <div className="p-6 text-slate-500">Cargando ficha del equipo...</div>;
  if (!asset) return <div className="p-6 text-rose-600">Equipo no encontrado.</div>;

  const st = getStatusMeta(asset.status);
  const specDefs = CATEGORY_SPEC_FIELDS[asset.category] || [];

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/equipos"
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-semibold">
                {asset.assetCode}
              </span>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium border ${st.color}`}>
                {st.label}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">{asset.name}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={asset.status}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          >
            {ASSET_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                Estado: {s.label}
              </option>
            ))}
          </select>
          <button
            onClick={() => setTab("qr")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            Etiqueta QR
          </button>
          <button
            onClick={handleDeleteAsset}
            className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
            title="Eliminar equipo (solo Admin)"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="no-print flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: "specs", label: "Hardware y Ficha", icon: Cpu },
          { id: "software", label: `Software (${asset.software.length})`, icon: Package },
          { id: "maint", label: `Mantenimientos (${asset.maintenances.length})`, icon: Wrench },
          { id: "assign", label: `Actas / Tickets (${asset.assignments.length + asset.tickets.length})`, icon: FileCheck },
          { id: "qr", label: "Etiqueta QR", icon: QrCode },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium cursor-pointer ${
                tab === t.id
                  ? "bg-blue-600 text-white"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab: Specs */}
      {tab === "specs" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h2 className="font-semibold text-slate-900">Información General</h2>
            <dl className="grid grid-cols-2 gap-y-3 text-sm">
              <dt className="text-slate-500">Categoría</dt>
              <dd className="font-medium text-slate-900">
                {getCategoryLabel(asset.category)} ({asset.subcategory})
              </dd>
              <dt className="text-slate-500">Marca / Modelo</dt>
              <dd className="font-medium text-slate-900">
                {[asset.brand, asset.model].filter(Boolean).join(" ") || "—"}
              </dd>
              <dt className="text-slate-500">Número de Serial</dt>
              <dd className="font-mono font-medium text-slate-900">
                {asset.serialNumber || "—"}
              </dd>
              <dt className="text-slate-500">Departamento</dt>
              <dd className="font-medium text-slate-900">{asset.department?.name || "—"}</dd>
              <dt className="text-slate-500">Responsable</dt>
              <dd className="font-medium text-slate-900">
                {asset.assignedEmployee?.fullName || "Sin asignar"}
              </dd>
              <dt className="text-slate-500">Ubicación física</dt>
              <dd className="font-medium text-slate-900">{asset.location || "—"}</dd>
              <dt className="text-slate-500">Fecha de Compra</dt>
              <dd className="text-slate-800">{formatDateES(asset.purchaseDate)}</dd>
              <dt className="text-slate-500">Vence Garantía</dt>
              <dd className="font-medium text-slate-900">
                {formatDateES(asset.warrantyExpiry)}
              </dd>
              <dt className="text-slate-500">Proveedor</dt>
              <dd className="text-slate-800">{asset.supplier || "—"}</dd>
              <dt className="text-slate-500">Costo</dt>
              <dd className="text-slate-800">
                {asset.purchaseCost ? `$${Number(asset.purchaseCost).toFixed(2)}` : "—"}
              </dd>
            </dl>
            {asset.notes && (
              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500 uppercase">Notas</p>
                <p className="text-sm text-slate-700 mt-1 whitespace-pre-line">{asset.notes}</p>
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h2 className="font-semibold text-slate-900">
              Hardware, Red y Sistema Operativo
            </h2>
            <dl className="space-y-3 text-sm">
              {specDefs.map((f) => (
                <div
                  key={f.key}
                  className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2"
                >
                  <dt className="text-slate-500">{f.label}</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {asset.specs?.[f.key] || "—"}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {/* Tab: Software */}
      {tab === "software" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddSoftware}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Software / Programa *
              </label>
              <input
                type="text"
                required
                value={swName}
                onChange={(e) => setSwName(e.target.value)}
                placeholder="Ej: Microsoft Office 365, Antivirus, AutoCAD"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Versión</label>
              <input
                type="text"
                value={swVersion}
                onChange={(e) => setSwVersion(e.target.value)}
                placeholder="Ej: 2024"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Licencia</label>
              <select
                value={swLicenseType}
                onChange={(e) => setSwLicenseType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Suscripción">Suscripción</option>
                <option value="Perpetua">Perpetua</option>
                <option value="OEM">OEM</option>
                <option value="Gratuita / Open Source">Gratuita</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Vence</label>
              <input
                type="date"
                value={swExpiry}
                onChange={(e) => setSwExpiry(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Agregar
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Software</th>
                  <th className="px-4 py-3">Versión</th>
                  <th className="px-4 py-3">Tipo de Licencia</th>
                  <th className="px-4 py-3">Vencimiento</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {asset.software.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No hay software registrado para este equipo.
                    </td>
                  </tr>
                ) : (
                  asset.software.map((sw) => (
                    <tr key={sw.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{sw.name}</td>
                      <td className="px-4 py-3 text-slate-600">{sw.version || "—"}</td>
                      <td className="px-4 py-3 text-slate-600">{sw.licenseType || "—"}</td>
                      <td className="px-4 py-3 text-slate-600">{formatDateES(sw.expiryDate)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleDeleteSoftware(sw.id)}
                          className="text-rose-600 hover:underline text-xs cursor-pointer"
                        >
                          Quitar
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Maintenances */}
      {tab === "maint" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Historial de Mantenimientos</h2>
            <Link
              href={`/mantenimientos?assetId=${asset.id}`}
              className="text-sm text-blue-600 font-medium hover:underline"
            >
              + Registrar Mantenimiento
            </Link>
          </div>
          {asset.maintenances.length === 0 ? (
            <p className="text-sm text-slate-400">Sin mantenimientos registrados aún.</p>
          ) : (
            <div className="space-y-3">
              {asset.maintenances.map((m) => (
                <div key={m.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 text-sm">
                      {m.type} · {m.status}
                    </span>
                    <span className="text-xs text-slate-500">
                      Programado: {formatDateES(m.scheduledDate)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 mt-1">{m.description}</p>
                  {m.technician && (
                    <p className="text-xs text-slate-500 mt-1">Técnico: {m.technician.name}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Assignments & Tickets */}
      {tab === "assign" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Actas de Entrega</h2>
              <Link href="/personal" className="text-xs text-blue-600 hover:underline">
                Nueva asignación →
              </Link>
            </div>
            {asset.assignments.length === 0 ? (
              <p className="text-sm text-slate-400">Sin actas registradas.</p>
            ) : (
              asset.assignments.map((asg) => (
                <div
                  key={asg.id}
                  className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm text-slate-900">
                      {asg.actaNumber} · {asg.employee.fullName}
                    </p>
                    <p className="text-xs text-slate-500">
                      Entregado: {formatDateES(asg.assignedDate)}
                      {asg.returnedDate ? ` · Devuelto: ${formatDateES(asg.returnedDate)}` : " · Activo"}
                    </p>
                  </div>
                  <Link
                    href={`/actas/${asg.id}`}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
                  >
                    Ver Acta
                  </Link>
                </div>
              ))
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900 flex items-center gap-2">
                <LifeBuoy className="w-4 h-4 text-rose-600" />
                Tickets / Fallas Reportadas
              </h2>
              <Link href="/tickets" className="text-xs text-blue-600 hover:underline">
                Ver todos →
              </Link>
            </div>
            {asset.tickets.length === 0 ? (
              <p className="text-sm text-slate-400">Este equipo no tiene fallas reportadas.</p>
            ) : (
              asset.tickets.map((t) => (
                <div key={t.id} className="p-3.5 rounded-xl border border-slate-200">
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold text-slate-900">
                      {t.ticketCode} · {t.title}
                    </span>
                    <span className="text-xs font-medium text-slate-600">{t.status}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Prioridad: {t.priority} · {formatDateES(t.createdAt)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab: QR Label */}
      {tab === "qr" && (
        <div className="flex flex-col items-center gap-4">
          <div className="print-card bg-white p-6 rounded-2xl border-2 border-dashed border-slate-300 w-full max-w-sm text-center space-y-3">
            <p className="text-xs font-bold tracking-wider uppercase text-blue-700">
              ETIQUETA DE ACTIVO TI · IDI-IT
            </p>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR ${asset.assetCode}`}
                className="w-48 h-48 mx-auto border border-slate-200 rounded-xl p-1"
              />
            )}
            <div>
              <p className="font-mono text-xl font-extrabold text-slate-900">
                {asset.assetCode}
              </p>
              <p className="text-sm font-semibold text-slate-800">{asset.name}</p>
              <p className="text-xs text-slate-500 font-mono mt-1">
                S/N: {asset.serialNumber || "N/A"}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Escanea con el celular conectado a la red de la oficina
              </p>
            </div>
          </div>

          <button
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Imprimir Etiqueta QR
          </button>
        </div>
      )}
    </div>
  );
}
