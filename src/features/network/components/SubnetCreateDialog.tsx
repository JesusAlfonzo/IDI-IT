"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { Building2, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface SubnetCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (subnetId: number) => Promise<void> | void;
}

interface CidrPreview {
  normalizedCidr: string;
  firstUsableIp: string;
  lastUsableIp: string;
  totalUsableHosts: number;
  blockCount: number;
}

function uint32ToIpv4(n: number): string {
  const u = n >>> 0;
  return `${(u >>> 24) & 255}.${(u >>> 16) & 255}.${(u >>> 8) & 255}.${u & 255}`;
}

function previewCidrInput(cidr: string): CidrPreview | null {
  const m = cidr
    .trim()
    .match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
  if (!m) return null;

  const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return null;

  const prefixLen = Number(m[5]);
  if (!Number.isInteger(prefixLen) || prefixLen < 16 || prefixLen > 30) {
    return null;
  }

  const ipInt =
    (((octets[0] << 24) |
      (octets[1] << 16) |
      (octets[2] << 8) |
      octets[3]) >>>
      0);
  const mask = (~0 << (32 - prefixLen)) >>> 0;
  const hostMask = ~mask >>> 0;
  const networkInt = (ipInt & mask) >>> 0;
  const broadcastInt = (networkInt | hostMask) >>> 0;
  const firstUsableInt = (networkInt + 1) >>> 0;
  const lastUsableInt = (broadcastInt - 1) >>> 0;
  const totalAddresses = broadcastInt - networkInt + 1;

  return {
    normalizedCidr: `${uint32ToIpv4(networkInt)}/${prefixLen}`,
    firstUsableIp: uint32ToIpv4(firstUsableInt),
    lastUsableIp: uint32ToIpv4(lastUsableInt),
    totalUsableHosts: Math.max(0, broadcastInt - networkInt - 1),
    blockCount: Math.max(1, Math.ceil(totalAddresses / 256)),
  };
}

export function SubnetCreateDialog({
  open,
  onOpenChange,
  onCreated,
}: SubnetCreateDialogProps) {
  const [sName, setSName] = useState("");
  const [sSite, setSSite] = useState("Principal");
  const [sCidr, setSCidr] = useState("192.168.1.0/24");
  const [sVlan, setSVlan] = useState("");
  const [sGw, setSGw] = useState("192.168.1.1");
  const [gwTouched, setGwTouched] = useState(false);
  const [sDhcpStart, setSDhcpStart] = useState("192.168.1.100");
  const [sDhcpEnd, setSDhcpEnd] = useState("192.168.1.220");
  const [dhcpTouched, setDhcpTouched] = useState(false);

  const preview = useMemo(() => previewCidrInput(sCidr), [sCidr]);

  function handleCidrChange(nextCidr: string) {
    setSCidr(nextCidr);
    const info = previewCidrInput(nextCidr);
    if (!info) return;

    if (!gwTouched) {
      setSGw(info.firstUsableIp);
    }
    if (!dhcpTouched) {
      if (info.totalUsableHosts >= 200) {
        const parts = info.firstUsableIp.split(".");
        const base3 = `${parts[0]}.${parts[1]}.${parts[2]}`;
        setSDhcpStart(`${base3}.100`);
        setSDhcpEnd(`${base3}.220`);
      } else {
        setSDhcpStart("");
        setSDhcpEnd("");
      }
    }
  }

  async function handleCreateSubnet(e: React.FormEvent) {
    e.preventDefault();
    if (!preview) {
      toast.error("Ingresa un rango CIDR válido entre /16 y /30");
      return;
    }

    const res = await fetch("/api/ipam/subnets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: sName,
        site: sSite.trim() || "Principal",
        cidr: preview.normalizedCidr,
        vlanId: sVlan ? Number(sVlan) : null,
        gateway: sGw || preview.firstUsableIp,
        dhcpStart: sDhcpStart || null,
        dhcpEnd: sDhcpEnd || null,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      toast.success("Subred registrada");
      onOpenChange(false);
      setSName("");
      setGwTouched(false);
      setDhcpTouched(false);
      await onCreated(d.subnet.id);
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Error al crear subred");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Registrar subred / VLAN (/16–/30)</DialogTitle>
          <DialogDescription>
            Define el segmento IP sin clases (CIDR /16 a /30) y la sede para
            permitir redes multi-sitio independientes.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreateSubnet} className="space-y-3.5 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Nombre *</Label>
              <Input
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="Ej: VLAN Voz IP / Red CCTV"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="inline-flex items-center gap-1.5">
                <Building2 className="size-3.5 text-muted-foreground" />
                Sede / Sitio *
              </Label>
              <Input
                required
                list="ipam-sites-suggestions"
                value={sSite}
                onChange={(e) => setSSite(e.target.value)}
                placeholder="Principal, Sucursal Norte..."
              />
              <datalist id="ipam-sites-suggestions">
                <option value="Principal" />
                <option value="Sucursal Norte" />
                <option value="Sucursal Sur" />
                <option value="Centro de Datos" />
                <option value="Planta Industrial" />
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label>Rango CIDR (/16 a /30) *</Label>
              <Input
                required
                value={sCidr}
                onChange={(e) => handleCidrChange(e.target.value)}
                placeholder="192.168.10.0/26 o 10.10.0.0/23"
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label>VLAN ID</Label>
              <Input
                type="number"
                value={sVlan}
                onChange={(e) => setSVlan(e.target.value)}
                placeholder="Ej: 30"
              />
            </div>
          </div>

          {preview ? (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-mono font-semibold">
                  {preview.normalizedCidr} ·{" "}
                  {preview.totalUsableHosts.toLocaleString("es-ES")} IPs útiles
                  {preview.blockCount > 1
                    ? ` (${preview.blockCount} bloques)`
                    : ""}
                </div>
                <div className="text-[11px] opacity-85 font-mono">
                  Rango útil: {preview.firstUsableIp} – {preview.lastUsableIp}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-300 flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>
                Formato requerido: IPv4 con prefijo /16 a /30 (ej.{" "}
                <code className="font-mono">192.168.1.0/24</code>,{" "}
                <code className="font-mono">10.10.0.0/23</code>,{" "}
                <code className="font-mono">192.168.10.0/26</code>).
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Gateway</Label>
            <Input
              value={sGw}
              onChange={(e) => {
                setGwTouched(true);
                setSGw(e.target.value);
              }}
              placeholder={preview?.firstUsableIp || "192.168.1.1"}
              className="font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>DHCP inicio</Label>
              <Input
                value={sDhcpStart}
                onChange={(e) => {
                  setDhcpTouched(true);
                  setSDhcpStart(e.target.value);
                }}
                placeholder="Opcional"
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label>DHCP fin</Label>
              <Input
                value={sDhcpEnd}
                onChange={(e) => {
                  setDhcpTouched(true);
                  setSDhcpEnd(e.target.value);
                }}
                placeholder="Opcional"
                className="font-mono"
              />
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
            <Button type="submit" disabled={!preview}>
              Guardar subred
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
