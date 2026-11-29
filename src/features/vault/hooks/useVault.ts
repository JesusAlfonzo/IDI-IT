"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { formatWifiQrPayload } from "@/lib/password-generator";
import { useConfirm } from "@/components/shared/confirm-dialog";
import type {
  AccessHistoryModalState,
  AssetRef,
  RevealedData,
  VaultFolderRow,
  VaultItemRow,
  WifiQrState,
} from "@/features/vault/types";

export function useVault() {
  const confirm = useConfirm();
  const [folders, setFolders] = useState<VaultFolderRow[]>([]);
  const [items, setItems] = useState<VaultItemRow[]>([]);
  const [assets, setAssets] = useState<AssetRef[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  // Unlock state (10 min)
  const [unlocked, setUnlocked] = useState(false);
  const [ttlSec, setTtlSec] = useState(0);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [pendingRevealId, setPendingRevealId] = useState<number | null>(null);

  // Temporary reveal (30 s) & dialogs
  const [revealed, setRevealed] = useState<Record<number, RevealedData>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [wifiQr, setWifiQr] = useState<WifiQrState | null>(null);
  const [historyModal, setHistoryModal] =
    useState<AccessHistoryModalState | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (selectedFolder !== "ALL") params.set("folderId", selectedFolder);
    if (search.trim()) params.set("search", search.trim());

    const [fRes, iRes, uRes] = await Promise.all([
      fetch("/api/vault/folders"),
      fetch(`/api/vault/items?${params.toString()}`),
      fetch("/api/vault/unlock"),
    ]);

    if (fRes.status === 403 || iRes.status === 403) {
      setForbidden(true);
      setLoading(false);
      return;
    }

    if (fRes.ok) setFolders((await fRes.json()).folders || []);
    if (iRes.ok) setItems((await iRes.json()).items || []);
    if (uRes.ok) {
      const u = await uRes.json();
      setUnlocked(u.unlocked);
      setTtlSec(u.ttlSeconds || 0);
    }
    setLoading(false);
  }, [selectedFolder, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    fetch("/api/assets?compact=1")
      .then((r) => (r.ok ? r.json() : { assets: [] }))
      .then((d) => setAssets(d.assets || []));
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setTtlSec((prev) => {
        if (prev <= 1) {
          setUnlocked(false);
          setRevealed({});
          return 0;
        }
        return prev - 1;
      });
      setRevealed((prev) => {
        const next: Record<number, RevealedData> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v.secondsLeft > 1) {
            next[Number(k)] = { ...v, secondsLeft: v.secondsLeft - 1 };
          }
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  async function doReveal(itemId: number): Promise<RevealedData | null> {
    const res = await fetch(`/api/vault/items/${itemId}/reveal`);
    if (res.status === 423) {
      setPendingRevealId(itemId);
      setShowUnlockModal(true);
      return null;
    }
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      toast.error(errData.error || "No se pudo revelar la credencial.");
      return null;
    }
    const d = await res.json();
    const entry: RevealedData = {
      secret: d.secret,
      notes: d.notes,
      secondsLeft: 30,
      strength: d.strength,
      accessHistory: d.accessHistory || [],
    };
    setRevealed((prev) => ({ ...prev, [itemId]: entry }));
    window.dispatchEvent(new Event("vault-state-change"));
    return entry;
  }

  function hideRevealed(itemId: number) {
    setRevealed((prev) => {
      const copy = { ...prev };
      delete copy[itemId];
      return copy;
    });
  }

  async function handleUnlocked(ttlSeconds: number) {
    setUnlocked(true);
    setTtlSec(ttlSeconds);
    toast.success("Bóveda desbloqueada por 10 minutos");
    window.dispatchEvent(new Event("vault-state-change"));
    if (pendingRevealId) {
      const target = pendingRevealId;
      setPendingRevealId(null);
      await doReveal(target);
    }
  }

  async function handleLockNow() {
    await fetch("/api/vault/lock", { method: "POST" });
    setUnlocked(false);
    setTtlSec(0);
    setRevealed({});
    toast.info("Bóveda bloqueada");
    window.dispatchEvent(new Event("vault-state-change"));
  }

  async function handleCopy(item: VaultItemRow) {
    let data: RevealedData | null = revealed[item.id] ?? null;
    if (!data) {
      data = await doReveal(item.id);
    }
    if (!data) return;
    await navigator.clipboard.writeText(data.secret);
    setCopiedId(item.id);
    toast.success("Clave copiada (se limpiará del portapapeles en 30 s)");
    setTimeout(() => setCopiedId((c) => (c === item.id ? null : c)), 3000);
    setTimeout(() => {
      navigator.clipboard.writeText("").catch(() => {});
    }, 30_000);
  }

  async function handleShowWifiQr(item: VaultItemRow) {
    let data: RevealedData | null = revealed[item.id] ?? null;
    if (!data) data = await doReveal(item.id);
    if (!data) return;
    const ssid = item.username || item.title;
    const payload = formatWifiQrPayload(ssid, data.secret, "WPA");
    const dataUrl = await QRCode.toDataURL(payload, { width: 240, margin: 2 });
    setWifiQr({ title: item.title, ssid, dataUrl });
  }

  async function handleDelete(id: number, title: string) {
    const ok = await confirm({
      title: "Eliminar credencial",
      description: `¿Eliminar permanentemente "${title}" de la Bóveda?`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/vault/items/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Credencial eliminada");
      loadData();
    }
  }

  const fmtTtl = `${Math.floor(ttlSec / 60)}:${String(ttlSec % 60).padStart(
    2,
    "0"
  )}`;

  return {
    folders,
    items,
    assets,
    selectedFolder,
    setSelectedFolder,
    search,
    setSearch,
    loading,
    forbidden,
    unlocked,
    fmtTtl,
    showUnlockModal,
    setShowUnlockModal,
    revealed,
    copiedId,
    wifiQr,
    setWifiQr,
    historyModal,
    setHistoryModal,
    showCreate,
    setShowCreate,
    loadData,
    doReveal,
    hideRevealed,
    handleUnlocked,
    handleLockNow,
    handleCopy,
    handleShowWifiQr,
    handleDelete,
  };
}
