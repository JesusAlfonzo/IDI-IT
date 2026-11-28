"use client";

import React, { useState } from "react";
import { toast } from "sonner";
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

export function SubnetCreateDialog({
  open,
  onOpenChange,
  onCreated,
}: SubnetCreateDialogProps) {
  const [sName, setSName] = useState("");
  const [sCidr, setSCidr] = useState("192.168.1.0/24");
  const [sVlan, setSVlan] = useState("");
  const [sGw, setSGw] = useState("192.168.1.1");
  const [sDhcpStart, setSDhcpStart] = useState("192.168.1.100");
  const [sDhcpEnd, setSDhcpEnd] = useState("192.168.1.220");

  async function handleCreateSubnet(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/ipam/subnets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: sName,
        cidr: sCidr,
        vlanId: sVlan ? Number(sVlan) : null,
        gateway: sGw,
        dhcpStart: sDhcpStart || null,
        dhcpEnd: sDhcpEnd || null,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      toast.success("Subred registrada");
      onOpenChange(false);
      setSName("");
      await onCreated(d.subnet.id);
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Error al crear subred");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar subred / VLAN (/24)</DialogTitle>
          <DialogDescription>
            Define el segmento IP para visualizar y escanear sus 254 direcciones.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreateSubnet} className="space-y-3.5 pt-1">
          <div className="space-y-1.5">
            <Label>Nombre *</Label>
            <Input
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="Ej: Red Cámaras CCTV / VLAN Voz IP"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Rango CIDR (/24) *</Label>
              <Input
                required
                value={sCidr}
                onChange={(e) => setSCidr(e.target.value)}
                placeholder="192.168.30.0/24"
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
          <div className="space-y-1.5">
            <Label>Gateway</Label>
            <Input
              value={sGw}
              onChange={(e) => setSGw(e.target.value)}
              className="font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>DHCP inicio</Label>
              <Input
                value={sDhcpStart}
                onChange={(e) => setSDhcpStart(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label>DHCP fin</Label>
              <Input
                value={sDhcpEnd}
                onChange={(e) => setSDhcpEnd(e.target.value)}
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
            <Button type="submit">Guardar subred</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
