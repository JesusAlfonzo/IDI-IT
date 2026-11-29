"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  BarChart3,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Download,
  Server,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { getCategoryLabel } from "@shared/constants";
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
import { NativeSelect } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface MetricsData {
  days: number;
  summary: {
    totalTickets: number;
    closedTickets: number;
    openOverdue: number;
    openAtRisk: number;
    slaCompliancePct: number;
    prevSlaCompliancePct: number | null;
    overallAvgResponseMin: number;
    overallAvgResolutionMin: number;
  };
  byPriority: {
    priority: string;
    total: number;
    avgResponseMin: number;
    avgResolutionMin: number;
  }[];
  byDepartment: { name: string; count: number }[];
  byCategory: { category: string; count: number }[];
  topFailingAssets: {
    id: number;
    assetCode: string;
    name: string;
    count: number;
  }[];
  criticalUptime: {
    id: number;
    assetCode: string;
    name: string;
    hostState: string;
    uptimePct: number | null;
    checks: number;
  }[];
}

const CHART_COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
];

function fmtMin(m: number): string {
  if (!m) return "—";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h} h ${rm} m` : `${h} h`;
}

export default function MetricasPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<MetricsData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/metrics?days=${days}`);
    if (res.ok) {
      setData(await res.json());
    }
    setLoading(false);
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  async function exportExcel() {
    if (!data) return;
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    const resumen = [
      { Indicador: "Período (días)", Valor: data.days },
      { Indicador: "Total de Tickets", Valor: data.summary.totalTickets },
      {
        Indicador: "Tickets Resueltos/Cerrados",
        Valor: data.summary.closedTickets,
      },
      {
        Indicador: "% Cumplimiento SLA",
        Valor: `${data.summary.slaCompliancePct}%`,
      },
      {
        Indicador: "Tiempo promedio 1ra respuesta",
        Valor: fmtMin(data.summary.overallAvgResponseMin),
      },
      {
        Indicador: "Tiempo promedio resolución",
        Valor: fmtMin(data.summary.overallAvgResolutionMin),
      },
    ];
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(resumen),
      "Resumen SLA"
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.byPriority.map((p) => ({
          Prioridad: p.priority,
          Total: p.total,
          "Promedio 1ra Respuesta (min)": p.avgResponseMin,
          "Promedio Resolución (min)": p.avgResolutionMin,
        }))
      ),
      "Por Prioridad"
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.topFailingAssets.map((a) => ({
          Código: a.assetCode,
          Equipo: a.name,
          "Tickets en el período": a.count,
        }))
      ),
      "Equipos con más fallas"
    );
    XLSX.writeFile(wb, `metricas_sla_idi_it_${days}d.xlsx`);
    toast.success("Métricas exportadas a Excel");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={BarChart3}
        title="Métricas y Cumplimiento SLA"
        description="Tiempos promedio de respuesta y resolución, equipos con mayor incidencia y disponibilidad crítica."
        actions={
          <>
            <div className="w-44">
              <NativeSelect
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
              >
                <option value={7}>Últimos 7 días</option>
                <option value={30}>Últimos 30 días</option>
                <option value={90}>Últimos 90 días</option>
              </NativeSelect>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={!data}
              onClick={exportExcel}
            >
              <Download className="size-3.5" />
              Exportar Excel
            </Button>
          </>
        }
      />

      {loading || !data ? (
        <PageLoadingSkeleton cards={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Cumplimiento SLA"
              value={`${data.summary.slaCompliancePct}%`}
              subtext={
                data.summary.prevSlaCompliancePct != null
                  ? `Período anterior: ${data.summary.prevSlaCompliancePct}%`
                  : `${data.summary.closedTickets} tickets resueltos`
              }
              icon={CheckCircle2}
              tone="success"
            />
            <StatCard
              label="1ra respuesta promedio"
              value={fmtMin(data.summary.overallAvgResponseMin)}
              subtext="Desde apertura hasta primera acción"
              icon={Clock}
              tone="info"
            />
            <StatCard
              label="Resolución promedio"
              value={fmtMin(data.summary.overallAvgResolutionMin)}
              subtext={`De ${data.summary.totalTickets} tickets en el período`}
              icon={Clock}
            />
            <StatCard
              label="Tickets en alerta"
              value={data.summary.openOverdue}
              subtext={`+ ${data.summary.openAtRisk} por vencer`}
              icon={AlertTriangle}
              tone={data.summary.openOverdue > 0 ? "danger" : "default"}
              href="/tickets"
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Card className="xl:col-span-6">
              <CardHeader>
                <CardTitle>Tickets por departamento</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  {data.byDepartment.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                      Sin tickets en este período
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.byDepartment}
                        layout="vertical"
                        margin={{ left: 10, right: 12 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="var(--border)"
                          horizontal={false}
                        />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                          axisLine={{ stroke: "var(--border)" }}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={130}
                          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "var(--muted)", opacity: 0.35 }}
                          contentStyle={{
                            borderRadius: "8px",
                            border: "1px solid var(--border)",
                            backgroundColor: "var(--popover)",
                            color: "var(--popover-foreground)",
                            fontSize: "12px",
                          }}
                        />
                        <Bar
                          dataKey="count"
                          fill="var(--color-chart-1)"
                          radius={[0, 4, 4, 0]}
                          name="Tickets"
                        >
                          {data.byDepartment.map((_, idx) => (
                            <Cell
                              key={`dept-${idx}`}
                              fill={CHART_COLORS[idx % CHART_COLORS.length]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-6">
              <CardHeader>
                <CardTitle>Tickets por categoría de equipo</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  {data.byCategory.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                      Sin datos en este período
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.byCategory.map((c) => ({
                          name:
                            c.category === "SIN_EQUIPO"
                              ? "Sin equipo"
                              : getCategoryLabel(c.category),
                          count: c.count,
                        }))}
                        margin={{ right: 12 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="var(--border)"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                          axisLine={{ stroke: "var(--border)" }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "var(--muted)", opacity: 0.35 }}
                          contentStyle={{
                            borderRadius: "8px",
                            border: "1px solid var(--border)",
                            backgroundColor: "var(--popover)",
                            color: "var(--popover-foreground)",
                            fontSize: "12px",
                          }}
                        />
                        <Bar
                          dataKey="count"
                          fill="var(--color-chart-2)"
                          radius={[4, 4, 0, 0]}
                          name="Tickets"
                        >
                          {data.byCategory.map((_, idx) => (
                            <Cell
                              key={`cat-${idx}`}
                              fill={CHART_COLORS[idx % CHART_COLORS.length]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Detailed Tables */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Card className="overflow-hidden xl:col-span-7">
              <CardHeader>
                <CardTitle>Tiempos promedio por prioridad</CardTitle>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Prioridad</TableHead>
                    <TableHead>Tickets</TableHead>
                    <TableHead>1ra respuesta</TableHead>
                    <TableHead>Resolución</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.byPriority.map((p) => (
                    <TableRow key={p.priority}>
                      <TableCell className="font-medium text-xs">
                        {p.priority}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {p.total}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {fmtMin(p.avgResponseMin)}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {fmtMin(p.avgResolutionMin)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>

            <Card className="xl:col-span-5">
              <CardHeader>
                <CardTitle>Top 5 equipos con más fallas</CardTitle>
                <CardDescription>
                  Respaldo objetivo para reemplazos o mantenimientos mayores
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.topFailingAssets.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    Ningún equipo registra fallas en este período.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.topFailingAssets.map((a) => (
                      <Link
                        key={a.id}
                        href={`/equipos/${a.id}`}
                        className="flex items-center justify-between rounded-lg border border-border p-2.5 hover:bg-accent/40 transition-colors text-xs"
                      >
                        <div>
                          <span className="font-mono text-muted-foreground mr-2">
                            {a.assetCode}
                          </span>
                          <span className="font-medium text-foreground">
                            {a.name}
                          </span>
                        </div>
                        <StatusBadge tone="danger" dot={false}>
                          {a.count} {a.count === 1 ? "falla" : "fallas"}
                        </StatusBadge>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Critical Uptime */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="size-4 text-muted-foreground" />
                Disponibilidad de equipos críticos ({days} días)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.criticalUptime.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No hay equipos marcados como críticos en el monitoreo.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
                  {data.criticalUptime.map((c) => (
                    <Link
                      key={c.id}
                      href={`/equipos/${c.id}`}
                      className="rounded-lg border border-border p-3 hover:bg-accent/40 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-xs text-foreground">
                          {c.assetCode}
                        </span>
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            c.uptimePct == null
                              ? "text-muted-foreground"
                              : c.uptimePct >= 99
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {c.uptimePct != null
                            ? `${c.uptimePct}%`
                            : "Sin chequeos"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {c.name}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
