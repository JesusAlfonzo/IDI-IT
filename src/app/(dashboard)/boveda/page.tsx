"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { toast } from "sonner";
import {
  KeyRound,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Copy,
  Plus,
  Search,
  Wand2,
  QrCode,
  ShieldAlert,
  Folder,
  Trash2,
  History,
  Printer,
} from "lucide-react";
import { VAULT_KINDS } from "@/lib/constants";
import {
  generatePassword,
  generatePassphrase,
  evaluatePasswordStrength,
  formatWifiQrPayload,
} from "@/lib/password-generator";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface VaultFolderRow {
  id: number;
  name: string;
  _count: { items: number };
}

interface VaultItemRow {
  id: number;
  folderId: number | null;
  title: string;
  kind: string;
  username: string | null;
  url: string | null;
  host: string | null;
  assetId: number | null;
  visibility: "COMPARTIDA" | "SOLO_ADMIN";
  rotateEveryDays: number | null;
  daysSinceChange: number;
  rotationDue: boolean;
  lastViewedAt: string | null;
  folder: { id: number; name: string } | null;
  asset: { id: number; assetCode: string; name: string } | null;
}

interface RevealedData {
  secret: string;
  notes: string | null;
  secondsLeft: number;
  strength: { score: number; label: string };
  accessHistory: {
    id: number;
    userName: string | null;
    action: string;
    createdAt: string;
  }[];
}

