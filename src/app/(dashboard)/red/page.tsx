"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { Network, Link2 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IpamGridView } from "@/features/network/components/IpamGridView";
import { NetworkTopologyView } from "@/features/network/components/NetworkTopologyView";
import { SubnetCreateDialog } from "@/features/network/components/SubnetCreateDialog";
import type {
  IpCell,
  SubnetSummary,
  TopoNode,
} from "@/features/network/types";

export default function RedIpamPage() {
  const [tab, setTab] = useState("ipam");
  const [subnets, setSubnets] = useState<SubnetSummary[]>([]);
  const [activeSubnetId, setActiveSubnetId] = useState<number | null>(null);
  const [cells, setCells] = useState<IpCell[]>([]);
  const [scanning, setScanning] = useState(false);
  const [showNewSubnet, setShowNewSubnet] = useState(false);
  const [nodes, setNodes] = useState<TopoNode[]>([]);

  const loadSubnets = useCallback(async () => {
    const res = await fetch("/api/ipam/subnets");
    if (res.ok) {
      const list = (await res.json()).subnets || [];
      setSubnets(list);
      if (list.length > 0 && !activeSubnetId) {
        setActiveSubnetId(list[0].id);
      }
    }
  }, [activeSubnetId]);

  const loadGrid = useCallback(async (id: number) => {
    const res = await fetch(`/api/ipam/subnets/${id}`);
    if (res.ok) {
      const d = await res.json();
      setCells(d.cells || []);
    }
  }, []);

  const loadTopology = useCallback(async () => {
    const res = await fetch("/api/ipam/topology");
    if (res.ok) setNodes((await res.json()).nodes || []);
  }, []);

  useEffect(() => {
    loadSubnets();
    loadTopology();
  }, [loadSubnets, loadTopology]);

  useEffect(() => {
    if (activeSubnetId) loadGrid(activeSubnetId);
  }, [activeSubnetId, loadGrid]);

  async function handleScanNow() {
    if (!activeSubnetId) return;
    setScanning(true);
    const res = await fetch(`/api/ipam/subnets/${activeSubnetId}/scan`, {
      method: "POST",
    });
    setScanning(false);
    if (res.ok) {
      toast.success("Escaneo de subred completado");
      await loadSubnets();
      await loadGrid(activeSubnetId);
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Error al escanear subred");
    }
  }

  async function handleAutodetect() {
    const res = await fetch("/api/ipam/subnets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "autodetect" }),
    });
    if (res.ok) {
      toast.success("Subredes locales detectadas");
      loadSubnets();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Error al detectar subredes");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mapa de Red y Direcciones IP (IPAM)"
        description="Cuadrícula visual de 254 IPs por subred, detección de IPs duplicadas o desconocidas y diagrama topológico."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="ipam">
            <Network /> Plan de IPs (Subredes)
          </TabsTrigger>
          <TabsTrigger value="topology">
            <Link2 /> Diagrama Topológico
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ipam">
          <IpamGridView
            subnets={subnets}
            activeSubnetId={activeSubnetId}
            onSelectSubnet={setActiveSubnetId}
            cells={cells}
            scanning={scanning}
            onScanNow={handleScanNow}
            onAutodetect={handleAutodetect}
            onOpenNewSubnet={() => setShowNewSubnet(true)}
            onCellActionSuccess={() => {
              loadSubnets();
              if (activeSubnetId) loadGrid(activeSubnetId);
              loadTopology();
            }}
          />
        </TabsContent>

        <TabsContent value="topology">
          <NetworkTopologyView
            nodes={nodes}
            onTopologyUpdated={loadTopology}
          />
        </TabsContent>
      </Tabs>

      <SubnetCreateDialog
        open={showNewSubnet}
        onOpenChange={setShowNewSubnet}
        onCreated={async (subnetId) => {
          await loadSubnets();
          setActiveSubnetId(subnetId);
        }}
      />
    </div>
  );
}
