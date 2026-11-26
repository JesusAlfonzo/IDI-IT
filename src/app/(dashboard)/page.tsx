"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Monitor,
  CheckCircle2,
  Wrench,
  AlertTriangle,
  LifeBuoy,
  FileText,
  Plus,
  Database,
  Zap,
  CalendarClock,
  ShieldAlert,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { getCategoryLabel, getStatusMeta, formatDateES } from "@/lib/constants";

interface DashboardData {
  kpis: {
    totalAssets: number;
    operationalAssets: number;
    maintenanceAssets: number;
    damagedAssets: number;
    storageAssets: number;
    openTickets: number;
    upcomingMaintenances: number;
    expiringWarranties: number;
    totalReports: number;
  };
  byCategory: { category: string; count: number }[];
  byStatus: { status: string; count: number }[];
  alerts: {
    upcomingMaintenances: {
      id: number;
      type: string;
      scheduledDate: string;
      description: string;
      asset: { id: number; assetCode: string; name: string };
    }[];
    expiringWarranties: {
      id: number;
      assetCode: string;
      name: string;
      warrantyExpiry: string;
    }[];
    criticalTickets: {
      id: number;
      ticketCode: string;
      title: string;
      priority: string;
      reporterName: string;
    }[];
  };
  infrastructure: {
    postgres: string;
    redis: string;
  };
  cached?: boolean;
}

const PIE_COLORS = ["#10b981", "#f59e0b", "#0ea5e9", "#f43f5e", "#64748b"];

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-200 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700">
        No se pudo cargar el panel principal. Verifica la conexión con PostgreSQL.
      </div>
    );
  }

  const categoryChartData = data.byCategory.map((c) => ({
    name: getCategoryLabel(c.category),
    cantidad: c.count,
  }));

  const statusChartData = data.byStatus.map((s) => ({
    name: getStatusMeta(s.status).label,
    value: s.count,
  }));

  const totalAlerts =
    data.alerts.upcomingMaintenances.length +
    data.alerts.expiringWarranties.length +
    data.alerts.criticalTickets.length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Panel Principal TI</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Resumen en tiempo real del inventario, mantenimientos y alertas activas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Database className="w-3.5 h-3.5" />
            PostgreSQL: {data.infrastructure.postgres}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
              data.infrastructure.redis === "online"
                ? "bg-amber-50 text-amber-800 border-amber-200"
                : "bg-slate-100 text-slate-600 border-slate-200"
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            Redis: {data.infrastructure.redis}
            {data.cached ? " (caché)" : ""}
          </span>
          <Link
            href="/equipos?nuevo=1"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Nuevo Equipo
          </Link>
          <Link
            href="/reportes?nuevo=1"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium shadow-sm"
          >
            <FileText className="w-4 h-4" />
            Escribir Reporte
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Total Equipos</span>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <Monitor className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-2">{data.kpis.totalAssets}</p>
          <p className="text-xs text-slate-500 mt-1">
            {data.kpis.storageAssets} en almacén disponibles
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Operativos</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-emerald-700 mt-2">
            {data.kpis.operationalAssets}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {data.kpis.maintenanceAssets} en mantenimiento · {data.kpis.damagedAssets} dañados
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Tickets Abiertos</span>
            <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
              <LifeBuoy className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-2">{data.kpis.openTickets}</p>
          <Link href="/tickets" className="text-xs text-blue-600 hover:underline mt-1 inline-block">
            Ver mesa de fallas →
          </Link>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Alertas Activas</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-amber-700 mt-2">{totalAlerts}</p>
          <p className="text-xs text-slate-500 mt-1">
            Mantenimientos próximos y garantías
          </p>
        </div>
      </div>

      {/* Alerts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Wrench className="w-4 h-4 text-amber-600" />
            <h2 className="font-semibold text-slate-900 text-sm">
              Mantenimientos Próximos (15 días)
            </h2>
          </div>
          {data.alerts.upcomingMaintenances.length === 0 ? (
            <p className="text-sm text-slate-400">Sin mantenimientos pendientes próximos.</p>
          ) : (
            <ul className="space-y-2.5">
              {data.alerts.upcomingMaintenances.map((m) => (
                <li
                  key={m.id}
                  className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/equipos/${m.asset.id}`}
                      className="font-semibold text-slate-900 hover:text-blue-600 truncate"
                    >
                      {m.asset.assetCode} · {m.asset.name}
                    </Link>
                    <span className="text-xs font-medium text-amber-800 shrink-0">
                      {formatDateES(m.scheduledDate)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{m.description}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <CalendarClock className="w-4 h-4 text-sky-600" />
            <h2 className="font-semibold text-slate-900 text-sm">
              Garantías por Vencer (30 días)
            </h2>
          </div>
          {data.alerts.expiringWarranties.length === 0 ? (
            <p className="text-sm text-slate-400">Ninguna garantía vence en los próximos 30 días.</p>
          ) : (
            <ul className="space-y-2.5">
              {data.alerts.expiringWarranties.map((a) => (
                <li
                  key={a.id}
                  className="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80 text-sm flex items-center justify-between gap-2"
                >
                  <Link
                    href={`/equipos/${a.id}`}
                    className="font-semibold text-slate-900 hover:text-blue-600 truncate"
                  >
                    {a.assetCode} · {a.name}
                  </Link>
                  <span className="text-xs font-medium text-sky-800 shrink-0">
                    {formatDateES(a.warrantyExpiry)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            <h2 className="font-semibold text-slate-900 text-sm">
              Tickets de Prioridad Alta / Crítica
            </h2>
          </div>
          {data.alerts.criticalTickets.length === 0 ? (
            <p className="text-sm text-slate-400">No hay incidencias críticas abiertas.</p>
          ) : (
            <ul className="space-y-2.5">
              {data.alerts.criticalTickets.map((t) => (
                <li
                  key={t.id}
                  className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 truncate">
                      {t.ticketCode} · {t.title}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-200 text-rose-900 font-semibold">
                      {t.priority}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">Reportado por: {t.reporterName}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <h2 className="font-semibold text-slate-900 mb-4">Equipos por Categoría</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData}>
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="cantidad" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <h2 className="font-semibold text-slate-900 mb-4">Estado del Inventario</h2>
          <div className="h-64 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusChartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label
                >
                  {statusChartData.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
