"use client";

import React, { useRef, useState } from "react";
import { toast } from "sonner";
import {
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type BulkImportEntity = "assets" | "employees" | "stock";

interface ImportRowError {
  row: number;
  field?: string;
  message: string;
}

interface PreviewResponse {
  validCount: number;
  errors: ImportRowError[];
  previewSample: Record<string, unknown>[];
}

const ENTITY_META: Record<
  BulkImportEntity,
  {
    title: string;
    sheetName: string;
    fileName: string;
    columns: { key: string; label: string }[];
    sampleRows: Record<string, unknown>[];
  }
> = {
  assets: {
    title: "Equipos Tecnológicos",
    sheetName: "Plantilla Equipos",
    fileName: "Plantilla_Importar_Equipos_TI.xlsx",
    columns: [
      { key: "name", label: "Nombre" },
      { key: "assetCode", label: "Código" },
      { key: "category", label: "Categoría" },
      { key: "brand", label: "Marca" },
      { key: "model", label: "Modelo" },
      { key: "serialNumber", label: "Serie" },
      { key: "department", label: "Departamento" },
    ],
    sampleRows: [
      {
        nombre: "Laptop Dell Latitude 5440",
        codigo: "",
        categoria: "COMPUTADORA",
        subcategoria: "Laptop",
        marca: "Dell",
        modelo: "Latitude 5440",
        serie: "DL5440-001",
        estado: "OPERATIVO",
        ubicacion: "Piso 2 - Sistemas",
        departamento: "Tecnología",
        proveedor: "TecnoGlobal S.A.",
        costo: 950,
        moneda: "USD",
        ip: "192.168.10.45",
      },
      {
        nombre: "Switch Core Gigabit 24P",
        codigo: "RED-0105",
        categoria: "RED",
        subcategoria: "Switch",
        marca: "Ubiquiti",
        modelo: "USW-Pro-24",
        serie: "UBNT-24P-99",
        estado: "OPERATIVO",
        ubicacion: "Rack Principal",
        departamento: "Infraestructura",
        proveedor: "Redes Corp",
        costo: 420,
        moneda: "USD",
        ip: "192.168.10.2",
      },
    ],
  },
  employees: {
    title: "Personal y Colaboradores",
    sheetName: "Plantilla Personal",
    fileName: "Plantilla_Importar_Personal.xlsx",
    columns: [
      { key: "fullName", label: "Nombre completo" },
      { key: "position", label: "Cargo" },
      { key: "email", label: "Correo" },
      { key: "phone", label: "Teléfono" },
      { key: "department", label: "Departamento" },
      { key: "location", label: "Ubicación" },
    ],
    sampleRows: [
      {
        nombre: "María Fernanda Gómez",
        cargo: "Analista Contable",
        correo: "mgomez@empresa.com",
        telefono: "+591 70012345",
        departamento: "Contabilidad",
        ubicacion: "Piso 3 - Administración",
      },
      {
        nombre: "Carlos Andrés Rojas",
        cargo: "Coordinador Logístico",
        correo: "crojas@empresa.com",
        telefono: "+591 70054321",
        departamento: "Operaciones",
        ubicacion: "Planta Baja",
      },
    ],
  },
  stock: {
    title: "Repuestos y Consumibles",
    sheetName: "Plantilla Stock",
    fileName: "Plantilla_Importar_Stock_TI.xlsx",
    columns: [
      { key: "name", label: "Artículo" },
      { key: "sku", label: "SKU" },
      { key: "category", label: "Categoría" },
      { key: "initialQuantity", label: "Cant. inicial" },
      { key: "minStock", label: "Mínimo" },
      { key: "warehouse", label: "Almacén" },
    ],
    sampleRows: [
      {
        nombre: "Memoria RAM DDR4 16GB 3200MHz",
        sku: "",
        categoria: "MEMORIA",
        unidad: "unidad",
        minimo: 3,
        costo: 42,
        moneda: "USD",
        cantidadInicial: 10,
        almacen: "Almacén Principal TI",
      },
      {
        nombre: "Patch Cord Cat6A 2m Azul",
        sku: "STK-CAB-0090",
        categoria: "CABLE",
        unidad: "unidad",
        minimo: 10,
        costo: 4.5,
        moneda: "USD",
        cantidadInicial: 25,
        almacen: "Almacén Principal TI",
      },
    ],
  },
};

export interface BulkImportDialogProps {
  entity: BulkImportEntity;
  onSuccess: () => void;
}

export function BulkImportDialog({ entity, onSuccess }: BulkImportDialogProps) {
  const meta = ENTITY_META[entity];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<Record<string, unknown>[]>([]);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);

  function resetState() {
    setFileName(null);
    setParsedRows([]);
    setPreview(null);
    setLoadingPreview(false);
    setCommitting(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      resetState();
    }
  }

  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.json_to_sheet(meta.sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, meta.sheetName);
    XLSX.writeFile(wb, meta.fileName);
    toast.success("Plantilla Excel descargada");
  }

  async function processFile(file: File) {
    setFileName(file.name);
    setPreview(null);
    setLoadingPreview(true);

    try {
      const [XLSX, buffer] = await Promise.all([
        import("xlsx"),
        file.arrayBuffer(),
      ]);
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        toast.error("El archivo no contiene hojas válidas.");
        setLoadingPreview(false);
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });

      const nonEmptyRows = rawJson.filter((row) =>
        Object.values(row).some(
          (val) => val !== null && val !== undefined && String(val).trim() !== ""
        )
      );

      if (nonEmptyRows.length === 0) {
        toast.error("El archivo no contiene filas con datos.");
        setParsedRows([]);
        setLoadingPreview(false);
        return;
      }

      setParsedRows(nonEmptyRows);

      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity,
          mode: "preview",
          rows: nonEmptyRows,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "No se pudo validar el archivo.");
        setParsedRows([]);
        setLoadingPreview(false);
        return;
      }

      setPreview(data as PreviewResponse);
    } catch {
      toast.error("Error al leer el archivo Excel/CSV.");
      setParsedRows([]);
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleCommit() {
    if (!preview || preview.validCount === 0 || parsedRows.length === 0) return;
    setCommitting(true);

    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity,
          mode: "commit",
          rows: parsedRows,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "No se pudo completar la importación.");
        return;
      }

      toast.success(
        `Importación completada: ${data.createdCount} registro(s) creado(s)` +
          (data.skippedCount > 0 ? ` (${data.skippedCount} omitidos)` : "")
      );
      handleOpenChange(false);
      onSuccess();
    } catch {
      toast.error("Error de red durante la importación masiva.");
    } finally {
      setCommitting(false);
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Upload className="size-3.5" />
        Importar Excel
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="size-4 text-emerald-600 dark:text-emerald-400" />
              Importar {meta.title} (Excel / CSV)
            </DialogTitle>
            <DialogDescription>
              Sube un archivo .xlsx, .xls o .csv (máximo 500 filas por lote). Los departamentos,
              proveedores y almacenes nuevos se crearán automáticamente.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3.5 py-2.5">
              <p className="text-xs text-muted-foreground">
                ¿Primera vez importando? Descarga el formato guía con columnas en español.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={downloadTemplate}
              >
                <Download className="size-3.5" />
                Descargar plantilla .xlsx
              </Button>
            </div>

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) processFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                dragging
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50 hover:bg-muted/30"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) processFile(f);
                }}
              />
              <Upload className="mx-auto size-7 text-muted-foreground mb-2" />
              {fileName ? (
                <div className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                  <span>{fileName}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      resetState();
                    }}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    title="Quitar archivo"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-xs font-medium text-foreground">
                    Haz clic para seleccionar o arrastra tu archivo Excel / CSV aquí
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Formatos admitidos: .xlsx, .xls, .csv · Hasta 500 registros
                  </p>
                </>
              )}
            </div>

            {loadingPreview && (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Analizando y validando filas del archivo...
              </div>
            )}

            {preview && !loadingPreview && (
              <div className="space-y-3">
                {/* Summary badges */}
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="secondary"
                    className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1"
                  >
                    <CheckCircle2 className="size-3.5" />
                    {preview.validCount} filas válidas
                  </Badge>
                  <Badge
                    variant="secondary"
                    className={
                      preview.errors.length > 0
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 gap-1"
                        : "gap-1"
                    }
                  >
                    <AlertTriangle className="size-3.5" />
                    {preview.errors.length} filas con errores
                  </Badge>
                </div>

                {/* Scrollable error list */}
                {preview.errors.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-1.5">
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                      Detalle de observaciones ({preview.errors.length}):
                    </p>
                    <ul className="max-h-32 overflow-y-auto space-y-1 text-xs text-muted-foreground pr-1">
                      {preview.errors.map((err, i) => (
                        <li key={`${err.row}-${i}`} className="font-mono text-[11px]">
                          <span className="font-semibold text-foreground">
                            {err.row > 0 ? `Fila ${err.row}` : "Archivo"}
                            {err.field ? ` (${err.field})` : ""}:
                          </span>{" "}
                          {err.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Sample preview table */}
                {preview.previewSample.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      Vista previa (primeros {preview.previewSample.length} registros válidos):
                    </p>
                    <div className="rounded-lg border border-border overflow-x-auto max-h-56">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {meta.columns.map((col) => (
                              <TableHead key={col.key} className="text-xs whitespace-nowrap">
                                {col.label}
                              </TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {preview.previewSample.map((row, idx) => (
                            <TableRow key={idx}>
                              {meta.columns.map((col) => {
                                const val = row[col.key];
                                return (
                                  <TableCell
                                    key={col.key}
                                    className="text-xs py-1.5 whitespace-nowrap"
                                  >
                                    {val !== null && val !== undefined && String(val) !== "" ? (
                                      String(val)
                                    ) : (
                                      <span className="text-muted-foreground italic">Auto / —</span>
                                    )}
                                  </TableCell>
                                );
                              })}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={committing}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!preview || preview.validCount === 0 || committing || loadingPreview}
              onClick={handleCommit}
            >
              {committing ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Importando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-3.5" />
                  Importar {preview?.validCount ?? 0} registros válidos
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
