"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import {
  Plus,
  Search,
  Download,
  Monitor,
  Server,
  Network,
  Phone,
  Mouse,
  Box,
  HelpCircle,
  ArrowUpRight,
} from "lucide-react";
import {
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  CATEGORY_SPEC_FIELDS,
  getCategoryLabel,
  getStatusMeta,
  formatDateES,
} from "@/lib/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface AssetRow {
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
  warrantyExpiry: string | null;
  specs: Record<string, string>;
  monitorEnabled?: boolean;
  hostState?: "UP" | "DOWN" | "UNKNOWN";
  isCritical?: boolean;
  department: { id: number; name: string } | null;
  assignedEmployee: { id: number; fullName: string } | null;
}

interface Department {
  id: number;
  name: string;
}

interface Employee {
  id: number;
  fullName: string;
  department: { name: string } | null;
}

function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case "COMPUTADORA":
      return <Monitor className="size-4 text-muted-foreground" />;
    case "SERVIDOR":
      return <Server className="size-4 text-muted-foreground" />;
    case "RED":
      return <Network className="size-4 text-muted-foreground" />;
    case "TELEFONIA_IP":
      return <Phone className="size-4 text-muted-foreground" />;
    case "PERIFERICO":
      return <Mouse className="size-4 text-muted-foreground" />;
    default:
      return <Box className="size-4 text-muted-foreground" />;
  }
}

