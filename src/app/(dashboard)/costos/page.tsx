"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  DollarSign,
  Download,
  FileText,
  Sparkles,
  AlertTriangle,
  TrendingDown,
  ExternalLink,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";

interface Bucket {
  USD: number;
  local: number;
  combinedUsd: number | null;
}

interface LifecycleCandidate {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  status: string;
  purchaseDate: string | null;
  purchaseCostUsd: number;
  cumulativeRepairUsd: number;
  usefulLifeYears: number;
  ageYears: number | null;
  bookValueUsd: number;
  depreciationPct: number;
  spendRatioPct: number;
  eolReached: boolean;
  recommendation: "OK" | "OBSERVAR" | "REEMPLAZAR";
  reason: string;
}

interface FleetLifecycleData {
  totalPurchaseUsd: number;
  totalBookValueUsd: number;
  totalDepreciationUsd: number;
  eolCount: number;
  replaceCount: number;
  observeCount: number;
  candidates: LifecycleCandidate[];
}

interface CostData {
  year: number;
  finance: { localCurrency: string; exchangeRate: number };
  byType: {
    licenses: Bucket;
    contracts: Bucket;
    stock: Bucket;
    maintenances: Bucket;
    assets: Bucket;
    total: Bucket;
  };
  previousYearTotal: Bucket;
  monthly: { month: string; usd: number; local: number; combinedUsd: number }[];
  topSuppliers: {
    name: string;
    usd: number;
    local: number;
    combinedUsd: number;
  }[];
  lifecycle?: FleetLifecycleData;
}

