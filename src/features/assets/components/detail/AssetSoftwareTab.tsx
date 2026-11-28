"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, ArrowUpRight } from "lucide-react";
import { formatDateES } from "@shared/constants";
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
import { TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AssetDetail, AssetLicenseOption } from "../../types";

export interface AssetSoftwareTabProps {
  asset: AssetDetail;
  allLicenses: AssetLicenseOption[];
  onUpdated: () => Promise<void> | void;
}

export function AssetSoftwareTab({
  asset,
  allLicenses,
  onUpdated,
}: AssetSoftwareTabProps) {
  const [assignLicId, setAssignLicId] = useState("");
  const [swName, setSwName] = useState("");
  const [swVersion, setSwVersion] = useState("");
  const [swLicenseType, setSwLicenseType] = useState("Suscripción");
  const [swLicenseKey, setSwLicenseKey] = useState("");
  const [swExpiry, setSwExpiry] = useState("");

  async function handleAssignCentralLicense(e: React.FormEvent) {
    e.preventDefault();
    if (!assignLicId) return;
    const res = await fetch(`/api/licenses/${assignLicId}/seats`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetId: asset.id }),
    });
    if (res.ok) {
      toast.success("Puesto de licencia asignado");
      setAssignLicId("");
      await onUpdated();
    } else {
      const d = await res.json();
      toast.error(d.error || "No se pudo asignar la licencia.");
    }
  }

  async function handleAddSoftware(e: React.FormEvent) {
    e.preventDefault();
    if (!swName.trim()) return;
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
      await onUpdated();
    }
  }

  async function handleDeleteSoftware(softwareId: number) {
    const res = await fetch(
      `/api/assets/${asset.id}/software?softwareId=${softwareId}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "No se pudo retirar el software.");
      return;
    }
    toast.success("Software retirado de la ficha");
    await onUpdated();
  }

  return (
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
  );
}
