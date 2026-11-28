"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Handshake, FileSignature, Plus, Paperclip, ArrowUpRight } from "lucide-react";
import {
  CONTRACT_TYPES,
  BILLING_CYCLES,
  CURRENCIES,
  formatDateES,
} from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { CardGridSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ContractRow {
  id: number;
  title: string;
  contractNumber: string | null;
  type: string;
  startDate: string;
  endDate: string | null;
  noticeDays: number;
  noticeDeadline: string | null;
  autoRenew: boolean;
  cost: string | null;
  currency: string;
  billingCycle: string;
  supplier: { id: number; name: string } | null;
  _count: { attachments: number };
}

export default function ContratosPage() {
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState("");
  const [contractNumber, setContractNumber] = useState("");
  const [type, setType] = useState("INTERNET");
  const [supplierId, setSupplierId] = useState("");
  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState("");
  const [noticeDays, setNoticeDays] = useState("30");
  const [autoRenew, setAutoRenew] = useState(true);
  const [cost, setCost] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [billingCycle, setBillingCycle] = useState("MENSUAL");
  const [coverage, setCoverage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/contracts");
    if (res.ok) setContracts((await res.json()).contracts || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    fetch("/api/suppliers")
      .then((r) => (r.ok ? r.json() : { suppliers: [] }))
      .then((d) => setSuppliers(d.suppliers || []));
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/contracts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        contractNumber: contractNumber || null,
        type,
        supplierId: supplierId ? Number(supplierId) : null,
        startDate,
        endDate: endDate || null,
        noticeDays: Number(noticeDays),
        autoRenew,
        cost: cost ? Number(cost) : null,
        currency,
        billingCycle,
        coverage: coverage || null,
      }),
    });
    if (res.ok) {
      toast.success("Contrato registrado");
      setShowCreate(false);
      setTitle("");
      setContractNumber("");
      setEndDate("");
      setCost("");
      setCoverage("");
      load();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al crear contrato");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Handshake}
        title="Contratos y Servicios TI"
        description="Enlaces de internet, alquiler de impresoras, pólizas de soporte, hosting y anexos PDF/WebP."
        actions={
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="size-3.5" />
            Nuevo contrato
          </Button>
        }
      />

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : contracts.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="Sin contratos registrados"
          description="Registra tus contratos de fibra óptica, telefonía o soporte para recibir avisos antes del preaviso."
          action={
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="size-3.5" />
              Registrar contrato
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {contracts.map((c) => {
            const tLabel =
              CONTRACT_TYPES.find((t) => t.value === c.type)?.label || c.type;
            return (
              <Card
                key={c.id}
                className="card-interactive p-5 justify-between gap-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/contratos/${c.id}`}
                      className="font-semibold text-sm text-foreground hover:underline"
                    >
                      {c.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {tLabel}
                      {c.supplier ? ` · ${c.supplier.name}` : ""}
                    </p>
                  </div>
                  <Button variant="ghost" size="xs" asChild>
                    <Link href={`/contratos/${c.id}`}>
                      Abrir
                      <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                  <div>
                    <span className="text-muted-foreground block">
                      Fin de contrato
                    </span>
                    <strong className="text-foreground">
                      {c.endDate ? formatDateES(c.endDate) : "Indefinido"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      Límite preaviso
                    </span>
                    <strong className="text-foreground">
                      {c.noticeDeadline ? formatDateES(c.noticeDeadline) : "—"}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium text-foreground tabular-nums">
                    {c.cost
                      ? `${c.cost} ${c.currency} (${c.billingCycle})`
                      : "Sin costo"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Paperclip className="size-3.5" /> {c._count.attachments}{" "}
                    adjunto(s)
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Registrar contrato TI</DialogTitle>
            <DialogDescription>
              Controla fechas de renovación, plazos de preaviso y costos recurrentes.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Título *</Label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Enlace Fibra Óptica Dedicado 300 Mbps"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <NativeSelect
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                >
                  {CONTRACT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Proveedor</Label>
                <NativeSelect
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                >
                  <option value="">-- Seleccionar --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Inicio *</Label>
                <Input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Vencimiento (vacío si indefinido)</Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Días de preaviso p/ cancelar</Label>
                <Input
                  type="number"
                  min={0}
                  value={noticeDays}
                  onChange={(e) => setNoticeDays(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Costo</Label>
                <div className="flex gap-1.5">
                  <Input
                    type="number"
                    step="0.01"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    placeholder="0.00"
                    className="flex-1"
                  />
                  <div className="w-20 shrink-0">
                    <NativeSelect
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.value}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Ciclo</Label>
                <NativeSelect
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value)}
                >
                  {BILLING_CYCLES.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Nº de contrato</Label>
                <Input
                  value={contractNumber}
                  onChange={(e) => setContractNumber(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Cobertura / condiciones clave</Label>
                <Textarea
                  rows={2}
                  value={coverage}
                  onChange={(e) => setCoverage(e.target.value)}
                  placeholder="Ej: 300 Mbps simétricos, IP pública fija, router en comodato"
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between rounded-lg border border-border p-3">
                <Label>Renovación automática al vencer</Label>
                <Switch checked={autoRenew} onCheckedChange={setAutoRenew} />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreate(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Guardar contrato</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
