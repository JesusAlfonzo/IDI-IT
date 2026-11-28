"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { HelpCircle } from "lucide-react";
import {
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  CATEGORY_SPEC_FIELDS,
  getCategoryLabel,
} from "@shared/constants";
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
import type {
  DepartmentOption,
  EmployeeOption,
  SupplierOption,
} from "../types";

export interface AssetCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  departments: DepartmentOption[];
  employees: EmployeeOption[];
  suppliers: SupplierOption[];
  onCreated: () => void;
}

export function AssetCreateDialog({
  open,
  onOpenChange,
  departments,
  employees,
  suppliers,
  onCreated,
}: AssetCreateDialogProps) {
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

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
  const [purchaseCost, setPurchaseCost] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [notes, setNotes] = useState("");
  const [specs, setSpecs] = useState<Record<string, string>>({});
  const [isCritical, setIsCritical] = useState(false);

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
    setCurrency("USD");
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
            suppliers.find((s) => String(s.id) === supplierId)?.name || supplier,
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
      onOpenChange(false);
      setSaving(false);
      onCreated();
    } catch {
      setFormError("Error de conexión al guardar.");
      setSaving(false);
    }
  }

  const currentCatDef = ASSET_CATEGORIES.find((c) => c.value === category);
  const specFields = CATEGORY_SPEC_FIELDS[category] || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
                  {suppliers.map((s) => (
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
              onClick={() => onOpenChange(false)}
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
  );
}
