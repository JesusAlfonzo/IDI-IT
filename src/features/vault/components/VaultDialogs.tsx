"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Lock, Printer, Wand2 } from "lucide-react";
import { VAULT_KINDS } from "@shared/constants";
import {
  evaluatePasswordStrength,
  generatePassphrase,
  generatePassword,
} from "@/lib/password-generator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  AccessHistoryModalState,
  AssetRef,
  VaultFolderRow,
  VaultVisibility,
  WifiQrState,
} from "@/features/vault/types";

interface VaultUnlockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUnlocked: (ttlSeconds: number) => void | Promise<void>;
}

export function VaultUnlockDialog({
  open,
  onOpenChange,
  onUnlocked,
}: VaultUnlockDialogProps) {
  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");

  useEffect(() => {
    if (open) {
      setUnlockPassword("");
      setUnlockError("");
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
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
    setUnlockPassword("");
    onOpenChange(false);
    await onUnlocked(d.ttlSeconds || 600);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="size-4" /> Confirmar identidad
          </DialogTitle>
          <DialogDescription>
            Ingresa tu contraseña de IDI-IT para desbloquear la bóveda durante 10 minutos.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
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
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">Desbloquear 10 min</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface VaultWifiQrDialogProps {
  wifiQr: WifiQrState | null;
  onClose: () => void;
}

export function VaultWifiQrDialog({ wifiQr, onClose }: VaultWifiQrDialogProps) {
  return (
    <Dialog
      open={Boolean(wifiQr)}
      onOpenChange={(o) => {
        if (!o) onClose();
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
              <Button variant="outline" size="sm" onClick={onClose}>
                Cerrar
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface VaultAccessHistoryDialogProps {
  historyModal: AccessHistoryModalState | null;
  onClose: () => void;
}

export function VaultAccessHistoryDialog({
  historyModal,
  onClose,
}: VaultAccessHistoryDialogProps) {
  return (
    <Dialog
      open={Boolean(historyModal)}
      onOpenChange={(o) => {
        if (!o) onClose();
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
  );
}

interface VaultCreateCredentialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: VaultFolderRow[];
  assets: AssetRef[];
  onCreated: () => void;
}

export function VaultCreateCredentialDialog({
  open,
  onOpenChange,
  folders,
  assets,
  onCreated,
}: VaultCreateCredentialDialogProps) {
  const [fFolderId, setFFolderId] = useState("");
  const [fTitle, setFTitle] = useState("");
  const [fKind, setFKind] = useState("LOGIN");
  const [fUsername, setFUsername] = useState("");
  const [fSecret, setFSecret] = useState("");
  const [fUrl, setFUrl] = useState("");
  const [fHost, setFHost] = useState("");
  const [fNotes, setFNotes] = useState("");
  const [fAssetId, setFAssetId] = useState("");
  const [fVisibility, setFVisibility] = useState<VaultVisibility>("COMPARTIDA");
  const [fRotateDays, setFRotateDays] = useState("");
  const [genLen, setGenLen] = useState(20);
  const [genSymbols, setGenSymbols] = useState(true);

  const strength = evaluatePasswordStrength(fSecret);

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
      onOpenChange(false);
      setFTitle("");
      setFUsername("");
      setFSecret("");
      setFUrl("");
      setFHost("");
      setFNotes("");
      setFAssetId("");
      setFRotateDays("");
      onCreated();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al guardar credencial");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
                  setFVisibility(e.target.value as VaultVisibility)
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
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">Cifrar y guardar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