function EquiposContent() {
  const searchParams = useSearchParams();
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showModal, setShowModal] = useState(searchParams.get("nuevo") === "1");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Form state
  const [category, setCategory] = useState<string>("COMPUTADORA");
  const [subcategory, setSubcategory] = useState<string>("Laptop");
  const [name, setName] = useState("");
  const [assetCode, setAssetCode] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [status, setStatus] = useState("OPERATIVO");
  const [location, setLocation] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [assignedEmployeeId, setAssignedEmployeeId] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [warrantyExpiry, setWarrantyExpiry] = useState("");
  const [supplier, setSupplier] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [suppliersList, setSuppliersList] = useState<{ id: number; name: string }[]>([]);
  const [purchaseCost, setPurchaseCost] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [notes, setNotes] = useState("");
  const [specs, setSpecs] = useState<Record<string, string>>({});
  const [isCritical, setIsCritical] = useState(false);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (categoryFilter !== "ALL") params.set("category", categoryFilter);
    if (statusFilter !== "ALL") params.set("status", statusFilter);

    const res = await fetch(`/api/assets?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setAssets(data.assets || []);
    }
    setLoading(false);
  }, [search, categoryFilter, statusFilter]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  useEffect(() => {
    Promise.all([
      fetch("/api/organization/departments").then((r) => r.json()),
      fetch("/api/organization/employees").then((r) => r.json()),
      fetch("/api/suppliers").then((r) => (r.ok ? r.json() : { suppliers: [] })),
    ]).then(([d, e, s]) => {
      setDepartments(d.departments || []);
      setEmployees(e.employees || []);
      setSuppliersList(s.suppliers || []);
    });
  }, []);

  function handleCategoryChange(newCat: string) {
    setCategory(newCat);
    const found = ASSET_CATEGORIES.find((c) => c.value === newCat);
    setSubcategory(found?.subcategories[0] || "");
    setSpecs({});
  }

  function resetForm() {
    setCategory("COMPUTADORA");
    setSubcategory("Laptop");
    setName("");
    setAssetCode("");
    setBrand("");
    setModel("");
    setSerialNumber("");
    setStatus("OPERATIVO");
    setLocation("");
    setDepartmentId("");
    setAssignedEmployeeId("");
    setPurchaseDate("");
    setWarrantyExpiry("");
    setSupplier("");
    setSupplierId("");
    setPurchaseCost("");
    setNotes("");
    setSpecs({});
    setIsCritical(false);
    setFormError("");
  }

  async function handleCreateAsset(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      const res = await fetch("/api/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetCode: assetCode || undefined,
          name,
          category,
          subcategory,
          brand,
          model,
          serialNumber,
          status,
          location,
          departmentId: departmentId ? Number(departmentId) : null,
          assignedEmployeeId: assignedEmployeeId ? Number(assignedEmployeeId) : null,
          purchaseDate: purchaseDate || null,
          warrantyExpiry: warrantyExpiry || null,
          supplier:
            suppliersList.find((s) => String(s.id) === supplierId)?.name || supplier,
          supplierId: supplierId ? Number(supplierId) : null,
          purchaseCost: purchaseCost ? Number(purchaseCost) : null,
          currency,
          notes,
          specs,
          isCritical,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Error al guardar el equipo");
        setSaving(false);
        return;
      }
      toast.success("Equipo registrado correctamente");
      resetForm();
      setShowModal(false);
      setSaving(false);
      loadAssets();
    } catch {
      setFormError("Error de conexión al guardar.");
      setSaving(false);
    }
  }

  function exportToExcel() {
    const rows = assets.map((a) => ({
      Código: a.assetCode,
      Nombre: a.name,
      Categoría: getCategoryLabel(a.category),
      Subcategoría: a.subcategory,
      Marca: a.brand || "",
      Modelo: a.model || "",
      Serial: a.serialNumber || "",
      Estado: getStatusMeta(a.status).label,
      Departamento: a.department?.name || "",
      "Asignado a": a.assignedEmployee?.fullName || "",
      Ubicación: a.location || "",
      "Dirección IP": a.specs?.ipAddress || "",
      "Sistema Operativo": a.specs?.os || "",
      "Vencimiento Garantía": formatDateES(a.warrantyExpiry),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inventario TI");
    XLSX.writeFile(wb, `Inventario_TI_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("Inventario exportado a Excel");
  }

  const currentCatDef = ASSET_CATEGORIES.find((c) => c.value === category);
  const specFields = CATEGORY_SPEC_FIELDS[category] || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventario de Equipos"
        description="Computadoras, servidores, switches, periféricos y telefonía IP registrados."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportToExcel}>
              <Download className="size-3.5" />
              Exportar Excel
            </Button>
            <Button size="sm" onClick={() => setShowModal(true)}>
              <Plus className="size-3.5" />
              Registrar equipo
            </Button>
          </>
        }
      />

      {/* Filter Bar */}
      <Card className="p-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código, nombre, serial, marca, modelo o ubicación..."
              className="pl-9"
            />
          </div>
          <div className="w-full md:w-52">
            <NativeSelect
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">Todas las categorías</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-full md:w-48">
            <NativeSelect
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Todos los estados</option>
              {ASSET_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      </Card>

      {/* Assets Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            Cargando inventario...
          </div>
        ) : assets.length === 0 ? (
          <EmptyState
            icon={Monitor}
            title="Sin equipos para mostrar"
            description="Ajusta los filtros de búsqueda o registra el primer equipo en el inventario."
            className="border-0 rounded-none"
            action={
              <Button size="sm" onClick={() => setShowModal(true)}>
                <Plus className="size-3.5" />
                Registrar equipo
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Equipo / Código</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Marca / Serial</TableHead>
                <TableHead>Responsable / Área</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acción</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assets.map((a) => {
                const st = getStatusMeta(a.status);
                return (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40">
                          <CategoryIcon category={a.category} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {a.monitorEnabled && (
                              <span
                                title={
                                  a.hostState === "UP"
                                    ? "En línea"
                                    : a.hostState === "DOWN"
                                      ? "Sin respuesta (caído)"
                                      : "Pendiente de chequeo"
                                }
                                className={`size-2 rounded-full shrink-0 ${
                                  a.hostState === "UP"
                                    ? "bg-emerald-500"
                                    : a.hostState === "DOWN"
                                      ? "bg-rose-500 animate-pulse"
                                      : "bg-zinc-400"
                                }`}
                              />
                            )}
                            <Link
                              href={`/equipos/${a.id}`}
                              className="font-medium text-foreground hover:underline truncate"
                            >
                              {a.name}
                            </Link>
                            {a.isCritical && (
                              <Badge variant="destructive" className="text-[10px]">
                                Crítico
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground font-mono">
                            {a.assetCode}
                            {a.specs?.ipAddress ? ` · ${a.specs.ipAddress}` : ""}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p className="text-xs font-medium text-foreground">
                        {getCategoryLabel(a.category)}
                      </p>
                      <p className="text-xs text-muted-foreground">{a.subcategory}</p>
                    </TableCell>
                    <TableCell>
                      <p className="text-xs text-foreground">
                        {[a.brand, a.model].filter(Boolean).join(" ") || "—"}
                      </p>
                      <p className="text-xs text-muted-foreground font-mono">
                        {a.serialNumber || "Sin S/N"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="text-xs text-foreground">
                        {a.assignedEmployee?.fullName || "Sin asignar"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {a.department?.name || a.location || "—"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${st.color}`}
                      >
                        {st.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="xs" asChild>
                        <Link href={`/equipos/${a.id}`}>
                          Ficha
                          <ArrowUpRight className="size-3.5" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Create Asset Dialog */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Registrar nuevo equipo</DialogTitle>
            <DialogDescription>
              El formulario adapta automáticamente sus campos técnicos según la categoría elegida.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateAsset} className="space-y-6 pt-2">
            {formError && (
              <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">
                {formError}
              </div>
            )}

            {/* 1. Identificación */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                1. Identificación del equipo
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Categoría *</Label>
                  <NativeSelect
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                  >
                    {ASSET_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Subcategoría *</Label>
                  <NativeSelect
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value)}
                  >
                    {(currentCatDef?.subcategories || []).map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Nombre descriptivo *</Label>
                  <Input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Laptop Dell Contabilidad / Switch Rack Piso 1"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Código interno (opcional)</Label>
                  <Input
                    value={assetCode}
                    onChange={(e) => setAssetCode(e.target.value)}
                    placeholder={`Automático (${currentCatDef?.prefix || "IT"}-001)`}
                    className="font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Estado</Label>
                  <NativeSelect
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    {ASSET_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Marca</Label>
                  <Input
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="Ej: Dell, HP, Lenovo, Ubiquiti"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Modelo</Label>
                  <Input
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Ej: Latitude 5440 / SIP-T33G"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Número de Serial (S/N)</Label>
                  <Input
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    placeholder="Etiqueta trasera o Service Tag"
                    className="font-mono"
                  />
                </div>
              </div>
            </div>

            {/* 2. Especificaciones dinámicas */}
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="size-4 text-muted-foreground" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  2. Especificaciones técnicas ({getCategoryLabel(category)})
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {specFields.map((f) => (
                  <div key={f.key} className="space-y-1">
                    <Label>{f.label}</Label>
                    <Input
                      value={specs[f.key] || ""}
                      onChange={(e) =>
                        setSpecs((prev) => ({ ...prev, [f.key]: e.target.value }))
                      }
                      placeholder={f.placeholder}
                    />
                    <p className="text-[11px] text-muted-foreground">{f.help}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Ubicación y garantía */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                3. Ubicación, responsable y garantía
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Departamento / Área</Label>
                  <NativeSelect
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                  >
                    <option value="">Sin departamento</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Empleado asignado</Label>
                  <NativeSelect
                    value={assignedEmployeeId}
                    onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  >
                    <option value="">Sin asignar (Almacén / Uso común)</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName}
                        {emp.department ? ` (${emp.department.name})` : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Ubicación física</Label>
                  <Input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Ej: Piso 2 - Escritorio 4 / Rack U2"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Proveedor</Label>
                  <NativeSelect
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                  >
                    <option value="">-- Sin proveedor / Otro --</option>
                    {suppliersList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Fecha de compra</Label>
                  <Input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Vencimiento de garantía</Label>
                  <Input
                    type="date"
                    value={warrantyExpiry}
                    onChange={(e) => setWarrantyExpiry(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Costo de compra</Label>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      step="0.01"
                      value={purchaseCost}
                      onChange={(e) => setPurchaseCost(e.target.value)}
                      placeholder="0.00"
                      className="flex-1"
                    />
                    <div className="w-24 shrink-0">
                      <NativeSelect
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                      >
                        <option value="USD">USD</option>
                        <option value="Bs">Bs</option>
                      </NativeSelect>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 sm:mt-5">
                  <div className="space-y-0.5 pr-2">
                    <Label>Equipo crítico 24/7</Label>
                    <p className="text-[11px] text-muted-foreground">
                      Prioridad máxima en alertas de red
                    </p>
                  </div>
                  <Switch checked={isCritical} onCheckedChange={setIsCritical} />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Observaciones</Label>
                  <Textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Accesorios incluidos, detalles de configuración..."
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowModal(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando..." : "Guardar equipo"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function EquiposPage() {
  return (
    <Suspense fallback={<PageLoadingSkeleton cards={0} />}>
      <EquiposContent />
    </Suspense>
  );
}
