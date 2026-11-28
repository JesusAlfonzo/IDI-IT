"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { DollarSign, Download, FileText } from "lucide-react";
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

interface Bucket {
  USD: number;
  local: number;
  combinedUsd: number | null;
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
}

export default function CostosPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [data, setData] = useState<CostData | null>(null);
  const [forbidden, setForbidden] = useState(false);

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

  function exportExcel() {
    if (!data) return;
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
    </div>
  );
}
