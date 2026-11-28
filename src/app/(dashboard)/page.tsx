"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Bot,
  CalendarClock,
  CheckCircle2,
  Database,
  DollarSign,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  Monitor,
  Plus,
  ShieldAlert,
  Wrench,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  TICKET_PRIORITIES,
  formatDateES,
  getCategoryLabel,
  getStatusMeta,
} from "@shared/constants";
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
    agentActiveCount?: number;
    kbCount?: number;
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
    downAssets?: {
      id: number;
      assetCode: string;
      name: string;
      monitorHost: string | null;
      isCritical: boolean;
    }[];
  };
  recentTickets?: {
    id: number;
    ticketCode: string;
    title: string;
    priority: string;
    status: string;
    createdAt: string;
    asset: { id: number; assetCode: string; name: string } | null;
    sla?: {
      state: string;
      label: string;
    };
  }[];
  infrastructure: {
    postgres: string;
    redis: string;
  };
  cached?: boolean;
}

const PIE_COLORS = [
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-1)",
  "#f43f5e",
  "#71717a",
];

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
  const opRate =
    data.kpis.totalAssets > 0
      ? Math.round((data.kpis.operationalAssets / data.kpis.totalAssets) * 100)
      : 100;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={LayoutDashboard}
        title="Panel General"
        description="Estado operativo en tiempo real de infraestructura, mesa de ayuda, inventario y presupuesto TI."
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
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Parque Tecnológico"
          value={data.kpis.totalAssets}
          subtext={`${data.kpis.storageAssets} en almacén · ${data.kpis.agentActiveCount ?? 0} con agente`}
          icon={Monitor}
          href="/equipos"
        />
        <StatCard
          label="Disponibilidad Operativa"
          value={`${opRate}%`}
          subtext={`${data.kpis.operationalAssets} operativos · ${data.kpis.maintenanceAssets} mant. · ${data.kpis.damagedAssets} dañados`}
          icon={CheckCircle2}
          tone="success"
          href="/equipos"
        />
        <StatCard
          label="Tickets Abiertos"
          value={data.kpis.openTickets}
          subtext={`${data.kpis.slaOverdue || 0} vencidos · ${data.kpis.slaAtRisk || 0} en riesgo`}
          icon={LifeBuoy}
          tone={(data.kpis.slaOverdue || 0) > 0 ? "danger" : "info"}
          href="/tickets"
        />
        <StatCard
          label="Monitoreo en Vivo"
          value={
            downCount > 0
              ? `${downCount} caído(s)`
              : `${data.kpis.monitoredAssets || 0} en línea`
          }
          subtext={`Cumplimiento SLA mensual: ${data.kpis.slaComplianceMonth ?? 100}%`}
          icon={Activity}
          tone={downCount > 0 ? "danger" : "success"}
          href="/monitoreo"
        />
      </div>

      {/* Secondary Strip: Operations, Agents, KB & Finance (6 cols on widescreen) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <Link
          href="/mantenimientos"
          className="card-interactive group rounded-xl border border-border bg-card p-3.5 flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-muted-foreground">Mantenimientos hoy</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {data.kpis.todayMaintenances || 0}
            </p>
          </div>
          <Wrench className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
        </Link>

        <Link
          href="/renovaciones"
          className="card-interactive group rounded-xl border border-border bg-card p-3.5 flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-muted-foreground">Renovaciones ≤ 30d</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {data.kpis.renewals30d || 0}
            </p>
          </div>
          <CalendarClock className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
        </Link>

        <Link
          href="/stock"
          className="card-interactive group rounded-xl border border-border bg-card p-3.5 flex items-center justify-between"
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
                : "size-4 text-muted-foreground group-hover:text-primary transition-colors"
            }
          />
        </Link>

        <Link
          href="/agente"
          className="card-interactive group rounded-xl border border-border bg-card p-3.5 flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-muted-foreground">Agentes Windows</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {data.kpis.agentActiveCount ?? 0}
            </p>
          </div>
          <Bot className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
        </Link>

        <Link
          href="/conocimiento"
          className="card-interactive group rounded-xl border border-border bg-card p-3.5 flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-muted-foreground">Guías de Soporte</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {data.kpis.kbCount ?? 0}
            </p>
          </div>
          <BookOpen className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
        </Link>

        <Link
          href="/costos"
          className="card-interactive group rounded-xl border border-border bg-card p-3.5 flex items-center justify-between"
        >
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground truncate">Presupuesto anual</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5 truncate">
              ${(data.kpis.annualCombinedUsd ?? 0).toLocaleString("es-ES")}
            </p>
          </div>
          <DollarSign className="size-4 text-emerald-500 shrink-0" />
        </Link>
      </div>

      {/* Widescreen Analytics + Recent Activity Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle>Equipos por Categoría</CardTitle>
            <CardDescription>
              Distribución actual del parque tecnológico registrado
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--color-muted)", opacity: 0.45 }}
                    contentStyle={{
                      borderRadius: "10px",
                      border: "1px solid var(--border)",
                      backgroundColor: "var(--popover)",
                      color: "var(--popover-foreground)",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="cantidad"
                    fill="var(--color-chart-1)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle>Estado del Inventario</CardTitle>
            <CardDescription>
              Proporción operativa actual
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="h-52 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={3}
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
                      borderRadius: "10px",
                      border: "1px solid var(--border)",
                      backgroundColor: "var(--popover)",
                      color: "var(--popover-foreground)",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {statusChartData.map((s, idx) => (
                <div
                  key={s.name}
                  className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1"
                >
                  <span className="flex items-center gap-1.5 truncate text-muted-foreground">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                    />
                    <span className="truncate">{s.name}</span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {s.value}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-4 flex flex-col">
          <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Tickets Recientes</CardTitle>
              <CardDescription>Últimas solicitudes en mesa de ayuda</CardDescription>
            </div>
            <Button variant="ghost" size="xs" asChild>
              <Link href="/tickets">
                Ver todos
                <ArrowUpRight className="size-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="flex-1">
            {!data.recentTickets || data.recentTickets.length === 0 ? (
              <p className="text-xs text-muted-foreground py-8 text-center">
                No hay tickets registrados recientemente.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.recentTickets.map((t) => {
                  const prMeta = TICKET_PRIORITIES.find((p) => p.value === t.priority);
                  return (
                    <li key={t.id}>
                      <Link
                        href={`/tickets/${t.id}`}
                        className="group block rounded-xl border border-border/80 bg-muted/25 hover:bg-muted/60 hover:border-primary/25 p-2.5 text-xs transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-foreground group-hover:text-primary transition-colors truncate">
                            <span className="font-mono text-muted-foreground mr-1.5">
                              {t.ticketCode}
                            </span>
                            {t.title}
                          </span>
                          {prMeta && (
                            <span
                              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium shrink-0 ${prMeta.color}`}
                            >
                              {prMeta.label}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground mt-1">
                          <span className="truncate">
                            {t.asset
                              ? `${t.asset.assetCode} · ${t.asset.name}`
                              : "Incidencia general"}
                          </span>
                          <span className="shrink-0 font-mono">
                            {formatDateES(t.createdAt)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Actionable Alerts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-2">
              <div className="size-7 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
                <Wrench className="size-3.5" />
              </div>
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
                        className="font-medium text-foreground hover:text-primary transition-colors truncate"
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
              <div className="size-7 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-500">
                <CalendarClock className="size-3.5" />
              </div>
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
                      className="font-medium text-foreground hover:text-primary transition-colors truncate"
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
              <div className="size-7 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500">
                <ShieldAlert className="size-3.5" />
              </div>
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
                        className="font-medium text-foreground hover:text-primary transition-colors truncate flex items-center gap-1"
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
    </div>
  );
}