export default function BovedaPage() {
  const confirm = useConfirm();
  const [folders, setFolders] = useState<VaultFolderRow[]>([]);
  const [items, setItems] = useState<VaultItemRow[]>([]);
  const [assets, setAssets] = useState<
    { id: number; assetCode: string; name: string }[]
  >([]);
  const [selectedFolder, setSelectedFolder] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  // Unlock state (10 min)
  const [unlocked, setUnlocked] = useState(false);
  const [ttlSec, setTtlSec] = useState(0);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [pendingRevealId, setPendingRevealId] = useState<number | null>(null);

  // Temporary reveal (30 s)
  const [revealed, setRevealed] = useState<Record<number, RevealedData>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [wifiQr, setWifiQr] = useState<{
    title: string;
    ssid: string;
    dataUrl: string;
  } | null>(null);
  const [historyModal, setHistoryModal] = useState<{
    title: string;
    rows: RevealedData["accessHistory"];
  } | null>(null);

  // Create credential modal
  const [showCreate, setShowCreate] = useState(false);
  const [fFolderId, setFFolderId] = useState("");
  const [fTitle, setFTitle] = useState("");
  const [fKind, setFKind] = useState("LOGIN");
  const [fUsername, setFUsername] = useState("");
  const [fSecret, setFSecret] = useState("");
  const [fUrl, setFUrl] = useState("");
  const [fHost, setFHost] = useState("");
  const [fNotes, setFNotes] = useState("");
  const [fAssetId, setFAssetId] = useState("");
  const [fVisibility, setFVisibility] = useState<"COMPARTIDA" | "SOLO_ADMIN">(
    "COMPARTIDA"
  );
  const [fRotateDays, setFRotateDays] = useState("");
  const [genLen, setGenLen] = useState(20);
  const [genSymbols, setGenSymbols] = useState(true);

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
    fetch("/api/assets")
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
      setUnlockError("");
      setUnlockPassword("");
      setShowUnlockModal(true);
      return null;
    }
    if (!res.ok) return null;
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

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUnlockError("");
    const res = await fetch("/api/vault/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: unlockPassword }),
    });
    const d = await res.json();
    if (!res.ok) {
      setUnlockError(d.error || "Contraseña incorrecta.");
      return;
    }
    setUnlocked(true);
    setTtlSec(d.ttlSeconds || 600);
    setShowUnlockModal(false);
    setUnlockPassword("");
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

  async function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/vault/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        folderId: fFolderId ? Number(fFolderId) : null,
        title: fTitle,
        kind: fKind,
        username: fUsername || null,
        secret: fSecret,
        url: fUrl || null,
        host: fHost || null,
        notes: fNotes || null,
        assetId: fAssetId ? Number(fAssetId) : null,
        visibility: fVisibility,
        rotateEveryDays: fRotateDays ? Number(fRotateDays) : null,
      }),
    });
    if (res.ok) {
      toast.success("Credencial cifrada y guardada");
      setShowCreate(false);
      setFTitle("");
      setFUsername("");
      setFSecret("");
      setFUrl("");
      setFHost("");
      setFNotes("");
      setFAssetId("");
      setFRotateDays("");
      loadData();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al guardar credencial");
    }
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

  if (forbidden) {
    return (
      <Card className="p-6 border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm">
        El perfil de Jefatura (Solo Lectura) no tiene acceso a la bóveda de contraseñas.
      </Card>
    );
  }

  const strength = evaluatePasswordStrength(fSecret);
  const fmtTtl = `${Math.floor(ttlSec / 60)}:${String(ttlSec % 60).padStart(
    2,
    "0"
  )}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bóveda Segura de Contraseñas"
        description="Cifrado AES-256-GCM. Cada lectura solicita confirmar identidad, se oculta en 30 s y queda auditada."
        actions={
          <>
            {unlocked ? (
              <Button variant="outline" size="sm" onClick={handleLockNow}>
                <Unlock className="size-3.5 text-emerald-500" />
                Desbloqueada ({fmtTtl}) · Bloquear
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setUnlockError("");
                  setShowUnlockModal(true);
                }}
              >
                <Lock className="size-3.5" />
                Bóveda bloqueada · Desbloquear
              </Button>
            )}
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="size-3.5" />
              Nueva credencial
            </Button>
          </>
        }
      />

      {/* Master Key Notice */}
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
        <ShieldAlert className="size-4 shrink-0 mt-0.5" />
        <p>
          <strong>Respaldo de llave maestra:</strong> conserva una copia de{" "}
          <code className="font-mono">APP_ENCRYPTION_KEY</code> (en{" "}
          <code className="font-mono">.env</code>) en un sobre sellado o USB
          bajo llave fuera de este servidor. Sin ella no podrán descifrarse los respaldos ante un cambio de equipo.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Folders Sidebar */}
        <Card className="p-3 space-y-1 h-fit">
          <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Carpetas
          </p>
          <button
            onClick={() => setSelectedFolder("ALL")}
            className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
              selectedFolder === "ALL"
                ? "bg-accent text-accent-foreground font-medium"
                : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
            }`}
          >
            <span className="flex items-center gap-2">
              <Folder className="size-3.5" /> Todas
            </span>
          </button>
          {folders.map((f) => (
            <button
              key={f.id}
              onClick={() => setSelectedFolder(String(f.id))}
              className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                selectedFolder === String(f.id)
                  ? "bg-accent text-accent-foreground font-medium"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
              }`}
            >
              <span className="truncate">{f.name}</span>
              <span className="font-mono text-[11px] opacity-75">
                {f._count.items}
              </span>
            </button>
          ))}
        </Card>

        {/* Credentials List */}
        <div className="lg:col-span-3 space-y-3">
          <Card className="p-3">
            <div className="relative">
              <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, usuario, IP/host o URL..."
                className="pl-9"
              />
            </div>
          </Card>

          {loading ? (
            <Card className="p-10 text-center text-xs text-muted-foreground">
              Cargando bóveda...
            </Card>
          ) : items.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="Sin credenciales en esta carpeta"
              description="Guarda claves de switches, servidores, cuentas cloud o redes Wi-Fi de forma cifrada."
              action={
                <Button size="sm" onClick={() => setShowCreate(true)}>
                  <Plus className="size-3.5" />
                  Guardar credencial
                </Button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {items.map((item) => {
                const rev = revealed[item.id];
                const kindLabel =
                  VAULT_KINDS.find((k) => k.value === item.kind)?.label ||
                  item.kind;
                return (
                  <Card key={item.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-foreground">
                            {item.title}
                          </span>
                          <Badge variant="outline">{kindLabel}</Badge>
                          <StatusBadge
                            dot={false}
                            tone={
                              item.visibility === "SOLO_ADMIN"
                                ? "warning"
                                : "info"
                            }
                          >
                            {item.visibility === "SOLO_ADMIN"
                              ? "Solo Admin"
                              : "Compartida"}
                          </StatusBadge>
                          {item.rotationDue && (
                            <StatusBadge tone="danger">Rotar clave</StatusBadge>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          {item.username && (
                            <span>
                              {item.kind === "WIFI" ? "SSID:" : "Usuario:"}{" "}
                              <strong className="text-foreground font-mono">
                                {item.username}
                              </strong>
                            </span>
                          )}
                          {item.host && (
                            <span>
                              Host:{" "}
                              <span className="font-mono text-foreground">
                                {item.host}
                              </span>
                            </span>
                          )}
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-foreground hover:underline"
                            >
                              {item.url}
                            </a>
                          )}
                          {item.asset && (
                            <Link
                              href={`/equipos/${item.asset.id}`}
                              className="text-foreground hover:underline font-mono"
                            >
                              {item.asset.assetCode}
                            </Link>
                          )}
                          <span>Cambiada hace {item.daysSinceChange} d</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {rev ? (
                          <Button
                            size="xs"
                            onClick={() =>
                              setRevealed((p) => {
                                const c = { ...p };
                                delete c[item.id];
                                return c;
                              })
                            }
                          >
                            <EyeOff className="size-3.5" /> Ocultar (
                            {rev.secondsLeft}s)
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => doReveal(item.id)}
                          >
                            <Eye className="size-3.5" /> Revelar
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => handleCopy(item)}
                        >
                          <Copy className="size-3.5" />
                          {copiedId === item.id ? "Copiada" : "Copiar"}
                        </Button>
                        {item.kind === "WIFI" && (
                          <Button
                            variant="secondary"
                            size="xs"
                            onClick={() => handleShowWifiQr(item)}
                          >
                            <QrCode className="size-3.5" /> QR Wi-Fi
                          </Button>
                        )}
                        {rev && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() =>
                              setHistoryModal({
                                title: item.title,
                                rows: rev.accessHistory,
                              })
                            }
                            title="Historial de lecturas"
                          >
                            <History className="size-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => handleDelete(item.id, item.title)}
                          className="text-destructive hover:text-destructive"
                          title="Eliminar"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>

                    {rev && (
                      <div className="rounded-lg border border-border bg-zinc-950 text-zinc-100 p-3 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-sm text-emerald-400 select-all break-all">
                            {rev.secret}
                          </span>
                          <span className="text-[11px] text-zinc-400 shrink-0">
                            Fortaleza: {rev.strength.label}
                          </span>
                        </div>
                        {rev.notes && (
                          <p className="text-zinc-300 border-t border-zinc-800 pt-1.5 whitespace-pre-line">
                            {rev.notes}
                          </p>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Unlock Vault Dialog */}
      <Dialog open={showUnlockModal} onOpenChange={setShowUnlockModal}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="size-4" /> Confirmar identidad
            </DialogTitle>
            <DialogDescription>
              Ingresa tu contraseña de IDI-IT para desbloquear la bóveda durante 10 minutos.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUnlockSubmit} className="space-y-3.5 pt-1">
            {unlockError && (
              <p className="rounded-md border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">
                {unlockError}
              </p>
            )}
            <Input
              type="password"
              required
              autoFocus
              value={unlockPassword}
              onChange={(e) => setUnlockPassword(e.target.value)}
              placeholder="Tu contraseña actual"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowUnlockModal(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Desbloquear 10 min</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Wi-Fi QR Dialog */}
      <Dialog
        open={Boolean(wifiQr)}
        onOpenChange={(o) => {
          if (!o) setWifiQr(null);
        }}
      >
        <DialogContent className="sm:max-w-xs">
          <DialogHeader className="sr-only">
            <DialogTitle>Código QR Wi-Fi</DialogTitle>
          </DialogHeader>
          {wifiQr && (
            <div className="space-y-3 text-center">
              <div className="print-card print-sheet rounded-xl border border-zinc-200 p-4 space-y-2">
                <h3 className="font-semibold text-sm text-zinc-900">
                  {wifiQr.title}
                </h3>
                <p className="text-xs text-zinc-500">Red: {wifiQr.ssid}</p>
                <img
                  src={wifiQr.dataUrl}
                  alt="QR Wi-Fi"
                  className="w-48 h-48 mx-auto bg-white rounded-lg"
                />
                <p className="text-[11px] text-zinc-400">
                  Escanea con la cámara del celular para conectarte.
                </p>
              </div>
              <div className="no-print flex justify-center gap-2">
                <Button size="sm" onClick={() => window.print()}>
                  <Printer className="size-3.5" />
                  Imprimir
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWifiQr(null)}
                >
                  Cerrar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Access History Dialog */}
      <Dialog
        open={Boolean(historyModal)}
        onOpenChange={(o) => {
          if (!o) setHistoryModal(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Accesos a: {historyModal?.title}</DialogTitle>
            <DialogDescription>
              Auditoría reciente de lecturas sobre esta credencial
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
            {historyModal?.rows.map((r) => (
              <div
                key={r.id}
                className="rounded-md border border-border bg-muted/30 p-2.5 flex justify-between"
              >
                <span>
                  <strong>{r.userName || "Sistema"}</strong> · {r.action}
                </span>
                <span className="text-muted-foreground">
                  {new Date(r.createdAt).toLocaleString("es-ES")}
                </span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Credential Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Guardar nueva credencial</DialogTitle>
            <DialogDescription>
              Cifrada con AES-256-GCM antes de almacenarse en la base de datos.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateItem} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Título descriptivo *</Label>
                <Input
                  required
                  value={fTitle}
                  onChange={(e) => setFTitle(e.target.value)}
                  placeholder="Ej: Router Principal MikroTik / Wi-Fi Invitados"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Carpeta</Label>
                <NativeSelect
                  value={fFolderId}
                  onChange={(e) => setFFolderId(e.target.value)}
                >
                  <option value="">Sin carpeta</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <NativeSelect
                  value={fKind}
                  onChange={(e) => setFKind(e.target.value)}
                >
                  {VAULT_KINDS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label>
                  {fKind === "WIFI" ? "Nombre de red (SSID)" : "Usuario / correo"}
                </Label>
                <Input
                  value={fUsername}
                  onChange={(e) => setFUsername(e.target.value)}
                  placeholder={fKind === "WIFI" ? "Oficina-Invitados" : "admin"}
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Visibilidad</Label>
                <NativeSelect
                  value={fVisibility}
                  onChange={(e) =>
                    setFVisibility(
                      e.target.value as "COMPARTIDA" | "SOLO_ADMIN"
                    )
                  }
                >
                  <option value="COMPARTIDA">Compartida con Técnicos</option>
                  <option value="SOLO_ADMIN">Solo Administrador IT</option>
                </NativeSelect>
              </div>

              {/* Password + Generator */}
              <div className="sm:col-span-2 rounded-xl border border-border bg-muted/30 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label>Contraseña / clave secreta *</Label>
                  <span className="text-[11px] text-muted-foreground">
                    Fortaleza:{" "}
                    <strong className="text-foreground">{strength.label}</strong>
                  </span>
                </div>
                <Input
                  required
                  value={fSecret}
                  onChange={(e) => setFSecret(e.target.value)}
                  placeholder="Escribe o genera una clave segura"
                  className="font-mono"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
                  <Button
                    type="button"
                    size="xs"
                    onClick={() =>
                      setFSecret(
                        generatePassword({ length: genLen, symbols: genSymbols })
                      )
                    }
                  >
                    <Wand2 className="size-3" /> Generar ({genLen})
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => setFSecret(generatePassphrase(4))}
                  >
                    Frase fácil (Wi-Fi)
                  </Button>
                  <input
                    type="range"
                    min={10}
                    max={32}
                    value={genLen}
                    onChange={(e) => setGenLen(Number(e.target.value))}
                    className="w-20 accent-primary"
                  />
                  <label className="inline-flex items-center gap-1.5 text-muted-foreground cursor-pointer ml-auto">
                    <Switch
                      checked={genSymbols}
                      onCheckedChange={setGenSymbols}
                    />
                    Símbolos
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>IP / Host</Label>
                <Input
                  value={fHost}
                  onChange={(e) => setFHost(e.target.value)}
                  placeholder="192.168.1.1"
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label>URL panel web</Label>
                <Input
                  value={fUrl}
                  onChange={(e) => setFUrl(e.target.value)}
                  placeholder="https://192.168.1.1:8443"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Equipo vinculado</Label>
                <NativeSelect
                  value={fAssetId}
                  onChange={(e) => setFAssetId(e.target.value)}
                >
                  <option value="">Ninguno</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} — {a.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label>Recordar rotación (días)</Label>
                <Input
                  type="number"
                  min={15}
                  value={fRotateDays}
                  onChange={(e) => setFRotateDays(e.target.value)}
                  placeholder="Ej: 90 (opcional)"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <Label>Notas cifradas</Label>
                <Textarea
                  rows={2}
                  value={fNotes}
                  onChange={(e) => setFNotes(e.target.value)}
                  placeholder="PINs adicionales, puertos o preguntas de seguridad"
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
              <Button type="submit">Cifrar y guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
