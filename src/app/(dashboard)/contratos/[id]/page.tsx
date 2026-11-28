"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Upload, RefreshCw, Trash2, FileText, ExternalLink } from "lucide-react";
import { formatDateES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useConfirm } from "@/components/shared/confirm-dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface AttachmentRow {
  id: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

interface ContractDetail {
  id: number;
  title: string;
  contractNumber: string | null;
  type: string;
  startDate: string;
  endDate: string | null;
  noticeDays: number;
  noticeDeadline: string | null;
  autoRenew: boolean;
  cost: string | null;
  currency: string;
  billingCycle: string;
  coverage: string | null;
  documentUrl: string | null;
  supplier: { id: number; name: string } | null;
  attachments: AttachmentRow[];
}

export default function ContratoDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/contracts/${params.id}`);
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setContract(d.contract);
      } else {
        setErrorMsg(d.error || "Contrato no encontrado.");
      }
    } catch {
      setErrorMsg("No se pudo conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !contract) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/contracts/${contract.id}/attachments`, {
      method: "POST",
      body: fd,
    });
    setUploading(false);
    e.target.value = "";
    if (res.ok) {
      toast.success("Documento adjuntado al contrato");
      load();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error subiendo archivo");
    }
  }

  async function handleRenew() {
    if (!contract) return;
    const ok = await confirm({
      title: "Renovar período de contrato",
      description: "¿Deseas avanzar la fecha de vencimiento un período completo?",
      confirmText: "Avanzar período",
    });
    if (!ok) return;
    const res = await fetch(`/api/contracts/${contract.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "renew" }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "No se pudo renovar el contrato.");
      return;
    }
    toast.success("Contrato renovado");
    load();
  }

  async function handleDeleteAttachment(attId: number) {
    if (!contract) return;
    const ok = await confirm({
      title: "Eliminar archivo adjunto",
      description: "¿Deseas eliminar permanentemente este anexo?",
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch(
      `/api/contracts/${contract.id}/attachments?attachmentId=${attId}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "No se pudo eliminar el anexo.");
      return;
    }
    toast.success("Adjunto eliminado");
    load();
  }

  async function handleDeleteContract() {
    if (!contract) return;
    const ok = await confirm({
      title: "Eliminar contrato",
      description: `¿Deseas eliminar el contrato "${contract.title}"?`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const r = await fetch(`/api/contracts/${contract.id}`, {
      method: "DELETE",
    });
    if (r.ok) {
      toast.success("Contrato eliminado");
      router.push("/contratos");
    } else {
      const d = await r.json().catch(() => ({}));
      toast.error(d.error || "No se pudo eliminar el contrato.");
    }
  }

  if (loading) return <PageLoadingSkeleton cards={0} />;
  if (!contract)
    return (
      <Card className="p-6 text-sm text-destructive">
        {errorMsg || "Contrato no encontrado."}
      </Card>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        backHref="/contratos"
        backLabel="Volver a contratos"
        title={contract.title}
        description={`${
          contract.supplier ? `Proveedor: ${contract.supplier.name} · ` : ""
        }Fin: ${contract.endDate ? formatDateES(contract.endDate) : "Indefinido"}`}
        actions={
          <>
            {contract.endDate && (
              <Button size="sm" onClick={handleRenew}>
                <RefreshCw className="size-3.5" />
                Renové
              </Button>
            )}
            <Button
              variant="outline"
              size="icon-sm"
              onClick={handleDeleteContract}
              className="text-destructive hover:text-destructive"
              title="Eliminar contrato"
            >
              <Trash2 className="size-4" />
            </Button>
          </>
        }
      />

      <Card className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <span className="text-muted-foreground block">Costo</span>
          <strong className="text-sm text-foreground tabular-nums">
            {contract.cost
              ? `${contract.cost} ${contract.currency} (${contract.billingCycle})`
              : "—"}
          </strong>
        </div>
        <div>
          <span className="text-muted-foreground block">
            Fecha límite de preaviso
          </span>
          <strong className="text-sm text-foreground">
            {contract.noticeDeadline
              ? formatDateES(contract.noticeDeadline)
              : "—"}
          </strong>
        </div>
        <div>
          <span className="text-muted-foreground block">Nº contrato</span>
          <strong className="text-sm font-mono text-foreground">
            {contract.contractNumber || "—"}
          </strong>
        </div>
        {contract.coverage && (
          <div className="sm:col-span-3 pt-3 border-t border-border">
            <span className="text-muted-foreground block mb-1">
              Cobertura y condiciones
            </span>
            <p className="text-sm text-foreground whitespace-pre-line">
              {contract.coverage}
            </p>
          </div>
        )}
      </Card>

      {/* Attachments */}
      <Card>
        <CardHeader className="flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle>Documentos firmados y anexos</CardTitle>
            <CardDescription>
              Formatos admitidos: PDF, JPG, PNG o WebP (máx. 15 MB por archivo).
            </CardDescription>
          </div>
          <Button size="sm" asChild disabled={uploading}>
            <label className="cursor-pointer">
              <Upload className="size-3.5" />
              {uploading ? "Subiendo..." : "Subir PDF / Imagen / WebP"}
              <input
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          </Button>
        </CardHeader>
        <CardContent>
          {contract.attachments.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3">
              Aún no hay archivos adjuntos.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {contract.attachments.map((att) => (
                <div
                  key={att.id}
                  className="py-3 flex items-center justify-between text-xs gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="size-4 text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <a
                        href={`/api/contracts/${contract.id}/attachments?attachmentId=${att.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-foreground hover:underline inline-flex items-center gap-1"
                      >
                        <span className="truncate">{att.fileName}</span>
                        <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                      </a>
                      <p className="text-muted-foreground">
                        {(att.sizeBytes / 1024).toFixed(1)} KB · {att.mimeType} ·{" "}
                        {formatDateES(att.createdAt)}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => handleDeleteAttachment(att.id)}
                    className="text-destructive hover:text-destructive shrink-0"
                  >
                    Eliminar
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
