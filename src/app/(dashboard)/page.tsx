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
  Activity,
  DollarSign,
  ArrowUpRight,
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
import { getCategoryLabel, getStatusMeta, formatDateES } from "@shared/constants";
import { apiFetch, getErrorMessage } from "@/lib/api-client";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface DashboardData {
  kpis: {
    totalAssets: number;
    operationalAssets: number;
    maintenanceAssets: number;
    damagedAssets: number;
    storageAssets: number;
    openTickets: number;
    upcomingMaintenances: number;
    todayMaintenances?: number;
    expiringWarranties: number;
    totalReports: number;
    downAssets?: number;
    monitoredAssets?: number;
    slaOverdue?: number;
    slaAtRisk?: number;
    slaComplianceMonth?: number;
    renewals30d?: number;
    lowStockCount?: number;
    annualCombinedUsd?: number;
    annualLocalBs?: number;
    localCurrency?: string;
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

const PIE_COLORS = ["#10b981", "#f59e0b", "#0ea5e9", "#f43f5e", "#71717a"];

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<DashboardData>("/api/dashboard")
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((err) => {
        setErrorMsg(
          getErrorMessage(
            err,
            "No se pudo cargar el panel principal. Verifica la conexión con PostgreSQL."
          )
        );
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <PageLoadingSkeleton cards={4} />;
  }

  if (!data || !Array.isArray(data.byCategory) || !Array.isArray(data.byStatus)) {
    return (
      <Card className="p-6 border-rose-500/30 bg-rose-500/5 text-rose-700 dark:text-rose-400 text-sm">
        {errorMsg ||
          "No se pudo cargar el panel principal. Verifica la conexión con PostgreSQL."}
      </Card>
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

  const downCount = data.kpis.downAssets || 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Panel General"
        description="Estado operativo en tiempo real de infraestructura, soporte, recursos y alertas TI."
        actions={
          <>
            <StatusBadge
              tone={data.infrastructure.postgres === "online" ? "success" : "danger"}
            >
              <Database className="size-3" />
              PG {data.infrastructure.postgres}
            </StatusBadge>
            <StatusBadge
              tone={data.infrastructure.redis === "online" ? "info" : "neutral"}
            >
              <Zap className="size-3" />
              Redis {data.infrastructure.redis}
              {data.cached ? " · caché" : ""}
            </StatusBadge>
            <Button variant="outline" size="sm" asChild>
              <Link href="/reportes?nuevo=1">
                <FileText className="size-3.5" />
                Informe
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/equipos?nuevo=1">
                <Plus className="size-3.5" />
                Nuevo equipo
              </Link>
            </Button>
          </>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total de Equipos"
          value={data.kpis.totalAssets}
          subtext={`${data.kpis.storageAssets} disponibles en almacén`}
          icon={Monitor}
          href="/equipos"
        />
        <StatCard
          label="Equipos Operativos"
          value={data.kpis.operationalAssets}
          subtext={`${data.kpis.maintenanceAssets} en mant. · ${data.kpis.damagedAssets} dañados`}
          icon={CheckCircle2}
          tone="success"
          href="/equipos"
        />
        <StatCard
          label="Tickets Abiertos"
          value={data.kpis.openTickets}
          subtext={`${data.kpis.slaOverdue || 0} vencidos · ${data.kpis.slaAtRisk || 0} en riesgo`}
          icon={LifeBuoy}
          tone={(data.kpis.slaOverdue || 0) > 0 ? "danger" : "default"}
          href="/tickets"
        />
        <StatCard
          label="Red en Vivo"
          value={
            downCount > 0
              ? `${downCount} caído(s)`
              : `${data.kpis.monitoredAssets || 0} en línea`
          }
          subtext={`SLA mensual: ${data.kpis.slaComplianceMonth ?? 100}%`}
          icon={Activity}
          tone={downCount > 0 ? "danger" : "success"}
          href="/monitoreo"
        />
      </div>

      {/* Secondary Strip: Operations & Finance */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          href="/mantenimientos"
          className="group rounded-xl border border-border bg-card p-3.5 hover:bg-accent/40 transition-colors flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-muted-foreground">Mantenimientos hoy</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {data.kpis.todayMaintenances || 0}
            </p>
          </div>
          <Wrench className="size-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        </Link>

        <Link
          href="/renovaciones"
          className="group rounded-xl border border-border bg-card p-3.5 hover:bg-accent/40 transition-colors flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-muted-foreground">Renovaciones ≤ 30d</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {data.kpis.renewals30d || 0}
            </p>
          </div>
          <CalendarClock className="size-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        </Link>

        <Link
          href="/stock"
          className="group rounded-xl border border-border bg-card p-3.5 hover:bg-accent/40 transition-colors flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-muted-foreground">Stock bajo mínimo</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {data.kpis.lowStockCount || 0}
            </p>
          </div>
          <AlertTriangle
            className={
              (data.kpis.lowStockCount || 0) > 0
                ? "size-4 text-amber-500"
                : "size-4 text-muted-foreground"
            }
          />
        </Link>

        <Link
          href="/costos"
          className="group rounded-xl border border-border bg-card p-3.5 hover:bg-accent/40 transition-colors flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-muted-foreground">Presupuesto TI anual</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              ${(data.kpis.annualCombinedUsd ?? 0).toLocaleString("es-ES")}
            </p>
          </div>
          <DollarSign className="size-4 text-emerald-500" />
        </Link>
      </div>

      {/* Actionable Alerts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-2">
              <Wrench className="size-4 text-amber-500" />
              <CardTitle>Mantenimientos (15d)</CardTitle>
            </div>
            <Badge variant="outline" className="tabular-nums">
              {data.alerts.upcomingMaintenances.length}
            </Badge>
          </CardHeader>
          <CardContent>
            {data.alerts.upcomingMaintenances.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Sin mantenimientos próximos pendientes.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.alerts.upcomingMaintenances.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/equipos/${m.asset.id}`}
                        className="font-medium text-foreground hover:underline truncate"
                      >
                        <span className="font-mono text-muted-foreground mr-1.5">
                          {m.asset.assetCode}
                        </span>
                        {m.asset.name}
                      </Link>
                      <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 shrink-0">
                        {formatDateES(m.scheduledDate)}
                      </span>
                    </div>
                    <p className="text-muted-foreground mt-1 line-clamp-1">
                      {m.description}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-2">
              <CalendarClock className="size-4 text-sky-500" />
              <CardTitle>Garantías por Vencer</CardTitle>
            </div>
            <Badge variant="outline" className="tabular-nums">
              {data.alerts.expiringWarranties.length}
            </Badge>
          </CardHeader>
          <CardContent>
            {data.alerts.expiringWarranties.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Ninguna garantía vence en los próximos 30 días.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.alerts.expiringWarranties.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs flex items-center justify-between gap-2"
                  >
                    <Link
                      href={`/equipos/${a.id}`}
                      className="font-medium text-foreground hover:underline truncate"
                    >
                      <span className="font-mono text-muted-foreground mr-1.5">
                        {a.assetCode}
                      </span>
                      {a.name}
                    </Link>
                    <span className="text-[11px] font-mono text-sky-600 dark:text-sky-400 shrink-0">
                      {formatDateES(a.warrantyExpiry)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-rose-500" />
              <CardTitle>Incidencias Críticas</CardTitle>
            </div>
            <Badge variant="outline" className="tabular-nums">
              {data.alerts.criticalTickets.length}
            </Badge>
          </CardHeader>
          <CardContent>
            {data.alerts.criticalTickets.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                {totalAlerts === 0
                  ? "Todo tranquilo: sin alertas críticas abiertas."
                  : "No hay incidencias críticas abiertas."}
              </p>
            ) : (
              <ul className="space-y-2">
                {data.alerts.criticalTickets.map((t) => (
                  <li
                    key={t.id}
                    className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/tickets/${t.id}`}
                        className="font-medium text-foreground hover:underline truncate flex items-center gap-1"
                      >
                        <span className="font-mono text-muted-foreground">
                          {t.ticketCode}
                        </span>
                        <span className="truncate">{t.title}</span>
                        <ArrowUpRight className="size-3 shrink-0" />
                      </Link>
                      <Badge variant="destructive" className="text-[10px]">
                        {t.priority}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mt-1">
                      Reporta: {t.reporterName}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Equipos por Categoría</CardTitle>
            <CardDescription>
              Distribución actual del parque tecnológico registrado
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData}>
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      backgroundColor: "var(--popover)",
                      color: "var(--popover-foreground)",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="cantidad"
                    fill="var(--color-chart-1)"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Estado del Inventario</CardTitle>
            <CardDescription>
              Proporción de equipos operativos, en almacén o mantenimiento
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {statusChartData.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={PIE_COLORS[idx % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      backgroundColor: "var(--popover)",
                      color: "var(--popover-foreground)",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
