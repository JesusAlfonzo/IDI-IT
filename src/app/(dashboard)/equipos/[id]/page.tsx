"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import QRCode from "qrcode";
import { toast } from "sonner";
import {
  QrCode,
  Printer,
  Trash2,
  Plus,
  Cpu,
  Package,
  Wrench,
  FileCheck,
  LifeBuoy,
  Activity,
  History,
  KeyRound,
  ArrowUpRight,
} from "lucide-react";
import {
  ASSET_STATUSES,
  CATEGORY_SPEC_FIELDS,
  getCategoryLabel,
  getStatusMeta,
  formatDateES,
} from "@/lib/constants";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useConfirm } from "@/components/shared/confirm-dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AssetDetail {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  subcategory: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  status: string;
  location: string | null;
  specs: Record<string, string>;
  purchaseDate: string | null;
  warrantyExpiry: string | null;
  supplier: string | null;
  purchaseCost: string | null;
  notes: string | null;
  monitorEnabled?: boolean;
  monitorHost?: string | null;
  monitorMethod?: "PING" | "TCP" | "HTTP";
  monitorPort?: number | null;
  isCritical?: boolean;
  hostState?: "UP" | "DOWN" | "UNKNOWN";
  lastLatencyMs?: number | null;
  lastSeenAt?: string | null;
  department: { id: number; name: string } | null;
  assignedEmployee: { id: number; fullName: string; position: string | null } | null;
  supplierRef?: { id: number; name: string } | null;
  parentAsset?: { id: number; assetCode: string; name: string } | null;
  uplinkPort?: string | null;
  hostname?: string | null;
  agentLastSeenAt?: string | null;
  agentSnapshot?: {
    loggedUser?: string | null;
    uptimeDays?: number | null;
    avName?: string | null;
    avActive?: boolean | null;
    bitlockerProtected?: boolean | null;
    minDiskFreePct?: number | null;
  } | null;
  currency?: string;
  licenseSeats?: {
    id: number;
    assignedAt: string;
    license: {
      id: number;
      name: string;
      vendor: string | null;
      licenseType: string;
      expiryDate: string | null;
    };
  }[];
  vaultItems?: {
    id: number;
    title: string;
    kind: string;
    username: string | null;
    url: string | null;
    host: string | null;
    visibility: string;
  }[];
  stockMovements?: {
    id: number;
    type: string;
    quantity: number;
    createdAt: string;
    item: { id: number; sku: string; name: string; unit: string };
    location: { name: string };
  }[];
  software: {
    id: number;
    name: string;
    version: string | null;
    licenseType: string | null;
    licenseKey: string | null;
    expiryDate: string | null;
  }[];
  maintenances: {
    id: number;
    type: string;
    status: string;
    scheduledDate: string;
    completedDate: string | null;
    description: string;
    technician: { name: string } | null;
  }[];
  tickets: {
    id: number;
    ticketCode: string;
    title: string;
    priority: string;
    status: string;
    createdAt: string;
  }[];
  assignments: {
    id: number;
    actaNumber: string;
    assignedDate: string;
    returnedDate: string | null;
    conditionNotes: string | null;
    employee: { fullName: string; department: { name: string } | null };
  }[];
}

