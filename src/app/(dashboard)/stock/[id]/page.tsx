"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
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
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface StockDetail {
  id: number;
  sku: string;
  name: string;
  unit: string;
  minStock: number;
  totalQty: number;
  compatibleWith: string | null;
  levels: { locationId: number; quantity: number; location: { name: string } }[];
  movements: {
    id: number;
    type: string;
    quantity: number;
    createdAt: string;
    notes: string | null;
    location: { name: string };
    toLocation: { name: string } | null;
    ticket: { id: number; ticketCode: string } | null;
    asset: { id: number; assetCode: string; name: string } | null;
  }[];
}

export default function StockItemDetailPage() {
  const params = useParams<{ id: string }>();
  const [item, setItem] = useState<StockDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chart, setChart] = useState<
    { label: string; salidas: number; entradas: number }[]
  >([]);

  useEffect(() => {
    fetch(`/api/stock/items/${params.id}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          setErrorMsg(d.error || "Artículo de stock no encontrado.");
          setLoading(false);
          return;
        }
        setItem(d.item);
        setChart(d.consumption6m || []);
        setLoading(false);
      })
      .catch(() => {
        setErrorMsg("No se pudo conectar con el servidor.");
        setLoading(false);
      });
  }, [params.id]);

  if (loading) return <PageLoadingSkeleton cards={0} />;
  if (!item)
    return (
      <Card className="p-6 text-sm text-destructive">
        {errorMsg || "Artículo de stock no encontrado."}
      </Card>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        backHref="/stock"
        backLabel="Volver a stock"
        title={item.name}
        badge={
          <Badge variant="outline" className="font-mono">
            {item.sku}
          </Badge>
        }
        description={`Existencia total: ${item.totalQty} ${item.unit}(s) · Stock mínimo: ${item.minStock}`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Existencias por almacén</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-xs">
            {item.levels.map((lv) => (
              <div
                key={lv.locationId}
                className="flex justify-between py-2.5 first:pt-0 last:pb-0"
              >
                <span className="text-muted-foreground">{lv.location.name}</span>
                <strong className="font-mono tabular-nums text-foreground">
                  {lv.quantity}
                </strong>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Consumo últimos 6 meses</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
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
                    dataKey="entradas"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                    name="Entradas"
                  />
                  <Bar
                    dataKey="salidas"
                    fill="#f43f5e"
                    radius={[4, 4, 0, 0]}
                    name="Salidas"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Historial de movimientos (Kardex)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border text-xs">
            {item.movements.map((m) => (
              <div
                key={m.id}
                className="py-2.5 flex flex-wrap justify-between gap-2"
              >
                <div>
                  <Badge variant="outline" className="mr-2">
                    {m.type}
                  </Badge>
                  <strong className="font-mono">{m.quantity}</strong> en{" "}
                  {m.location.name}
                  {m.toLocation ? ` → ${m.toLocation.name}` : ""}
                  {m.asset && (
                    <Link
                      href={`/equipos/${m.asset.id}`}
                      className="text-foreground font-mono ml-2 hover:underline"
                    >
                      ({m.asset.assetCode})
                    </Link>
                  )}
                  {m.ticket && (
                    <Link
                      href={`/tickets/${m.ticket.id}`}
                      className="text-foreground font-mono ml-2 hover:underline"
                    >
                      [{m.ticket.ticketCode}]
                    </Link>
                  )}
                  {m.notes && (
                    <p className="text-muted-foreground mt-0.5">{m.notes}</p>
                  )}
                </div>
                <span className="text-muted-foreground">
                  {new Date(m.createdAt).toLocaleString("es-ES")}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
