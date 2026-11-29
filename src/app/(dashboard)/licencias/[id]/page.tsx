"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Eye, RefreshCw, Plus, Trash2, Unlock } from "lucide-react";
import { formatDateES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface SeatRow {
  id: number;
  assignedAt: string;
  releasedAt: string | null;
  notes: string | null;
  asset: { id: number; assetCode: string; name: string } | null;
  employee: { id: number; fullName: string; position: string | null } | null;
}

interface LicenseDetail {
  id: number;
  name: string;
  vendor: string | null;
  licenseType: string;
  seatsTotal: number;
  seatsUsed: number;
  seatsAvailable: number;
  overused: boolean;
  hasKey: boolean;
  accountEmail: string | null;
  expiryDate: string | null;
  cost: string | null;
  currency: string;
  billingCycle: string;
  supplier: { id: number; name: string } | null;
  seats: SeatRow[];
}

export default function LicenciaDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const [lic, setLic] = useState<LicenseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [assets, setAssets] = useState<
    { id: number; assetCode: string; name: string }[]
  >([]);
  const [employees, setEmployees] = useState<
    { id: number; fullName: string }[]
  >([]);
  const [assetId, setAssetId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [unlockPw, setUnlockPw] = useState("");
  const [needUnlock, setNeedUnlock] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/licenses/${params.id}`);
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setLic(d.license);
      } else {
        setErrorMsg(d.error || "Licencia no encontrada.");
      }
    } catch {
      setErrorMsg("No se pudo conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
    fetch("/api/assets?compact=1")
      .then((r) => (r.ok ? r.json() : { assets: [] }))
      .then((d) => setAssets(d.assets || []))
      .catch(() => {});
    fetch("/api/organization/employees")
      .then((r) => (r.ok ? r.json() : { employees: [] }))
      .then((d) => setEmployees(d.employees || []))
      .catch(() => {});
  }, [load]);

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!lic) return;
    const res = await fetch(`/api/licenses/${lic.id}/seats`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assetId: assetId ? Number(assetId) : null,
        employeeId: employeeId ? Number(employeeId) : null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      if (d.overuseBlocked) {
        const force = await confirm({
          title: "Sin puestos libres disponibles",
          description: `${d.error} ¿Deseas asignar este puesto en exceso de todos modos?`,
          confirmText: "Asignar en exceso",
        });
        if (force) {
          await fetch(`/api/licenses/${lic.id}/seats`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              assetId: assetId ? Number(assetId) : null,
              employeeId: employeeId ? Number(employeeId) : null,
              allowOveruse: true,
            }),
          });
          toast.success("Puesto asignado en exceso");
        } else {
          return;
        }
      } else {
        toast.error(d.error || "No se pudo asignar el puesto.");
        return;
      }
    } else {
      toast.success("Puesto asignado");
    }
    setAssetId("");
    setEmployeeId("");
    load();
  }

  async function handleRelease(seatId: number) {
    if (!lic) return;
    const res = await fetch(`/api/licenses/${lic.id}/seats`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seatId }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "No se pudo liberar el puesto.");
      return;
    }
    toast.success("Puesto liberado");
    load();
  }

  async function handleRenew() {
    if (!lic) return;
    const ok = await confirm({
      title: "Registrar renovación de licencia",
      description:
        "¿Deseas avanzar la fecha de vencimiento un ciclo completo?",
      confirmText: "Avanzar ciclo",
    });
    if (!ok) return;
    const res = await fetch(`/api/licenses/${lic.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "renew" }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "No se pudo renovar la licencia.");
      return;
    }
    toast.success("Ciclo de renovación actualizado");
    load();
  }

  async function handleRevealKey() {
    if (!lic) return;
    const res = await fetch(`/api/licenses/${lic.id}/key`);
    if (res.status === 423) {
      setNeedUnlock(true);
      return;
    }
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setRevealedKey(d.licenseKey);
      setTimeout(() => setRevealedKey(null), 30_000);
    } else {
      toast.error(d.error || "No se pudo revelar la clave de licencia.");
    }
  }

  async function handleUnlockAndReveal(e: React.FormEvent) {
    e.preventDefault();
    const u = await fetch("/api/vault/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: unlockPw }),
    });
    if (u.ok) {
      setNeedUnlock(false);
      setUnlockPw("");
      window.dispatchEvent(new Event("vault-state-change"));
      handleRevealKey();
    } else {
      toast.error("Contraseña incorrecta.");
    }
  }

  async function handleDelete() {
    if (!lic) return;
    const ok = await confirm({
      title: "Eliminar licencia",
      description: `¿Deseas eliminar "${lic.name}" y liberar sus puestos?`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const r = await fetch(`/api/licenses/${lic.id}`, { method: "DELETE" });
    if (r.ok) {
      toast.success("Licencia eliminada");
      router.push("/licencias");
    }
  }

  if (loading) return <PageLoadingSkeleton cards={0} />;
  if (!lic)
    return (
      <Card className="p-6 text-sm text-destructive">
        {errorMsg || "Licencia no encontrada."}
      </Card>
    );
  const activeSeats = lic.seats.filter((s) => !s.releasedAt);

  return (
    <div className="space-y-6">
      <PageHeader
        backHref="/licencias"
        backLabel="Volver a licencias"
        title={lic.name}
        description={`${lic.seatsUsed}/${lic.seatsTotal} puestos en uso · Vence: ${formatDateES(
          lic.expiryDate
        )}`}
        actions={
          <>
            <Button size="sm" onClick={handleRenew}>
              <RefreshCw className="size-3.5" />
              Renové (avanzar ciclo)
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={handleDelete}
              className="text-destructive hover:text-destructive"
              title="Eliminar licencia"
            >
              <Trash2 className="size-4" />
            </Button>
          </>
        }
      />

      {/* Encrypted Product Key */}
      {lic.hasKey && (
        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs text-muted-foreground block">
              Clave de producto (cifrada en Bóveda)
            </span>
            <span className="font-mono text-sm font-medium text-foreground">
              {revealedKey || "••••-••••-••••-••••"}
            </span>
          </div>
          {!revealedKey && (
            <Button variant="outline" size="xs" onClick={handleRevealKey}>
              <Eye className="size-3.5" />
              Revelar por 30 s
            </Button>
          )}
        </Card>
      )}

      {/* Assign Seat */}
      <Card>
        <CardHeader>
          <CardTitle>Asignar puesto</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleAssign}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <NativeSelect
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
            >
              <option value="">-- Equipo (opcional) --</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              <option value="">-- Empleado (opcional) --</option>
              {employees.map((em) => (
                <option key={em.id} value={em.id}>
                  {em.fullName}
                </option>
              ))}
            </NativeSelect>
            <Button type="submit">
              <Plus className="size-3.5" />
              Ocupar puesto
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Active Seats */}
      <Card>
        <CardHeader>
          <CardTitle>
            Puestos asignados activos ({activeSeats.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {activeSeats.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Ningún puesto asignado todavía.
            </p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {activeSeats.map((s) => (
                <div
                  key={s.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    {s.asset && (
                      <Link
                        href={`/equipos/${s.asset.id}`}
                        className="font-medium hover:underline mr-3"
                      >
                        <span className="font-mono text-muted-foreground mr-1">
                          {s.asset.assetCode}
                        </span>
                        {s.asset.name}
                      </Link>
                    )}
                    {s.employee && (
                      <span className="font-medium text-foreground">
                        {s.employee.fullName}
                      </span>
                    )}
                    <span className="text-muted-foreground ml-2">
                      desde {formatDateES(s.assignedAt)}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => handleRelease(s.id)}
                    className="text-destructive hover:text-destructive"
                  >
                    Liberar puesto
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Unlock Dialog */}
      <Dialog open={needUnlock} onOpenChange={setNeedUnlock}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Unlock className="size-4" /> Confirmar contraseña
            </DialogTitle>
            <DialogDescription>
              Desbloquea temporalmente la bóveda para visualizar la clave de producto.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUnlockAndReveal} className="space-y-3 pt-1">
            <Input
              type="password"
              required
              autoFocus
              value={unlockPw}
              onChange={(e) => setUnlockPw(e.target.value)}
              placeholder="Tu contraseña actual"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setNeedUnlock(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Desbloquear</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