export default function CostosPage() {
  const router = useRouter();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [data, setData] = useState<CostData | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [generatingDigest, setGeneratingDigest] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/costs?year=${year}`);
    if (res.status === 403) {
      setForbidden(true);
      return;
    }
    if (res.ok) setData(await res.json());
  }, [year]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleGenerateDigest() {
    setGeneratingDigest(true);
    try {
      const res = await fetch("/api/costs", { method: "POST" });
      if (res.status === 403) {
        toast.error("Solo un Administrador puede generar el Digest Ejecutivo.");
        return;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "No se pudo generar el Digest Ejecutivo.");
        return;
      }
      const d = await res.json();
      toast.success(`Digest Ejecutivo generado (${d.report.reportCode})`);
      router.push(`/reportes/${d.report.id}`);
    } catch {
      toast.error("Error de red al generar el Digest Ejecutivo.");
    } finally {
      setGeneratingDigest(false);
    }
  }

  async function exportExcel() {
    if (!data) return;
    const XLSX = await import("xlsx");
    const cur = data.finance.localCurrency;
    const rows = [
      {
        Rubro: "Licencias",
        USD: data.byType.licenses.USD,
        [cur]: data.byType.licenses.local,
      },
      {
        Rubro: "Contratos",
        USD: data.byType.contracts.USD,
        [cur]: data.byType.contracts.local,
      },
      {
        Rubro: "Stock y Repuestos",
        USD: data.byType.stock.USD,
        [cur]: data.byType.stock.local,
      },
      {
        Rubro: "Mantenimientos",
        USD: data.byType.maintenances.USD,
        [cur]: data.byType.maintenances.local,
      },
      {
        Rubro: "Compra de Equipos",
        USD: data.byType.assets.USD,
        [cur]: data.byType.assets.local,
      },
      {
        Rubro: "TOTAL ANUAL",
        USD: data.byType.total.USD,
        [cur]: data.byType.total.local,
        "Equivalente USD Combinado": data.byType.total.combinedUsd ?? "",
      },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(rows),
      `Costos_${year}`
    );
    XLSX.writeFile(wb, `Resumen_Costos_TI_${year}.xlsx`);
    toast.success("Resumen anual de costos exportado");
  }

  if (forbidden) {
    return (
      <Card className="p-6 border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm">
        El Resumen Financiero de TI está restringido a Administrador y Jefatura.
      </Card>
    );
  }

  if (!data) return <PageLoadingSkeleton cards={3} />;

  const cur = data.finance.localCurrency;
  const reportPrefill = encodeURIComponent(
    `Resumen Financiero TI (${data.year}): Total USD $${data.byType.total.USD} + ${data.byType.total.local} ${cur}` +
      (data.byType.total.combinedUsd != null
        ? ` (Equivalente combinado aprox: $${data.byType.total.combinedUsd} USD a tasa ${data.finance.exchangeRate} ${cur}/USD).`
        : ".")
  );

  const lifecycle = data.lifecycle;
  const flaggedCandidates = (lifecycle?.candidates ?? []).filter(
    (c) => c.recommendation === "REEMPLAZAR" || c.recommendation === "OBSERVAR"
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={DollarSign}
        title="Resumen Anual de Costos TI"
        description={`Presupuesto y ejecución en USD y ${cur} (licencias, contratos, repuestos, mantenimientos e inversión).`}
        actions={
          <>
            <div className="w-32">
              <NativeSelect
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              >
                {[currentYear + 1, currentYear, currentYear - 1].map((y) => (
                  <option key={y} value={y}>
                    Año {y}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <Button variant="outline" size="sm" onClick={exportExcel}>
              <Download className="size-3.5" />
              Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={generatingDigest}
              onClick={handleGenerateDigest}
            >
              <Sparkles className="size-3.5" />
              {generatingDigest ? "Generando..." : "Generar Digest Ejecutivo"}
            </Button>
            <Button size="sm" asChild>
              <Link href={`/reportes?nuevo=1&resumen=${reportPrefill}`}>
                <FileText className="size-3.5" />
                Usar en informe
              </Link>
            </Button>
          </>
        }
      />

      {/* Primary Totals */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label={`Total combinado estimado (${year})`}
          value={`$${(
            data.byType.total.combinedUsd ?? data.byType.total.USD
          ).toLocaleString("es-ES")} USD`}
          subtext={`Tasa: ${data.finance.exchangeRate} ${cur}/USD · Año ant.: $${(
            data.previousYearTotal.combinedUsd ?? data.previousYearTotal.USD
          ).toLocaleString("es-ES")}`}
          icon={DollarSign}
          tone="success"
        />
        <StatCard
          label="Subtotal en Dólares"
          value={`$${data.byType.total.USD.toLocaleString("es-ES")} USD`}
          tone="info"
        />
        <StatCard
          label={`Subtotal en Moneda Local (${cur})`}
          value={`${data.byType.total.local.toLocaleString("es-ES")} ${cur}`}
        />
      </div>

      {/* Category Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
        {[
          { label: "Licencias", b: data.byType.licenses, color: "var(--color-chart-1)" },
          { label: "Contratos", b: data.byType.contracts, color: "var(--color-chart-2)" },
          { label: "Stock / Repuestos", b: data.byType.stock, color: "var(--color-chart-3)" },
          { label: "Mantenimientos", b: data.byType.maintenances, color: "var(--color-chart-4)" },
          { label: "Equipos nuevos", b: data.byType.assets, color: "var(--color-chart-5)" },
        ].map((r) => (
          <Card key={r.label} className="card-interactive p-4">
            <div className="flex items-center gap-2">
              <span
                className="size-2 rounded-full shrink-0"
                style={{ backgroundColor: r.color }}
              />
              <span className="text-xs text-muted-foreground truncate">
                {r.label}
              </span>
            </div>
            <strong className="text-base font-semibold tabular-nums text-foreground mt-1 block">
              ${r.b.USD.toLocaleString("es-ES")}
            </strong>
            {r.b.local > 0 && (
              <span className="block text-xs tabular-nums text-muted-foreground mt-0.5">
                + {r.b.local.toLocaleString("es-ES")} {cur}
              </span>
            )}
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-8">
          <CardHeader>
            <CardTitle>
              Distribución mensual estimada (Equivalente USD)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 xl:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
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
                    dataKey="combinedUsd"
                    fill="var(--color-chart-1)"
                    radius={[4, 4, 0, 0]}
                    name="USD Eq."
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-4">
          <CardHeader>
            <CardTitle>Top 5 proveedores por gasto</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {data.topSuppliers.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center">
                Sin costos asociados aún.
              </p>
            ) : (
              data.topSuppliers.map((s, idx) => (
                <div
                  key={s.name}
                  className="rounded-lg border border-border bg-muted/25 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: `var(--color-chart-${(idx % 4) + 1})`,
                      }}
                    />
                    <span className="font-medium text-foreground truncate">
                      {s.name}
                    </span>
                  </div>
                  <span className="font-semibold tabular-nums text-foreground shrink-0">
                    ${s.combinedUsd.toLocaleString("es-ES")}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Fleet Depreciation & Repair vs Replace Section */}
      {lifecycle && (
        <Card>
          <CardHeader className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <TrendingDown className="size-4 text-muted-foreground" />
              Depreciación de Flota y Semáforo Reparar vs. Reemplazar
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Depreciación lineal por categoría y evaluación acumulada de mantenimientos + repuestos frente al valor de adquisición.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <StatCard
                label="Valor de Compra"
                value={`$${lifecycle.totalPurchaseUsd.toLocaleString("es-ES", {
                  maximumFractionDigits: 2,
                })} USD`}
                subtext={`Depreciación acumulada: $${lifecycle.totalDepreciationUsd.toLocaleString(
                  "es-ES",
                  { maximumFractionDigits: 2 }
                )} USD`}
                icon={DollarSign}
                tone="info"
              />
              <StatCard
                label="Valor en Libros Actual"
                value={`$${lifecycle.totalBookValueUsd.toLocaleString("es-ES", {
                  maximumFractionDigits: 2,
                })} USD`}
                subtext={`${lifecycle.eolCount} equipo(s) en fin de vida útil (EOL)`}
                icon={TrendingDown}
                tone="success"
              />
              <StatCard
                label="Equipos para Reemplazo"
                value={`${lifecycle.replaceCount}`}
                subtext={`${lifecycle.observeCount} equipo(s) adicionales en observación`}
                icon={AlertTriangle}
                tone={lifecycle.replaceCount > 0 ? "danger" : "success"}
              />
            </div>

            {flaggedCandidates.length === 0 ? (
              <div className="rounded-lg border border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                Toda la flota activa se encuentra dentro de parámetros óptimos de vida útil y costo de reparación.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                    <tr>
                      <th className="text-left font-medium px-3 py-2.5">Equipo</th>
                      <th className="text-left font-medium px-3 py-2.5">Antigüedad</th>
                      <th className="text-right font-medium px-3 py-2.5">Valor Compra</th>
                      <th className="text-right font-medium px-3 py-2.5">
                        Gasto Reparación (%)
                      </th>
                      <th className="text-right font-medium px-3 py-2.5">
                        Valor en Libros
                      </th>
                      <th className="text-left font-medium px-3 py-2.5">Semáforo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {flaggedCandidates.map((c) => {
                      const isReplace = c.recommendation === "REEMPLAZAR";
                      return (
                        <tr
                          key={c.id}
                          className="hover:bg-muted/30 transition-colors"
                        >
                          <td className="px-3 py-2.5">
                            <Link
                              href={`/equipos/${c.id}`}
                              className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                            >
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {c.assetCode}
                              </span>
                              <span>{c.name}</span>
                              <ExternalLink className="size-3 text-muted-foreground shrink-0" />
                            </Link>
                            <div className="text-[11px] text-muted-foreground">
                              {c.category}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 tabular-nums">
                            {c.ageYears !== null ? (
                              <span>
                                {c.ageYears.toFixed(1)} / {c.usefulLifeYears} años
                              </span>
                            ) : (
                              <span className="text-muted-foreground">Sin fecha</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            ${c.purchaseCostUsd.toLocaleString("es-ES", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            <div className="font-medium text-foreground">
                              ${c.cumulativeRepairUsd.toLocaleString("es-ES", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </div>
                            <div
                              className={`text-[11px] ${
                                c.spendRatioPct >= 50
                                  ? "text-red-600 dark:text-red-400 font-medium"
                                  : c.spendRatioPct >= 35
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-muted-foreground"
                              }`}
                            >
                              {c.spendRatioPct.toFixed(1)}%
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            ${c.bookValueUsd.toLocaleString("es-ES", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-col gap-1">
                              <div>
                                <Badge
                                  variant="outline"
                                  className={
                                    isReplace
                                      ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
                                      : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                  }
                                >
                                  {c.recommendation}
                                </Badge>
                              </div>
                              <span className="text-[11px] text-muted-foreground">
                                {c.reason}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
