"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Truck,
  Building2,
  Plus,
  Phone,
  Mail,
  Globe,
  Search,
  ArrowUpRight,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { CardGridSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface SupplierRow {
  id: number;
  name: string;
  category: string | null;
  taxId: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  supportPhone: string | null;
  supportEmail: string | null;
  portalUrl: string | null;
  accountNumber: string | null;
  slaDescription: string | null;
  _count: {
    licenses: number;
    contracts: number;
    stockItems: number;
    assets: number;
  };
}

export default function ProveedoresPage() {
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Internet / Telecomunicaciones");
  const [taxId, setTaxId] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [portalUrl, setPortalUrl] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [slaDescription, setSlaDescription] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const params = search.trim()
      ? `?search=${encodeURIComponent(search.trim())}`
      : "";
    const res = await fetch(`/api/suppliers${params}`);
    if (res.ok) {
      setSuppliers((await res.json()).suppliers || []);
    }
    setLoading(false);
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        category,
        taxId,
        contactName,
        phone,
        email,
        supportPhone,
        supportEmail,
        portalUrl,
        accountNumber,
        slaDescription,
      }),
    });
    if (res.ok) {
      toast.success("Proveedor registrado");
      setShowCreate(false);
      setName("");
      setTaxId("");
      setContactName("");
      setPhone("");
      setEmail("");
      setSupportPhone("");
      setSupportEmail("");
      setPortalUrl("");
      setAccountNumber("");
      setSlaDescription("");
      load();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al crear proveedor");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Truck}
        title="Directorio de Proveedores"
        description="Contactos de soporte técnico, números de cuenta/cliente, SLA acordado y recursos vinculados."
        actions={
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="size-3.5" />
            Nuevo proveedor
          </Button>
        }
      />

      <Card className="p-3">
        <div className="relative w-full">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar proveedor por nombre, rubro o ejecutivo..."
            className="pl-9"
          />
        </div>
      </Card>

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Sin proveedores registrados"
          description="Centraliza aquí los números de cliente, teléfonos 24/7 y portales de tus proveedores."
          action={
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="size-3.5" />
              Registrar proveedor
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {suppliers.map((s) => (
            <Card
              key={s.id}
              className="card-interactive p-5 justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/proveedores/${s.id}`}
                      className="font-semibold text-sm text-foreground hover:underline"
                    >
                      {s.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {s.category || "Proveedor TI"}
                      {s.taxId ? ` · ${s.taxId}` : ""}
                    </p>
                  </div>
                  <Button variant="ghost" size="xs" asChild>
                    <Link href={`/proveedores/${s.id}`}>
                      Ficha <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>

                {s.accountNumber && (
                  <p className="rounded-md border border-border bg-muted/30 px-2.5 py-1.5 text-xs font-mono text-foreground">
                    Cuenta: <strong>{s.accountNumber}</strong>
                  </p>
                )}

                {s.slaDescription && (
                  <p className="text-xs text-muted-foreground">
                    <strong className="text-foreground">SLA:</strong>{" "}
                    {s.slaDescription}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <Badge variant="outline">{s._count.contracts} contratos</Badge>
                  <Badge variant="outline">{s._count.licenses} licencias</Badge>
                  <Badge variant="outline">{s._count.assets} equipos</Badge>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-3 border-t border-border">
                {(s.supportPhone || s.phone) && (
                  <Button variant="outline" size="xs" asChild>
                    <a href={`tel:${s.supportPhone || s.phone}`}>
                      <Phone className="size-3" /> {s.supportPhone || s.phone}
                    </a>
                  </Button>
                )}
                {(s.supportEmail || s.email) && (
                  <Button variant="outline" size="xs" asChild>
                    <a href={`mailto:${s.supportEmail || s.email}`}>
                      <Mail className="size-3" /> Correo
                    </a>
                  </Button>
                )}
                {s.portalUrl && (
                  <Button variant="outline" size="xs" asChild>
                    <a href={s.portalUrl} target="_blank" rel="noreferrer">
                      <Globe className="size-3" /> Portal
                    </a>
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Registrar proveedor</DialogTitle>
            <DialogDescription>
              Guarda los datos que te solicitan al reportar una falla o renovar servicios.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label>Nombre *</Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Fibex Telecom / CompuCentro"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Rubro</Label>
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Internet, Hardware, Licencias..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>RIF / ID fiscal</Label>
                <Input
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder="J-12345678-9"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Nº de cuenta / contrato marco</Label>
                <Input
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Código de cliente"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Ejecutivo / contacto</Label>
                <Input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Teléfono soporte técnico</Label>
                <Input
                  value={supportPhone}
                  onChange={(e) => setSupportPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Correo de soporte</Label>
                <Input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Portal de clientes (URL)</Label>
                <Input
                  value={portalUrl}
                  onChange={(e) => setPortalUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Compromiso de atención (SLA)</Label>
                <Input
                  value={slaDescription}
                  onChange={(e) => setSlaDescription(e.target.value)}
                  placeholder="Ej: Atención 24/7, visita técnica en menos de 6 h"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreate(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Guardar proveedor</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