export default function AssetDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const [asset, setAsset] = useState<AssetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("specs");
  const [allLicenses, setAllLicenses] = useState<
    { id: number; name: string; seatsAvailable: number }[]
  >([]);
  const [assignLicId, setAssignLicId] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [auditLogs, setAuditLogs] = useState<
    {
      id: number;
      userName: string | null;
      action: string;
      changes: Record<string, { antes?: unknown; despues?: unknown }> | null;
      createdAt: string;
    }[]
  >([]);
  const [monEnabled, setMonEnabled] = useState(false);
  const [monHost, setMonHost] = useState("");
  const [monMethod, setMonMethod] = useState<"PING" | "TCP" | "HTTP">("PING");
  const [monPort, setMonPort] = useState("");
  const [monCritical, setMonCritical] = useState(false);
  const [monSaving, setMonSaving] = useState(false);

  // Add software form
  const [swName, setSwName] = useState("");
  const [swVersion, setSwVersion] = useState("");
  const [swLicenseType, setSwLicenseType] = useState("Suscripción");
  const [swLicenseKey, setSwLicenseKey] = useState("");
  const [swExpiry, setSwExpiry] = useState("");

  const loadAsset = useCallback(async () => {
    const res = await fetch(`/api/assets/${params.id}`);
    if (res.ok) {
      const data = await res.json();
      setAsset(data.asset);
      setMonEnabled(Boolean(data.asset.monitorEnabled));
      setMonHost(data.asset.monitorHost || data.asset.specs?.ipAddress || "");
      setMonMethod(data.asset.monitorMethod || "PING");
      setMonPort(data.asset.monitorPort ? String(data.asset.monitorPort) : "");
      setMonCritical(Boolean(data.asset.isCritical));
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    if (tab === "history" && asset) {
      fetch(`/api/audit?entity=Asset&entityId=${asset.id}&pageSize=50`)
        .then((r) => (r.ok ? r.json() : { logs: [] }))
        .then((d) => setAuditLogs(d.logs || []));
    }
  }, [tab, asset]);

  async function handleSaveMonitor(e: React.FormEvent) {
    e.preventDefault();
    if (!asset) return;
    setMonSaving(true);
    await fetch(`/api/assets/${asset.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        monitorEnabled: monEnabled,
        monitorHost: monHost.trim() || null,
        monitorMethod: monMethod,
        monitorPort: monMethod !== "PING" && monPort ? Number(monPort) : null,
        isCritical: monCritical,
      }),
    });
    if (monEnabled && monHost.trim()) {
      await fetch(`/api/monitor/check/${asset.id}`, { method: "POST" });
    }
    await loadAsset();
    setMonSaving(false);
    toast.success("Configuración de monitoreo actualizada");
  }

  useEffect(() => {
    loadAsset();
    fetch("/api/licenses")
      .then((r) => (r.ok ? r.json() : { licenses: [] }))
      .then((d) => setAllLicenses(d.licenses || []));
  }, [loadAsset]);

  async function handleAssignCentralLicense(e: React.FormEvent) {
    e.preventDefault();
    if (!asset || !assignLicId) return;
    const res = await fetch(`/api/licenses/${assignLicId}/seats`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetId: asset.id }),
    });
    if (res.ok) {
      toast.success("Puesto de licencia asignado");
      setAssignLicId("");
      loadAsset();
    } else {
      const d = await res.json();
      toast.error(d.error || "No se pudo asignar la licencia.");
    }
  }

  useEffect(() => {
    if (!asset) return;
    const url = `${window.location.origin}/equipos/${asset.id}`;
    QRCode.toDataURL(url, { width: 240, margin: 2 }).then(setQrDataUrl);
  }, [asset]);

  async function handleStatusChange(newStatus: string) {
    if (!asset) return;
    const res = await fetch(`/api/assets/${asset.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (res.ok) {
      toast.success("Estado actualizado");
      loadAsset();
    }
  }

  async function handleAddSoftware(e: React.FormEvent) {
    e.preventDefault();
    if (!asset || !swName.trim()) return;
    const res = await fetch(`/api/assets/${asset.id}/software`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: swName,
        version: swVersion,
        licenseType: swLicenseType,
        licenseKey: swLicenseKey,
        expiryDate: swExpiry || null,
      }),
    });
    if (res.ok) {
      toast.success("Software agregado a la ficha");
      setSwName("");
      setSwVersion("");
      setSwLicenseKey("");
      setSwExpiry("");
      loadAsset();
    }
  }

  async function handleDeleteSoftware(softwareId: number) {
    if (!asset) return;
    await fetch(`/api/assets/${asset.id}/software?softwareId=${softwareId}`, {
      method: "DELETE",
    });
    toast.success("Software retirado de la ficha");
    loadAsset();
  }

  async function handleDeleteAsset() {
    if (!asset) return;
    const ok = await confirm({
      title: "Eliminar equipo del inventario",
      description: `¿Seguro que deseas eliminar ${asset.assetCode} (${asset.name})? Esta acción quedará registrada en auditoría.`,
      confirmText: "Eliminar equipo",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/assets/${asset.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Equipo eliminado");
      router.push("/equipos");
    } else {
      const d = await res.json();
      toast.error(d.error || "No se pudo eliminar el equipo.");
    }
  }

  if (loading) return <PageLoadingSkeleton cards={0} />;
  if (!asset)
    return (
      <Card className="p-6 text-sm text-rose-600 dark:text-rose-400">
        Equipo no encontrado.
      </Card>
    );

  const st = getStatusMeta(asset.status);
  const specDefs = CATEGORY_SPEC_FIELDS[asset.category] || [];

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          backHref="/equipos"
          backLabel="Volver al inventario"
          title={asset.name}
          badge={
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono">
                {asset.assetCode}
              </Badge>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${st.color}`}
              >
                {st.label}
              </span>
            </div>
          }
          actions={
            <>
              <div className="w-48">
                <NativeSelect
                  value={asset.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                >
                  {ASSET_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      Estado: {s.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <Button variant="outline" size="sm" onClick={() => setTab("qr")}>
                <QrCode className="size-3.5" />
                Etiqueta QR
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={handleDeleteAsset}
                title="Eliminar equipo (solo Admin)"
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="size-4" />
              </Button>
            </>
          }
        />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="no-print">
          <TabsTrigger value="specs">
            <Cpu /> Hardware y Ficha
          </TabsTrigger>
          <TabsTrigger value="software">
            <Package /> Licencias (
            {(asset.licenseSeats?.length || 0) + asset.software.length})
          </TabsTrigger>
          {asset.vaultItems && (
            <TabsTrigger value="vault">
              <KeyRound /> Credenciales ({asset.vaultItems.length})
            </TabsTrigger>
          )}
          <TabsTrigger value="maint">
            <Wrench /> Mantenimientos ({asset.maintenances.length})
          </TabsTrigger>
          <TabsTrigger value="assign">
            <FileCheck /> Actas y Tickets (
            {asset.assignments.length + asset.tickets.length})
          </TabsTrigger>
          <TabsTrigger value="monitor">
            <Activity /> Monitoreo
          </TabsTrigger>
          <TabsTrigger value="history">
            <History /> Historial
          </TabsTrigger>
          <TabsTrigger value="qr">
            <QrCode /> Etiqueta QR
          </TabsTrigger>
        </TabsList>

        {/* Specs */}
        <TabsContent value="specs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Información General</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <dl className="grid grid-cols-2 gap-y-2.5 text-xs">
                  <dt className="text-muted-foreground">Categoría</dt>
                  <dd className="font-medium text-right">
                    {getCategoryLabel(asset.category)} ({asset.subcategory})
                  </dd>
                  <dt className="text-muted-foreground">Marca / Modelo</dt>
                  <dd className="font-medium text-right">
                    {[asset.brand, asset.model].filter(Boolean).join(" ") || "—"}
                  </dd>
                  <dt className="text-muted-foreground">Número de Serial</dt>
                  <dd className="font-mono font-medium text-right">
                    {asset.serialNumber || "—"}
                  </dd>
                  <dt className="text-muted-foreground">Departamento</dt>
                  <dd className="font-medium text-right">
                    {asset.department?.name || "—"}
                  </dd>
                  <dt className="text-muted-foreground">Responsable</dt>
                  <dd className="font-medium text-right">
                    {asset.assignedEmployee?.fullName || "Sin asignar"}
                  </dd>
                  <dt className="text-muted-foreground">Ubicación física</dt>
                  <dd className="font-medium text-right">
                    {asset.location || "—"}
                  </dd>
                  <dt className="text-muted-foreground">Fecha de compra</dt>
                  <dd className="text-right">{formatDateES(asset.purchaseDate)}</dd>
                  <dt className="text-muted-foreground">Vence garantía</dt>
                  <dd className="font-medium text-right">
                    {formatDateES(asset.warrantyExpiry)}
                  </dd>
                  <dt className="text-muted-foreground">Proveedor</dt>
                  <dd className="text-right">{asset.supplier || "—"}</dd>
                  <dt className="text-muted-foreground">Costo</dt>
                  <dd className="tabular-nums text-right">
                    {asset.purchaseCost
                      ? `${Number(asset.purchaseCost).toFixed(2)} ${asset.currency || "USD"}`
                      : "—"}
                  </dd>
                  <dt className="text-muted-foreground">Conexión de red</dt>
                  <dd className="text-right">
                    {asset.parentAsset ? (
                      <Link
                        href={`/equipos/${asset.parentAsset.id}`}
                        className="font-medium hover:underline"
                      >
                        {asset.parentAsset.assetCode} ({asset.parentAsset.name})
                        {asset.uplinkPort ? ` · ${asset.uplinkPort}` : ""}
                      </Link>
                    ) : (
                      <Link
                        href="/red"
                        className="text-muted-foreground hover:text-foreground"
                      >
                        Vincular en Mapa de Red →
                      </Link>
                    )}
                  </dd>
                </dl>

                {asset.agentLastSeenAt && asset.agentSnapshot && (
                  <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs space-y-1">
                    <p className="font-medium text-foreground">
                      Agente Windows · Último reporte {formatDateES(asset.agentLastSeenAt)}
                    </p>
                    <p className="text-muted-foreground">
                      Usuario: <strong className="text-foreground">{asset.agentSnapshot.loggedUser || "—"}</strong>{" "}
                      · Antivirus:{" "}
                      <strong
                        className={
                          asset.agentSnapshot.avActive === false
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        }
                      >
                        {asset.agentSnapshot.avActive === false
                          ? "Apagado"
                          : asset.agentSnapshot.avName || "Activo"}
                      </strong>{" "}
                      · Encendido:{" "}
                      <strong className="text-foreground">
                        {asset.agentSnapshot.uptimeDays ?? 0} días
                      </strong>
                      {asset.agentSnapshot.bitlockerProtected ? " · BitLocker activo" : ""}
                    </p>
                  </div>
                )}

                {asset.notes && (
                  <div className="pt-3 border-t border-border">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Notas
                    </p>
                    <p className="text-xs text-foreground/90 mt-1 whitespace-pre-line">
                      {asset.notes}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Hardware, Red y Sistema Operativo</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-border text-xs">
                  {specDefs.map((f) => (
                    <div
                      key={f.key}
                      className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0"
                    >
                      <dt className="text-muted-foreground">{f.label}</dt>
                      <dd className="font-medium text-right font-mono">
                        {asset.specs?.[f.key] || "—"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Software */}
        <TabsContent value="software" className="space-y-4">
          <Card>
            <CardHeader className="flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle>Licencias Corporativas Asignadas</CardTitle>
                <CardDescription>
                  Puestos del catálogo central ocupados por este equipo
                </CardDescription>
              </div>
              <form
                onSubmit={handleAssignCentralLicense}
                className="flex items-center gap-2"
              >
                <div className="w-60">
                  <NativeSelect
                    value={assignLicId}
                    onChange={(e) => setAssignLicId(e.target.value)}
                  >
                    <option value="">-- Asignar licencia central --</option>
                    {allLicenses.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.seatsAvailable} libres)
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <Button type="submit" size="sm">
                  Asignar
                </Button>
              </form>
            </CardHeader>
            <CardContent>
              {!asset.licenseSeats || asset.licenseSeats.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Ningún puesto de licencia central asignado a este equipo.
                </p>
              ) : (
                <div className="divide-y divide-border text-xs">
                  {asset.licenseSeats.map((ls) => (
                    <div
                      key={ls.id}
                      className="py-2.5 flex items-center justify-between"
                    >
                      <Link
                        href={`/licencias/${ls.license.id}`}
                        className="font-medium hover:underline flex items-center gap-1"
                      >
                        {ls.license.name}
                        <ArrowUpRight className="size-3" />
                      </Link>
                      <span className="text-muted-foreground">
                        Vence: {formatDateES(ls.license.expiryDate)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="p-4">
            <form
              onSubmit={handleAddSoftware}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
              <div className="lg:col-span-2 space-y-1.5">
                <Label>Software / programa *</Label>
                <Input
                  required
                  value={swName}
                  onChange={(e) => setSwName(e.target.value)}
                  placeholder="Ej: Office 365, AutoCAD"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Versión</Label>
                <Input
                  value={swVersion}
                  onChange={(e) => setSwVersion(e.target.value)}
                  placeholder="Ej: 2024"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Licencia</Label>
                <NativeSelect
                  value={swLicenseType}
                  onChange={(e) => setSwLicenseType(e.target.value)}
                >
                  <option value="Suscripción">Suscripción</option>
                  <option value="Perpetua">Perpetua</option>
                  <option value="OEM">OEM</option>
                  <option value="Gratuita / Open Source">Gratuita</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Vence</Label>
                <Input
                  type="date"
                  value={swExpiry}
                  onChange={(e) => setSwExpiry(e.target.value)}
                />
              </div>
              <Button type="submit">
                <Plus className="size-3.5" />
                Agregar
              </Button>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Software</TableHead>
                  <TableHead>Versión</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Vencimiento</TableHead>
                  <TableHead className="text-right">Acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {asset.software.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No hay software adicional registrado en este equipo.
                    </TableCell>
                  </TableRow>
                ) : (
                  asset.software.map((sw) => (
                    <TableRow key={sw.id}>
                      <TableCell className="font-medium text-xs">
                        {sw.name}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {sw.version || "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {sw.licenseType || "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateES(sw.expiryDate)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => handleDeleteSoftware(sw.id)}
                          className="text-destructive hover:text-destructive"
                        >
                          Quitar
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* Vault */}
        {asset.vaultItems && (
          <TabsContent value="vault">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>Credenciales vinculadas en Bóveda</CardTitle>
                <Button variant="outline" size="xs" asChild>
                  <Link href="/boveda">Abrir Bóveda →</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {asset.vaultItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No hay contraseñas vinculadas a este equipo en la Bóveda.
                  </p>
                ) : (
                  <div className="divide-y divide-border text-xs">
                    {asset.vaultItems.map((v) => (
                      <div
                        key={v.id}
                        className="py-2.5 flex items-center justify-between"
                      >
                        <div>
                          <span className="font-medium text-foreground">
                            {v.title}
                          </span>
                          {v.username && (
                            <span className="font-mono text-muted-foreground ml-2">
                              ({v.username})
                            </span>
                          )}
                        </div>
                        <Button variant="ghost" size="xs" asChild>
                          <Link href="/boveda">Revelar</Link>
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Maintenances */}
        <TabsContent value="maint">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Historial de Mantenimientos</CardTitle>
              <Button size="xs" asChild>
                <Link href={`/mantenimientos?assetId=${asset.id}`}>
                  <Plus className="size-3.5" />
                  Registrar mantenimiento
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {asset.maintenances.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Sin mantenimientos registrados aún.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {asset.maintenances.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-lg border border-border bg-muted/20 p-3.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-foreground">
                          {m.type} · {m.status}
                        </span>
                        <span className="text-muted-foreground">
                          {formatDateES(m.scheduledDate)}
                        </span>
                      </div>
                      <p className="text-foreground/90">{m.description}</p>
                      {m.technician && (
                        <p className="text-muted-foreground">
                          Técnico: {m.technician.name}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {asset.stockMovements && asset.stockMovements.length > 0 && (
                <div className="pt-4 border-t border-border space-y-2">
                  <p className="text-xs font-semibold">
                    Repuestos y consumibles instalados
                  </p>
                  {asset.stockMovements.map((sm) => (
                    <div
                      key={sm.id}
                      className="flex justify-between rounded-md border border-border bg-muted/30 px-3 py-2 text-xs"
                    >
                      <span>
                        <strong>{sm.quantity}×</strong> {sm.item.sku} —{" "}
                        {sm.item.name} ({sm.location.name})
                      </span>
                      <span className="text-muted-foreground">
                        {formatDateES(sm.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Assignments & Tickets */}
        <TabsContent value="assign">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>Actas de Entrega</CardTitle>
                <Button variant="ghost" size="xs" asChild>
                  <Link href="/personal">Nueva asignación →</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {asset.assignments.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Sin actas registradas.
                  </p>
                ) : (
                  asset.assignments.map((asg) => (
                    <div
                      key={asg.id}
                      className="rounded-lg border border-border p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-medium text-foreground">
                          <span className="font-mono mr-1.5">{asg.actaNumber}</span>
                          {asg.employee.fullName}
                        </p>
                        <p className="text-muted-foreground mt-0.5">
                          Entregado: {formatDateES(asg.assignedDate)}
                          {asg.returnedDate
                            ? ` · Devuelto: ${formatDateES(asg.returnedDate)}`
                            : " · Vigente"}
                        </p>
                      </div>
                      <Button variant="outline" size="xs" asChild>
                        <Link href={`/actas/${asg.id}`}>Ver acta</Link>
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="flex items-center gap-2">
                  <LifeBuoy className="size-4 text-rose-500" />
                  Tickets Reportados
                </CardTitle>
                <Button variant="ghost" size="xs" asChild>
                  <Link href="/tickets">Ver todos →</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {asset.tickets.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Este equipo no tiene fallas reportadas.
                  </p>
                ) : (
                  asset.tickets.map((t) => (
                    <Link
                      key={t.id}
                      href={`/tickets/${t.id}`}
                      className="block rounded-lg border border-border p-3 hover:bg-accent/40 transition-colors text-xs"
                    >
                      <div className="flex justify-between gap-2">
                        <span className="font-medium text-foreground truncate">
                          <span className="font-mono text-muted-foreground mr-1.5">
                            {t.ticketCode}
                          </span>
                          {t.title}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {t.status}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground mt-1">
                        Prioridad: {t.priority} · {formatDateES(t.createdAt)}
                      </p>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Monitor */}
        <TabsContent value="monitor">
          <Card className="max-w-xl">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Monitoreo Automático de Red</CardTitle>
                <CardDescription>
                  Chequeo automático cada minuto por PING, puerto TCP o HTTP
                </CardDescription>
              </div>
              {asset.monitorEnabled && (
                <StatusBadge
                  tone={
                    asset.hostState === "UP"
                      ? "success"
                      : asset.hostState === "DOWN"
                        ? "danger"
                        : "neutral"
                  }
                  pulse={asset.hostState === "DOWN"}
                >
                  {asset.hostState === "UP"
                    ? `En línea (${asset.lastLatencyMs ?? 0} ms)`
                    : asset.hostState === "DOWN"
                      ? "Sin respuesta"
                      : "Pendiente"}
                </StatusBadge>
              )}
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveMonitor} className="space-y-4">
                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div>
                    <Label>Vigilar equipo cada minuto</Label>
                    <p className="text-[11px] text-muted-foreground">
                      Registra disponibilidad y latencia histórica
                    </p>
                  </div>
                  <Switch checked={monEnabled} onCheckedChange={setMonEnabled} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>IP o Host en la red</Label>
                    <Input
                      value={monHost}
                      onChange={(e) => setMonHost(e.target.value)}
                      placeholder="Ej: 192.168.1.10"
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Método</Label>
                    <NativeSelect
                      value={monMethod}
                      onChange={(e) =>
                        setMonMethod(e.target.value as "PING" | "TCP" | "HTTP")
                      }
                    >
                      <option value="PING">PING</option>
                      <option value="TCP">Puerto TCP</option>
                      <option value="HTTP">HTTP / HTTPS</option>
                    </NativeSelect>
                  </div>
                </div>

                {monMethod !== "PING" && (
                  <div className="w-40 space-y-1.5">
                    <Label>Puerto</Label>
                    <Input
                      type="number"
                      value={monPort}
                      onChange={(e) => setMonPort(e.target.value)}
                      placeholder="80, 443, 9100"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div>
                    <Label>Equipo crítico 24/7</Label>
                    <p className="text-[11px] text-muted-foreground">
                      Notificación inmediata y ticket automático si cae
                    </p>
                  </div>
                  <Switch
                    checked={monCritical}
                    onCheckedChange={setMonCritical}
                  />
                </div>

                <Button type="submit" disabled={monSaving}>
                  {monSaving ? "Guardando y probando..." : "Guardar y probar ahora"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* History */}
        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Historial de Cambios del Equipo</CardTitle>
              <CardDescription>
                Registro inmutable de modificaciones sobre esta ficha
              </CardDescription>
            </CardHeader>
            <CardContent>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">
                  Aún no hay cambios registrados en auditoría para este equipo.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {auditLogs.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-lg border border-border bg-muted/20 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between text-muted-foreground">
                        <strong className="text-foreground">
                          {l.userName || "Sistema"} · {l.action}
                        </strong>
                        <span>{new Date(l.createdAt).toLocaleString("es-ES")}</span>
                      </div>
                      {l.changes && Object.keys(l.changes).length > 0 && (
                        <div className="mt-1.5 space-y-0.5 text-muted-foreground">
                          {Object.entries(l.changes).map(([k, v]) => (
                            <div key={k}>
                              <strong className="text-foreground">{k}:</strong>{" "}
                              <span className="line-through opacity-70">
                                {v?.antes == null ? "vacío" : String(v.antes)}
                              </span>{" "}
                              →{" "}
                              <span className="text-foreground font-medium">
                                {v?.despues == null ? "vacío" : String(v.despues)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* QR Label */}
        <TabsContent value="qr">
          <div className="flex flex-col items-center gap-4 py-2">
            <div className="print-card print-sheet rounded-2xl border-2 border-dashed border-zinc-300 p-6 w-full max-w-sm text-center space-y-3 shadow-xs">
              <p className="text-[11px] font-bold tracking-widest uppercase text-zinc-500">
                ETIQUETA DE ACTIVO TI · IDI-IT
              </p>
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR ${asset.assetCode}`}
                  className="w-48 h-48 mx-auto border border-zinc-200 rounded-xl p-1 bg-white"
                />
              )}
              <div>
                <p className="font-mono text-xl font-bold text-zinc-950">
                  {asset.assetCode}
                </p>
                <p className="text-sm font-semibold text-zinc-800">
                  {asset.name}
                </p>
                <p className="text-xs text-zinc-500 font-mono mt-1">
                  S/N: {asset.serialNumber || "N/A"}
                </p>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Escanea desde la red interna de la oficina
                </p>
              </div>
            </div>

            <Button className="no-print" onClick={() => window.print()}>
              <Printer className="size-4" />
              Imprimir etiqueta QR
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
