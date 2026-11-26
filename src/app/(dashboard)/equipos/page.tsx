"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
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
  X,
  HelpCircle,
  ExternalLink,
} from "lucide-react";
import {
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  CATEGORY_SPEC_FIELDS,
  getCategoryLabel,
  getStatusMeta,
  formatDateES,
} from "@/lib/constants";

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
      return <Monitor className="w-4 h-4 text-blue-600" />;
    case "SERVIDOR":
      return <Server className="w-4 h-4 text-indigo-600" />;
    case "RED":
      return <Network className="w-4 h-4 text-cyan-600" />;
    case "TELEFONIA_IP":
      return <Phone className="w-4 h-4 text-emerald-600" />;
    case "PERIFERICO":
      return <Mouse className="w-4 h-4 text-amber-600" />;
    default:
      return <Box className="w-4 h-4 text-slate-600" />;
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
  const [purchaseCost, setPurchaseCost] = useState("");
  const [notes, setNotes] = useState("");
  const [specs, setSpecs] = useState<Record<string, string>>({});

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
    ]).then(([d, e]) => {
      setDepartments(d.departments || []);
      setEmployees(e.employees || []);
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
    setPurchaseCost("");
    setNotes("");
    setSpecs({});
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
          supplier,
          purchaseCost: purchaseCost ? Number(purchaseCost) : null,
          notes,
          specs,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Error al guardar el equipo");
        setSaving(false);
        return;
      }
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
  }

  const currentCatDef = ASSET_CATEGORIES.find((c) => c.value === category);
  const specFields = CATEGORY_SPEC_FIELDS[category] || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventario de Equipos TI</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Computadoras, servidores, redes, periféricos, telefonía IP y software.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportToExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar Excel
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Registrar Equipo
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código, nombre, serial, marca, modelo o ubicación..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">Todas las categorías</option>
          {ASSET_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">Todos los estados</option>
          {ASSET_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase">
              <tr>
                <th className="px-4 py-3">Código / Equipo</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3">Marca / Serial</th>
                <th className="px-4 py-3">Responsable / Área</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Cargando inventario...
                  </td>
                </tr>
              ) : assets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No se encontraron equipos con esos filtros.
                  </td>
                </tr>
              ) : (
                assets.map((a) => {
                  const st = getStatusMeta(a.status);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-lg bg-slate-100 shrink-0">
                            <CategoryIcon category={a.category} />
                          </div>
                          <div>
                            <Link
                              href={`/equipos/${a.id}`}
                              className="font-semibold text-slate-900 hover:text-blue-600"
                            >
                              {a.name}
                            </Link>
                            <p className="text-xs text-slate-500 font-mono">
                              {a.assetCode}
                              {a.specs?.ipAddress ? ` · IP: ${a.specs.ipAddress}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-700">
                          {getCategoryLabel(a.category)}
                        </span>
                        <p className="text-xs text-slate-500">{a.subcategory}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-slate-800">
                          {[a.brand, a.model].filter(Boolean).join(" ") || "—"}
                        </span>
                        <p className="text-xs text-slate-500 font-mono">
                          S/N: {a.serialNumber || "Sin serial"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-slate-800">
                          {a.assignedEmployee?.fullName || "Sin asignar"}
                        </span>
                        <p className="text-xs text-slate-500">
                          {a.department?.name || a.location || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${st.color}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/equipos/${a.id}`}
                          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-medium text-xs"
                        >
                          Ver / QR
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Asset Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between z-10">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Registrar Nuevo Equipo TI
                </h2>
                <p className="text-xs text-slate-500">
                  El formulario se adapta automáticamente a la categoría que elijas.
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAsset} className="p-6 space-y-6">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                  {formError}
                </div>
              )}

              {/* Datos básicos */}
              <div>
                <h3 className="text-sm font-semibold text-slate-800 mb-3">
                  1. Identificación del Equipo
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Categoría *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      {ASSET_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tipo / Subcategoría *
                    </label>
                    <select
                      value={subcategory}
                      onChange={(e) => setSubcategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      {(currentCatDef?.subcategories || []).map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nombre descriptivo del equipo *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ej: Laptop Dell Contabilidad / Switch Rack Piso 1 / Ratón Logitech"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Código interno (opcional, se genera automático)
                    </label>
                    <input
                      type="text"
                      value={assetCode}
                      onChange={(e) => setAssetCode(e.target.value)}
                      placeholder={`Ej: ${currentCatDef?.prefix || "IT"}-001`}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Estado
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      {ASSET_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Marca
                    </label>
                    <input
                      type="text"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      placeholder="Ej: Dell, HP, Lenovo, Ubiquiti, Yealink, Logitech"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Modelo
                    </label>
                    <input
                      type="text"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="Ej: Latitude 5440 / SIP-T33G"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Número de Serial (S/N)
                    </label>
                    <input
                      type="text"
                      value={serialNumber}
                      onChange={(e) => setSerialNumber(e.target.value)}
                      placeholder="Busca la etiqueta trasera o debajo del equipo (S/N o Service Tag)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Especificaciones técnicas dinámicas */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="flex items-center gap-2 mb-3">
                  <HelpCircle className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-semibold text-slate-800">
                    2. Especificaciones Técnicas ({getCategoryLabel(category)})
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {specFields.map((f) => (
                    <div key={f.key}>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {f.label}
                      </label>
                      <input
                        type="text"
                        value={specs[f.key] || ""}
                        onChange={(e) =>
                          setSpecs((prev) => ({ ...prev, [f.key]: e.target.value }))
                        }
                        placeholder={f.placeholder}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">{f.help}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Ubicación, asignación y garantía */}
              <div>
                <h3 className="text-sm font-semibold text-slate-800 mb-3">
                  3. Ubicación, Responsable y Garantía
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Departamento / Área
                    </label>
                    <select
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value="">Sin departamento</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Empleado Asignado
                    </label>
                    <select
                      value={assignedEmployeeId}
                      onChange={(e) => setAssignedEmployeeId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value="">Sin asignar (Almacén / Uso común)</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.fullName}
                          {emp.department ? ` (${emp.department.name})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Ubicación física
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Ej: Piso 2 - Escritorio 4 / Rack Principal U2"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Proveedor
                    </label>
                    <input
                      type="text"
                      value={supplier}
                      onChange={(e) => setSupplier(e.target.value)}
                      placeholder="Nombre de la tienda o proveedor"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Fecha de Compra
                    </label>
                    <input
                      type="date"
                      value={purchaseDate}
                      onChange={(e) => setPurchaseDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Vencimiento de Garantía (genera alertas)
                    </label>
                    <input
                      type="date"
                      value={warrantyExpiry}
                      onChange={(e) => setWarrantyExpiry(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Costo de Compra (Opcional)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={purchaseCost}
                      onChange={(e) => setPurchaseCost(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Observaciones / Notas
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Accesorios incluidos, detalles de configuración, etc."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? "Guardando..." : "Guardar Equipo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function EquiposPage() {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Cargando inventario...</div>}>
      <EquiposContent />
    </Suspense>
  );
}
