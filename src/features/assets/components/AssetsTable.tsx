"use client";

import React from "react";
import Link from "next/link";
import { Plus, Monitor, ArrowUpRight, RotateCcw } from "lucide-react";
import { getCategoryLabel, getStatusMeta } from "@shared/constants";
import { EmptyState } from "@/components/shared/empty-state";
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CategoryIcon } from "./CategoryIcon";
import type { AssetRow } from "../types";

export interface AssetsTableProps {
  assets: AssetRow[];
  loading: boolean;
  onCreateClick: () => void;
  activeFilters?: number;
  onResetFilters?: () => void;
}

export function AssetsTable({
  assets,
  loading,
  onCreateClick,
  activeFilters = 0,
  onResetFilters,
}: AssetsTableProps) {
  if (loading) {
    return (
      <div className="p-4">
        <TableLoadingSkeleton columns={7} rows={6} />
      </div>
    );
  }

  if (assets.length === 0) {
    return (
      <EmptyState
        icon={Monitor}
        title="Sin equipos para mostrar"
        description={
          activeFilters > 0
            ? "Ningún equipo coincide con los filtros actuales. Limpia la búsqueda o intenta con otros criterios."
            : "Ajusta los filtros de búsqueda o registra el primer equipo en el inventario."
        }
        className="border-0 rounded-none"
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            {activeFilters > 0 && onResetFilters && (
              <Button variant="outline" size="sm" onClick={onResetFilters}>
                <RotateCcw className="size-3.5" />
                Limpiar filtros ({activeFilters})
              </Button>
            )}
            <Button size="sm" onClick={onCreateClick}>
              <Plus className="size-3.5" />
              Registrar equipo
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="min-w-[220px]">Equipo / Código</TableHead>
            <TableHead className="min-w-[140px]">Categoría</TableHead>
            <TableHead className="min-w-[150px]">Marca / Serial</TableHead>
            <TableHead className="min-w-[140px]">Ubicación / Red</TableHead>
            <TableHead className="min-w-[160px]">Responsable / Área</TableHead>
            <TableHead className="min-w-[120px]">Estado</TableHead>
            <TableHead className="text-right min-w-[90px]">Acción</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {assets.map((a) => {
            const st = getStatusMeta(a.status);
            return (
              <TableRow
                key={a.id}
                className="group hover:bg-muted/40 transition-colors"
              >
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 group-hover:border-primary/30 transition-colors">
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
                  <p className="text-xs text-foreground truncate max-w-[180px]">
                    {a.location || "—"}
                  </p>
                  <p className="text-xs text-muted-foreground font-mono">
                    {a.specs?.ipAddress || "Sin IP"}
                  </p>
                </TableCell>
                <TableCell>
                  <p className="text-xs text-foreground">
                    {a.assignedEmployee?.fullName || "Sin asignar"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {a.department?.name || "—"}
                  </p>
                </TableCell>
                <TableCell>
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${st.color}`}
                  >
                    {st.label}
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="xs"
                    className="group-hover:bg-background"
                    asChild
                  >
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
    </div>
  );
}
