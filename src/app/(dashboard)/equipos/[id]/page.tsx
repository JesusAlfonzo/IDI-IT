"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import QRCode from "qrcode";
import { toast } from "sonner";
import {
  QrCode,
  Trash2,
  Cpu,
  Package,
  Wrench,
  FileCheck,
  Activity,
  History,
  KeyRound,
} from "lucide-react";
import { ASSET_STATUSES, getStatusMeta } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AssetSpecsTab } from "@/features/assets/components/detail/AssetSpecsTab";
import { AssetSoftwareTab } from "@/features/assets/components/detail/AssetSoftwareTab";
import {
  AssetVaultTab,
  AssetMaintenancesTab,
  AssetAssignmentsTicketsTab,
} from "@/features/assets/components/detail/AssetOperationsTabs";
import {
  AssetMonitorTab,
  AssetHistoryTab,
  AssetQrTab,
} from "@/features/assets/components/detail/AssetMonitorHistoryQrTabs";
import type {
  AssetAuditEntry,
  AssetDetail,
  AssetLicenseOption,
} from "@/features/assets/types";

export default function AssetDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const [asset, setAsset] = useState<AssetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("specs");
  const [allLicenses, setAllLicenses] = useState<AssetLicenseOption[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [auditLogs, setAuditLogs] = useState<AssetAuditEntry[]>([]);

  const loadAsset = useCallback(async () => {
    const res = await fetch(`/api/assets/${params.id}`);
    if (res.ok) {
      const data = await res.json();
      setAsset(data.asset);
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    loadAsset();
    fetch("/api/licenses")
      .then((r) => (r.ok ? r.json() : { licenses: [] }))
      .then((d) => setAllLicenses(d.licenses || []));
  }, [loadAsset]);

  useEffect(() => {
    if (tab === "history" && asset) {
      fetch(`/api/audit?entity=Asset&entityId=${asset.id}&pageSize=50`)
        .then((r) => (r.ok ? r.json() : { logs: [] }))
        .then((d) => setAuditLogs(d.logs || []));
    }
  }, [tab, asset]);

  useEffect(() => {
    if (!asset) return;
    const url = `${window.location.origin}/equipos/${asset.id}`;
    QRCode.toDataURL(url, { width: 240, margin: 2 }).then(setQrDataUrl);
  }, [asset]);

  async function handleStatusChange(newStatus: string) {
    if (!asset) return;
    const res = await fetch(`/api/assets/${asset.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (res.ok) {
      toast.success("Estado actualizado");
      loadAsset();
    }
  }

  async function handleDeleteAsset() {
    if (!asset) return;
    const ok = await confirm({
      title: "Eliminar equipo del inventario",
      description: `¿Seguro que deseas eliminar ${asset.assetCode} (${asset.name})? Esta acción quedará registrada en auditoría.`,
      confirmText: "Eliminar equipo",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/assets/${asset.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Equipo eliminado");
      router.push("/equipos");
    } else {
      const d = await res.json();
      toast.error(d.error || "No se pudo eliminar el equipo.");
    }
  }

  if (loading) return <PageLoadingSkeleton cards={0} />;
  if (!asset)
    return (
      <Card className="p-6 text-sm text-rose-600 dark:text-rose-400">
        Equipo no encontrado.
      </Card>
    );

  const st = getStatusMeta(asset.status);

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          backHref="/equipos"
          backLabel="Volver al inventario"
          title={asset.name}
          badge={
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono">
                {asset.assetCode}
              </Badge>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${st.color}`}
              >
                {st.label}
              </span>
            </div>
          }
          actions={
            <>
              <div className="w-48">
                <NativeSelect
                  value={asset.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                >
                  {ASSET_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      Estado: {s.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <Button variant="outline" size="sm" onClick={() => setTab("qr")}>
                <QrCode className="size-3.5" />
                Etiqueta QR
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={handleDeleteAsset}
                title="Eliminar equipo (solo Admin)"
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="size-4" />
              </Button>
            </>
          }
        />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="no-print">
          <TabsTrigger value="specs">
            <Cpu /> Hardware y Ficha
          </TabsTrigger>
          <TabsTrigger value="software">
            <Package /> Licencias (
            {(asset.licenseSeats?.length || 0) + asset.software.length})
          </TabsTrigger>
          {asset.vaultItems && (
            <TabsTrigger value="vault">
              <KeyRound /> Credenciales ({asset.vaultItems.length})
            </TabsTrigger>
          )}
          <TabsTrigger value="maint">
            <Wrench /> Mantenimientos ({asset.maintenances.length})
          </TabsTrigger>
          <TabsTrigger value="assign">
            <FileCheck /> Actas y Tickets (
            {asset.assignments.length + asset.tickets.length})
          </TabsTrigger>
          <TabsTrigger value="monitor">
            <Activity /> Monitoreo
          </TabsTrigger>
          <TabsTrigger value="history">
            <History /> Historial
          </TabsTrigger>
          <TabsTrigger value="qr">
            <QrCode /> Etiqueta QR
          </TabsTrigger>
        </TabsList>

        <AssetSpecsTab asset={asset} />
        <AssetSoftwareTab
          asset={asset}
          allLicenses={allLicenses}
          onUpdated={loadAsset}
        />
        <AssetVaultTab asset={asset} />
        <AssetMaintenancesTab asset={asset} />
        <AssetAssignmentsTicketsTab asset={asset} />
        <AssetMonitorTab asset={asset} onUpdated={loadAsset} />
        <AssetHistoryTab auditLogs={auditLogs} />
        <AssetQrTab asset={asset} qrDataUrl={qrDataUrl} />
      </Tabs>
    </div>
  );
}
