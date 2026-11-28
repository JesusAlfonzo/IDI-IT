"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ThumbsUp, Upload, Trash2, FileText, ExternalLink } from "lucide-react";
import { formatDateES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface KbDetail {
  id: number;
  title: string;
  category: string;
  tags: string[];
  problem: string;
  solution: string;
  helpfulCount: number;
  viewsCount: number;
  updatedAt: string;
  author: { name: string } | null;
  sourceTicket: { id: number; ticketCode: string; title: string } | null;
  attachments: {
    id: number;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }[];
}

export default function KbDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const [article, setArticle] = useState<KbDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voted, setVoted] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/kb/${params.id}`);
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setArticle(d.article);
      } else {
        setErrorMsg(d.error || "Guía de conocimiento no encontrada.");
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

  async function handleHelpful() {
    if (!article || voted) return;
    setVoted(true);
    const res = await fetch(`/api/kb/${article.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "helpful" }),
    });
    if (res.ok) {
      toast.success("Gracias por tu valoración");
      load();
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !article) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/kb/${article.id}/attachments`, {
      method: "POST",
      body: fd,
    });
    e.target.value = "";
    if (res.ok) {
      toast.success("Archivo adjuntado");
      load();
    } else {
      toast.error((await res.json()).error || "Error subiendo adjunto");
    }
  }

  async function handleDelete() {
    if (!article) return;
    const ok = await confirm({
      title: "Eliminar guía de conocimiento",
      description: `¿Deseas eliminar "${article.title}"?`,
      confirmText: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const r = await fetch(`/api/kb/${article.id}`, { method: "DELETE" });
    if (r.ok) {
      toast.success("Guía eliminada");
      router.push("/conocimiento");
    }
  }

  if (loading) return <PageLoadingSkeleton cards={0} />;
  if (!article)
    return (
      <Card className="p-6 text-sm text-destructive">
        {errorMsg || "Guía de conocimiento no encontrada."}
      </Card>
    );

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        backHref="/conocimiento"
        backLabel="Volver a guías"
        title={article.title}
        badge={<Badge variant="secondary">{article.category}</Badge>}
        description={
          <>
            Actualizada: {formatDateES(article.updatedAt)} · {article.viewsCount}{" "}
            lecturas
            {article.sourceTicket && (
              <>
                {" "}
                · Origen:{" "}
                <Link
                  href={`/tickets/${article.sourceTicket.id}`}
                  className="text-foreground underline-offset-4 hover:underline font-mono"
                >
                  {article.sourceTicket.ticketCode}
                </Link>
              </>
            )}
          </>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={voted}
              onClick={handleHelpful}
            >
              <ThumbsUp className="size-3.5" />
              Me sirvió ({article.helpfulCount})
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={handleDelete}
              className="text-destructive hover:text-destructive"
              title="Eliminar guía"
            >
              <Trash2 className="size-4" />
            </Button>
          </>
        }
      />

      <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 space-y-1">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
          Síntoma / Problema
        </h2>
        <p className="text-sm text-foreground whitespace-pre-line">
          {article.problem}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
            Procedimiento de solución
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-foreground whitespace-pre-line leading-relaxed">
            {article.solution}
          </div>
        </CardContent>
      </Card>

      {/* Attachments */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Capturas y manuales (PDF / WebP / PNG / JPG)</CardTitle>
          <Button size="xs" asChild>
            <label className="cursor-pointer">
              <Upload className="size-3.5" />
              Adjuntar archivo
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
          {article.attachments.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Sin capturas o documentos adjuntos.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {article.attachments.map((att) => {
                const url = `/api/kb/${article.id}/attachments?attachmentId=${att.id}`;
                const isImg = att.mimeType.startsWith("image/");
                return (
                  <div
                    key={att.id}
                    className="rounded-lg border border-border p-3 space-y-2"
                  >
                    {isImg && (
                      <img
                        src={url}
                        alt={att.fileName}
                        className="w-full h-40 object-cover rounded-md bg-muted"
                      />
                    )}
                    <div className="flex items-center justify-between text-xs">
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium hover:underline inline-flex items-center gap-1 truncate"
                      >
                        <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{att.fileName}</span>
                        <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                      </a>
                      <Button
                        variant="ghost"
                        size="xs"
                        className="text-destructive hover:text-destructive ml-2"
                        onClick={async () => {
                          await fetch(
                            `/api/kb/${article.id}/attachments?attachmentId=${att.id}`,
                            { method: "DELETE" }
                          );
                          toast.success("Adjunto eliminado");
                          load();
                        }}
                      >
                        Quitar
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
