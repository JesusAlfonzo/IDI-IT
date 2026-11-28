"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Phone, Mail, Globe, Trash2 } from "lucide-react";
import { formatDateES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface SupplierDetail {
  id: number;
  name: string;
  category: string | null;
  taxId: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  supportPhone: string | null;
  supportEmail: string | null;
  portalUrl: string | null;
  accountNumber: string | null;
  slaDescription: string | null;
  notes: string | null;
  licenses: {
    id: number;
    name: string;
    seatsTotal: number;
    expiryDate: string | null;
    cost: string | null;
    currency: string;
  }[];
  contracts: {
    id: number;
    title: string;
    type: string;
    endDate: string | null;
    cost: string | null;
    currency: string;
  }[];
  assets: {
    id: number;
    assetCode: string;
    name: string;
    purchaseCost: string | null;
    currency: string;
  }[];
  stockItems: {
    id: number;
    sku: string;
    name: string;
    unitCost: string | null;
    currency: string;
  }[];
}

export default function SupplierDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const [supplier, setSupplier] = useState<SupplierDetail | null>(null);
  const [recurring, setRecurring] = useState<{ USD: number; Bs: number }>({
    USD: 0,
    Bs: 0,
  });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch(`/api/suppliers/${params.id}`);
    if (res.ok) {
      const d = await res.json();
      setSupplier(d.supplier);
      setRecurring(d.annualRecurring || { USD: 0, Bs: 0 });
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete() {
    if (!supplier) return;
    const ok = await confirm({
      title: "Eliminar proveedor",
      description: `¿Deseas eliminar el proveedor "${supplier.name}"?`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/suppliers/${supplier.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Proveedor eliminado");
      router.push("/proveedores");
    }
  }

  if (loading) return <PageLoadingSkeleton cards={0} />;
  if (!supplier)
    return (
      <Card className="p-6 text-sm text-destructive">
        Proveedor no encontrado.
      </Card>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        backHref="/proveedores"
        backLabel="Volver a proveedores"
        title={supplier.name}
        description={`${supplier.category || "Proveedor TI"}${
          supplier.taxId ? ` · ${supplier.taxId}` : ""
        }`}
        actions={
          <Button
            variant="outline"
            size="icon-sm"
            onClick={handleDelete}
            className="text-destructive hover:text-destructive"
            title="Eliminar proveedor"
          >
            <Trash2 className="size-4" />
          </Button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Datos de soporte y cuenta</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-muted-foreground block">
                  Nº cuenta / cliente
                </span>
                <strong className="font-mono text-sm">
                  {supplier.accountNumber || "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Contacto comercial
                </span>
                <strong className="text-sm">
                  {supplier.contactName || "—"}
                </strong>
              </div>
              <div className="sm:col-span-2">
                <span className="text-muted-foreground block">
                  SLA prometido
                </span>
                <span className="text-sm">{supplier.slaDescription || "—"}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {(supplier.supportPhone || supplier.phone) && (
                <Button variant="outline" size="xs" asChild>
                  <a href={`tel:${supplier.supportPhone || supplier.phone}`}>
                    <Phone className="size-3.5" />{" "}
                    {supplier.supportPhone || supplier.phone}
                  </a>
                </Button>
              )}
              {(supplier.supportEmail || supplier.email) && (
                <Button variant="outline" size="xs" asChild>
                  <a href={`mailto:${supplier.supportEmail || supplier.email}`}>
                    <Mail className="size-3.5" />{" "}
                    {supplier.supportEmail || supplier.email}
                  </a>
                </Button>
              )}
              {supplier.portalUrl && (
                <Button variant="outline" size="xs" asChild>
                  <a href={supplier.portalUrl} target="_blank" rel="noreferrer">
                    <Globe className="size-3.5" /> Abrir portal
                  </a>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="p-5 justify-center space-y-1.5">
          <p className="text-xs text-muted-foreground">
            Gasto anual recurrente con este proveedor
          </p>
          <p className="text-2xl font-semibold tabular-nums text-foreground">
            ${recurring.USD.toLocaleString("es-ES")} USD
          </p>
          {recurring.Bs > 0 && (
            <p className="text-sm font-medium tabular-nums text-muted-foreground">
              + {recurring.Bs.toLocaleString("es-ES")} Bs
            </p>
          )}
          <p className="text-[11px] text-muted-foreground pt-1">
            Suma anualizada de contratos y licencias
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Contratos ({supplier.contracts.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {supplier.contracts.length === 0 ? (
              <p className="text-muted-foreground">Sin contratos asociados.</p>
            ) : (
              supplier.contracts.map((c) => (
                <Link
                  key={c.id}
                  href={`/contratos/${c.id}`}
                  className="flex justify-between rounded-lg border border-border p-2.5 hover:bg-accent/40 transition-colors"
                >
                  <span className="font-medium text-foreground">{c.title}</span>
                  <span className="text-muted-foreground">
                    Vence: {formatDateES(c.endDate)}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Licencias ({supplier.licenses.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {supplier.licenses.length === 0 ? (
              <p className="text-muted-foreground">Sin licencias asociadas.</p>
            ) : (
              supplier.licenses.map((l) => (
                <Link
                  key={l.id}
                  href={`/licencias/${l.id}`}
                  className="flex justify-between rounded-lg border border-border p-2.5 hover:bg-accent/40 transition-colors"
                >
                  <span className="font-medium text-foreground">
                    {l.name} ({l.seatsTotal} puestos)
                  </span>
                  <span className="text-muted-foreground">
                    Vence: {formatDateES(l.expiryDate)}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Equipos comprados ({supplier.assets.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {supplier.assets.length === 0 ? (
              <p className="text-muted-foreground">Sin equipos vinculados.</p>
            ) : (
              supplier.assets.map((a) => (
                <Link
                  key={a.id}
                  href={`/equipos/${a.id}`}
                  className="flex justify-between rounded-lg border border-border p-2.5 hover:bg-accent/40 transition-colors"
                >
                  <span className="font-medium text-foreground">
                    <span className="font-mono text-muted-foreground mr-1.5">
                      {a.assetCode}
                    </span>
                    {a.name}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {a.purchaseCost ? `${a.purchaseCost} ${a.currency}` : "—"}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              Repuestos / Stock ({supplier.stockItems.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {supplier.stockItems.length === 0 ? (
              <p className="text-muted-foreground">Sin repuestos asociados.</p>
            ) : (
              supplier.stockItems.map((s) => (
                <Link
                  key={s.id}
                  href={`/stock/${s.id}`}
                  className="flex justify-between rounded-lg border border-border p-2.5 hover:bg-accent/40 transition-colors"
                >
                  <span className="font-medium text-foreground">
                    <span className="font-mono text-muted-foreground mr-1.5">
                      {s.sku}
                    </span>
                    {s.name}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {s.unitCost ? `${s.unitCost} ${s.currency}` : "—"}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
