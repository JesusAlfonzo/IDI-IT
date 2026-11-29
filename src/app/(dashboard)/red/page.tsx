"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { Network, Link2 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  IpamGridView,
  type EnrichedIpCell,
  type EnrichedSubnetSummary,
  type PaginationBlocks,
} from "@/features/network/components/IpamGridView";
import { NetworkTopologyView } from "@/features/network/components/NetworkTopologyView";
import { SubnetCreateDialog } from "@/features/network/components/SubnetCreateDialog";
import type { TopoNode } from "@/features/network/types";

export default function RedIpamPage() {
  const [tab, setTab] = useState("ipam");
  const [subnets, setSubnets] = useState<EnrichedSubnetSummary[]>([]);
  const [activeSubnetId, setActiveSubnetId] = useState<number | null>(null);
  const [blockIndex, setBlockIndex] = useState(0);
  const [paginationBlocks, setPaginationBlocks] = useState<
    PaginationBlocks | undefined
  >(undefined);
  const [cells, setCells] = useState<EnrichedIpCell[]>([]);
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

  const loadGrid = useCallback(async (id: number, block = 0) => {
    const res = await fetch(`/api/ipam/subnets/${id}?block=${block}`);
    if (res.ok) {
      const d = await res.json();
      setCells(d.cells || []);
      setPaginationBlocks(d.paginationBlocks);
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
    if (activeSubnetId) loadGrid(activeSubnetId, blockIndex);
  }, [activeSubnetId, blockIndex, loadGrid]);

  function handleSelectSubnet(id: number) {
    setActiveSubnetId(id);
    setBlockIndex(0);
  }

  async function handleScanNow() {
    if (!activeSubnetId) return;
    setScanning(true);
    const res = await fetch(`/api/ipam/subnets/${activeSubnetId}/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blockIndex }),
    });
    setScanning(false);
    if (res.ok) {
      toast.success("Escaneo de subred completado");
      await loadSubnets();
      await loadGrid(activeSubnetId, blockIndex);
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
        description="Gestión sin clases multi-CIDR (/16–/30) y multi-sede/VLAN con fingerprinting OUI/puertos y topología."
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
            onSelectSubnet={handleSelectSubnet}
            cells={cells}
            blockIndex={blockIndex}
            onBlockChange={setBlockIndex}
            paginationBlocks={paginationBlocks}
            scanning={scanning}
            onScanNow={handleScanNow}
            onAutodetect={handleAutodetect}
            onOpenNewSubnet={() => setShowNewSubnet(true)}
            onCellActionSuccess={() => {
              loadSubnets();
              if (activeSubnetId) loadGrid(activeSubnetId, blockIndex);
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
          setBlockIndex(0);
          setActiveSubnetId(subnetId);
        }}
      />
    </div>
  );
}
