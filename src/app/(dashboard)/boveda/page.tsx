"use client";

import React, { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { KeyRound, Lock, Plus, ShieldAlert, Unlock } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useVault } from "@/features/vault/hooks/useVault";
import { VaultFoldersSidebar } from "@/features/vault/components/VaultFoldersSidebar";
import { VaultCredentialsList } from "@/features/vault/components/VaultCredentialsList";
import {
  VaultAccessHistoryDialog,
  VaultCreateCredentialDialog,
  VaultUnlockDialog,
  VaultWifiQrDialog,
} from "@/features/vault/components/VaultDialogs";

function BovedaContent() {
  const searchParams = useSearchParams();
  const wantCreate =
    searchParams.get("nuevo") === "1" || searchParams.get("new") === "1";
  const pendingCreateRef = useRef(wantCreate);

  const {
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
  } = useVault();

  useEffect(() => {
    if (wantCreate) pendingCreateRef.current = true;
  }, [wantCreate]);

  useEffect(() => {
    if (!pendingCreateRef.current || loading || forbidden) return;
    if (unlocked) {
      pendingCreateRef.current = false;
      setShowCreate(true);
    } else {
      setShowUnlockModal(true);
    }
  }, [unlocked, loading, forbidden, setShowCreate, setShowUnlockModal]);

  if (forbidden) {
    return (
      <Card className="p-6 border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm">
        El perfil de Jefatura (Solo Lectura) no tiene acceso a la bóveda de contraseñas.
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={KeyRound}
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
                onClick={() => setShowUnlockModal(true)}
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-3">
          <VaultFoldersSidebar
            folders={folders}
            selectedFolder={selectedFolder}
            onSelectFolder={setSelectedFolder}
            onFolderCreated={loadData}
          />
        </div>

        <VaultCredentialsList
          items={items}
          loading={loading}
          search={search}
          onSearchChange={setSearch}
          revealed={revealed}
          copiedId={copiedId}
          onReveal={doReveal}
          onHide={hideRevealed}
          onCopy={handleCopy}
          onShowWifiQr={handleShowWifiQr}
          onShowHistory={setHistoryModal}
          onDelete={handleDelete}
          onOpenCreate={() => setShowCreate(true)}
        />
      </div>

      <VaultUnlockDialog
        open={showUnlockModal}
        onOpenChange={setShowUnlockModal}
        onUnlocked={handleUnlocked}
      />

      <VaultWifiQrDialog wifiQr={wifiQr} onClose={() => setWifiQr(null)} />

      <VaultAccessHistoryDialog
        historyModal={historyModal}
        onClose={() => setHistoryModal(null)}
      />

      <VaultCreateCredentialDialog
        open={showCreate}
        onOpenChange={setShowCreate}
        folders={folders}
        assets={assets}
        onCreated={loadData}
      />
    </div>
  );
}

export default function BovedaPage() {
  return (
    <Suspense fallback={<PageLoadingSkeleton cards={2} />}>
      <BovedaContent />
    </Suspense>
  );
}
