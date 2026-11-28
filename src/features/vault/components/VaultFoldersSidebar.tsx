"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Check, Folder, Plus, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { VaultFolderRow } from "@/features/vault/types";

interface VaultFoldersSidebarProps {
  folders: VaultFolderRow[];
  selectedFolder: string;
  onSelectFolder: (folderId: string) => void;
  onFolderCreated: () => void;
}

export function VaultFoldersSidebar({
  folders,
  selectedFolder,
  onSelectFolder,
  onFolderCreated,
}: VaultFoldersSidebarProps) {
  const [creating, setCreating] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    const name = newFolderName.trim();
    if (name.length < 2) {
      toast.error("El nombre de la carpeta debe tener al menos 2 caracteres");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/vault/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      if (res.ok) {
        toast.success("Carpeta creada");
        setNewFolderName("");
        setCreating(false);
        onFolderCreated();
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "No se pudo crear la carpeta");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-3 space-y-1 h-fit">
      <div className="flex items-center justify-between px-2.5 pb-1">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Carpetas
        </p>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-6 px-1.5 text-muted-foreground hover:text-foreground"
          onClick={() => {
            setCreating((prev) => !prev);
            setNewFolderName("");
          }}
          title="Nueva carpeta"
        >
          <Plus className="size-3.5" />
        </Button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreateFolder}
          className="flex items-center gap-1 px-1 pb-1.5"
        >
          <Input
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Nueva carpeta..."
            className="h-7 text-xs px-2"
            disabled={saving}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setCreating(false);
                setNewFolderName("");
              }
            }}
          />
          <Button
            type="submit"
            size="xs"
            className="h-7 px-2"
            disabled={saving}
            title="Guardar carpeta"
          >
            <Check className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="h-7 px-1.5"
            disabled={saving}
            onClick={() => {
              setCreating(false);
              setNewFolderName("");
            }}
            title="Cancelar"
          >
            <X className="size-3.5" />
          </Button>
        </form>
      )}

      <button
        type="button"
        onClick={() => onSelectFolder("ALL")}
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
          type="button"
          key={f.id}
          onClick={() => onSelectFolder(String(f.id))}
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
  );
}
