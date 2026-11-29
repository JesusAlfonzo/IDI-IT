"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  KeyRound,
  KeySquare,
  Plus,
  ArrowUpRight,
  Pencil,
  Bot,
} from "lucide-react";
import {
  LICENSE_TYPES,
  BILLING_CYCLES,
  CURRENCIES,
  formatDateES,
} from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { CardGridSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface LicenseRow {
  id: number;
  name: string;
  vendor: string | null;
  matchPattern: string | null;
  supplierId: number | null;
  licenseType: string;
  seatsTotal: number;
  seatsUsed: number;
  seatsAvailable: number;
  overused: boolean;
  accountEmail: string | null;
  expiryDate: string | null;
  autoRenew: boolean;
  cost: string | null;
  currency: string;
  billingCycle: string;
  annualCost: number;
  supplier: { id: number; name: string } | null;
}

export default function LicenciasPage() {
  const [licenses, setLicenses] = useState<LicenseRow[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [name, setName] = useState("");
  const [vendor, setVendor] = useState("");
  const [matchPattern, setMatchPattern] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [licenseType, setLicenseType] = useState("SUSCRIPCION");
  const [seatsTotal, setSeatsTotal] = useState("10");
  const [licenseKey, setLicenseKey] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [autoRenew, setAutoRenew] = useState(false);
  const [cost, setCost] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [billingCycle, setBillingCycle] = useState("ANUAL");

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/licenses");
    if (res.ok) setLicenses((await res.json()).licenses || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    fetch("/api/suppliers")
      .then((r) => (r.ok ? r.json() : { suppliers: [] }))
      .then((d) => setSuppliers(d.suppliers || []));
  }, [load]);

  function openCreateDialog() {
    setEditingId(null);
    setName("");
    setVendor("");
    setMatchPattern("");
    setSupplierId("");
    setLicenseType("SUSCRIPCION");
    setSeatsTotal("10");
    setLicenseKey("");
    setAccountEmail("");
    setExpiryDate("");
    setAutoRenew(false);
    setCost("");
    setCurrency("USD");
    setBillingCycle("ANUAL");
    setShowDialog(true);
  }

  function openEditDialog(l: LicenseRow) {
    setEditingId(l.id);
    setName(l.name);
    setVendor(l.vendor || "");
    setMatchPattern(l.matchPattern || "");
    setSupplierId(l.supplierId ? String(l.supplierId) : "");
    setLicenseType(l.licenseType);
    setSeatsTotal(String(l.seatsTotal));
    setLicenseKey("");
    setAccountEmail(l.accountEmail || "");
    setExpiryDate(l.expiryDate ? l.expiryDate.slice(0, 10) : "");
    setAutoRenew(Boolean(l.autoRenew));
    setCost(l.cost != null ? String(l.cost) : "");
    setCurrency(l.currency || "USD");
    setBillingCycle(l.billingCycle || "ANUAL");
    setShowDialog(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      name,
      vendor: vendor || null,
      matchPattern: matchPattern.trim() || null,
      supplierId: supplierId ? Number(supplierId) : null,
      licenseType,
      seatsTotal: Number(seatsTotal),
      accountEmail: accountEmail || null,
      expiryDate: expiryDate || null,
      autoRenew,
      cost: cost ? Number(cost) : null,
      currency,
      billingCycle,
    };

    if (!editingId || licenseKey.trim()) {
      payload.licenseKey = licenseKey.trim() || null;
    }

    const res = await fetch(
      editingId ? `/api/licenses/${editingId}` : "/api/licenses",
      {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    if (res.ok) {
      toast.success(editingId ? "Licencia actualizada" : "Licencia registrada");
      setShowDialog(false);
      load();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al guardar licencia");
    }
  }

  const now = Date.now();
  const filtered = licenses.filter((l) => {
    if (filter === "OVERUSE") return l.overused;
    if (filter === "FULL") return l.seatsAvailable === 0;
    if (filter === "EXPIRING") {
      if (!l.expiryDate) return false;
      const days = (new Date(l.expiryDate).getTime() - now) / (24 * 3600 * 1000);
      return days <= 60;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={KeyRound}
        title="Control Central de Licencias"
        description="Puestos contratados frente a ocupados, patrones de conciliación del Agente, vencimientos y claves cifradas."
        actions={
          <Button size="sm" onClick={openCreateDialog}>
            <Plus className="size-3.5" />
            Nueva licencia
          </Button>
        }
      />

      <Card className="p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "ALL", label: "Todas" },
            { id: "EXPIRING", label: "Por vencer (≤ 60d)" },
            { id: "FULL", label: "Sin puestos libres" },
            { id: "OVERUSE", label: "En exceso" },
          ].map((f) => (
            <Button
              key={f.id}
              variant={filter === f.id ? "default" : "ghost"}
              size="xs"
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </Card>

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={KeySquare}
          title="Sin licencias registradas"
          description="Agrega tus suscripciones o licencias perpetuas para controlar puestos disponibles."
          action={
            <Button size="sm" onClick={openCreateDialog}>
              <Plus className="size-3.5" />
              Registrar licencia
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {filtered.map((l) => {
            const pct = Math.min(
              100,
              Math.round((l.seatsUsed / Math.max(1, l.seatsTotal)) * 100)
            );
            const daysLeft = l.expiryDate
              ? Math.ceil(
                  (new Date(l.expiryDate).getTime() - now) / (24 * 3600 * 1000)
                )
              : null;

            return (
              <Card
                key={l.id}
                className="card-interactive p-5 justify-between gap-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/licencias/${l.id}`}
                      className="font-semibold text-sm text-foreground hover:underline"
                    >
                      {l.name}
                    </Link>
                    <p className="text-xs text-muted-foreground truncate">
                      {l.vendor || "Software"}
                      {l.supplier ? ` · ${l.supplier.name}` : ""}
                    </p>
                    {l.matchPattern && (
                      <p
                        className="mt-1 inline-flex max-w-full items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] font-mono text-muted-foreground truncate"
                        title={`Patrón Agente: ${l.matchPattern}`}
                      >
                        <Bot className="size-3 shrink-0" />
                        <span className="truncate">{l.matchPattern}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => openEditDialog(l)}
                      title="Editar licencia y patrón de detección"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button variant="ghost" size="xs" asChild>
                      <Link href={`/licencias/${l.id}`}>
                        Gestionar
                        <ArrowUpRight className="size-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>

                {/* Seats Progress */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground tabular-nums">
                      Puestos: <strong className="text-foreground">{l.seatsUsed}</strong> /{" "}
                      {l.seatsTotal}
                    </span>
                    {l.overused ? (
                      <span className="text-rose-600 dark:text-rose-400 font-semibold">
                        Exceso de puestos
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                        {l.seatsAvailable} disponibles
                      </span>
                    )}
                  </div>
                  <Progress
                    value={pct}
                    indicatorClassName={
                      l.overused
                        ? "bg-rose-500"
                        : pct >= 90
                          ? "bg-amber-500"
                          : "bg-primary"
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-xs">
                  <StatusBadge
                    dot={false}
                    tone={
                      daysLeft == null
                        ? "neutral"
                        : daysLeft <= 30
                          ? "danger"
                          : daysLeft <= 60
                            ? "warning"
                            : "success"
                    }
                  >
                    {l.expiryDate
                      ? `Vence: ${formatDateES(l.expiryDate)}`
                      : "Perpetua / Sin fecha"}
                  </StatusBadge>
                  <span className="text-muted-foreground font-medium tabular-nums">
                    {l.cost
                      ? `${l.cost} ${l.currency} (${l.billingCycle})`
                      : "Sin costo"}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Editar licencia" : "Registrar nueva licencia"}
            </DialogTitle>
            <DialogDescription>
              Las claves de activación se almacenan cifradas con AES-256-GCM. Configura
              opcionalmente el patrón de software para conciliación automática.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Nombre de la licencia *</Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Microsoft 365 Business Standard"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Fabricante</Label>
                <Input
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder="Microsoft, ESET, Adobe..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Proveedor</Label>
                <NativeSelect
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                >
                  <option value="">Directo / Sin proveedor</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Patrón de detección del Agente</Label>
                <Input
                  value={matchPattern}
                  onChange={(e) => setMatchPattern(e.target.value)}
                  placeholder="Ej: Microsoft 365|Office Profesional"
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Opcional. Separa frases con <code className="font-mono">|</code> o{" "}
                  <code className="font-mono">,</code> para conciliar instalaciones
                  detectadas en Windows y Linux.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <NativeSelect
                  value={licenseType}
                  onChange={(e) => setLicenseType(e.target.value)}
                >
                  {LICENSE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Puestos contratados *</Label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={seatsTotal}
                  onChange={(e) => setSeatsTotal(e.target.value)}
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
                <Label>Ciclo de pago</Label>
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
                <Label>Fecha de vencimiento</Label>
                <Input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Cuenta administradora</Label>
                <Input
                  value={accountEmail}
                  onChange={(e) => setAccountEmail(e.target.value)}
                  placeholder="admin@empresa.com"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>
                  {editingId
                    ? "Nueva clave / serial (dejar vacío para conservar actual)"
                    : "Clave / serial de producto (cifrada)"}
                </Label>
                <Input
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value)}
                  placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
                  className="font-mono"
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between rounded-lg border border-border p-3">
                <Label>Renovación automática activa</Label>
                <Switch checked={autoRenew} onCheckedChange={setAutoRenew} />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowDialog(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">
                {editingId ? "Guardar cambios" : "Guardar licencia"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
