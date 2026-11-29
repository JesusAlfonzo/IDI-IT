"use client";

import React, { useEffect, useRef, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Plus, Search, Download, Monitor, RotateCcw } from "lucide-react";
import { ASSET_CATEGORIES, ASSET_STATUSES, getCategoryLabel, getStatusMeta, formatDateES } from "@shared/constants";
import type { PaginationMeta } from "@/shared/schemas/pagination";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { NativeSelect } from "@/components/ui/native-select";
import { AssetsTable } from "@/features/assets/components/AssetsTable";
import { AssetCreateDialog } from "@/features/assets/components/AssetCreateDialog";
import { BulkImportDialog } from "@/features/import/components/BulkImportDialog";
import type { AssetRow, DepartmentOption, EmployeeOption, SupplierOption } from "@/features/assets/types";

function EquiposContent() {
  const searchParams = useSearchParams();
  const openFromQuery = searchParams.get("nuevo") === "1" || searchParams.get("new") === "1";
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [suppliersList, setSuppliersList] = useState<SupplierOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [showModal, setShowModal] = useState(openFromQuery);

  useEffect(() => {
    if (openFromQuery) setShowModal(true);
  }, [openFromQuery]);

  const activeFilters =
    (search.trim() ? 1 : 0) +
    (categoryFilter !== "ALL" ? 1 : 0) +
    (statusFilter !== "ALL" ? 1 : 0);

  const resetFilters = useCallback(() => {
    setSearch("");
    setCategoryFilter("ALL");
    setStatusFilter("ALL");
    setPage(1);
  }, []);

  const buildFilterParams = useCallback(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (categoryFilter !== "ALL") params.set("category", categoryFilter);
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    return params;
  }, [search, categoryFilter, statusFilter]);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    const params = buildFilterParams();
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));

    const res = await fetch(`/api/assets?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      const rows: AssetRow[] = data.assets || [];
      setAssets(rows);
      setPagination(
        data.pagination || { page, pageSize, total: rows.length, totalPages: 1 }
      );
    }
    setLoading(false);
  }, [buildFilterParams, page, pageSize]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const catalogsLoaded = useRef(false);

  useEffect(() => {
    if (!showModal || catalogsLoaded.current) return;
    catalogsLoaded.current = true;
    Promise.all([
      fetch("/api/organization/departments").then((r) => (r.ok ? r.json() : { departments: [] })),
      fetch("/api/organization/employees").then((r) => (r.ok ? r.json() : { employees: [] })),
      fetch("/api/suppliers").then((r) => (r.ok ? r.json() : { suppliers: [] })),
    ])
      .then(([d, e, s]) => {
        setDepartments(d.departments || []);
        setEmployees(e.employees || []);
        setSuppliersList(s.suppliers || []);
      })
      .catch(() => { catalogsLoaded.current = false; });
  }, [showModal]);

  async function exportToExcel() {
    const params = buildFilterParams();
    const res = await fetch(`/api/assets?${params.toString()}`);
    if (!res.ok) {
      toast.error("No se pudo exportar el inventario");
      return;
    }
    const [XLSX, data] = await Promise.all([import("xlsx"), res.json()]);
    const allAssets: AssetRow[] = data.assets || [];
    const rows = allAssets.map((a) => ({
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

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Monitor}
        title="Inventario de Equipos"
        description="Computadoras, servidores, switches, periféricos y telefonía IP registrados."
        actions={
          <>
            <BulkImportDialog entity="assets" onSuccess={loadAssets} />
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
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full md:flex-1 min-w-[220px]">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Buscar por código, nombre, serial, marca, modelo o ubicación..."
              className="pl-9"
            />
          </div>
          <div className="w-full sm:w-52">
            <NativeSelect
              value={categoryFilter}
              onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
            >
              <option value="ALL">Todas las categorías</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-full sm:w-44">
            <NativeSelect
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            >
              <option value="ALL">Todos los estados</option>
              {ASSET_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </NativeSelect>
          </div>
          {activeFilters > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3.5" />
              Limpiar
              <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px]">
                {activeFilters}
              </Badge>
            </Button>
          )}
        </div>
      </Card>

      {/* Assets Table */}
      <Card className="overflow-hidden">
        <AssetsTable
          assets={assets}
          loading={loading}
          onCreateClick={() => setShowModal(true)}
          activeFilters={activeFilters}
          onResetFilters={resetFilters}
        />
        {!loading && assets.length > 0 && (
          <PaginationBar
            page={pagination.page}
            pageSize={pagination.pageSize}
            total={pagination.total}
            totalPages={pagination.totalPages}
            itemLabel="equipos"
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
          />
        )}
      </Card>

      <AssetCreateDialog
        open={showModal}
        onOpenChange={setShowModal}
        departments={departments}
        employees={employees}
        suppliers={suppliersList}
        onCreated={loadAssets}
      />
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
