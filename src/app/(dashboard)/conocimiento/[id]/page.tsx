"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BookOpen,
  ThumbsUp,
  Upload,
  Trash2,
  FileText,
  ExternalLink,
  Eye,
  Calendar,
  User,
  Tag,
} from "lucide-react";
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
    <div className="space-y-6">
      <PageHeader
        backHref="/conocimiento"
        backLabel="Volver a guías"
        icon={BookOpen}
        title={article.title}
        badge={<Badge variant="secondary">{article.category}</Badge>}
        description={`Actualizada el ${formatDateES(article.updatedAt)} · ${article.viewsCount} lecturas registradas`}
        actions={
          <Button
            variant="outline"
            size="icon-sm"
            onClick={handleDelete}
            className="text-destructive hover:text-destructive"
            title="Eliminar guía"
          >
            <Trash2 className="size-4" />
          </Button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Main Problem & Step-by-step Solution */}
        <div className="xl:col-span-8 space-y-6">
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-5 space-y-1.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Síntoma / Problema identificado
            </h2>
            <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">
              {article.problem}
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
                Procedimiento paso a paso de solución
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm text-foreground whitespace-pre-line leading-relaxed">
                {article.solution}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sticky Sidebar: Rating, Metadata, Source Ticket, Attachments */}
        <aside className="xl:col-span-4 xl:sticky xl:top-20 space-y-4">
          <Card>
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  ¿Fue útil esta guía?
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {article.helpfulCount} confirmaciones del equipo
                </p>
              </div>
              <Button
                variant={voted ? "secondary" : "default"}
                size="sm"
                disabled={voted}
                onClick={handleHelpful}
              >
                <ThumbsUp className="size-3.5" />
                {voted ? "Valorada" : `Fue útil (${article.helpfulCount})`}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
                Ficha de la guía
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Categoría</span>
                <Badge variant="secondary">{article.category}</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground inline-flex items-center gap-1.5">
                  <Eye className="size-3.5" /> Lecturas
                </span>
                <span className="font-medium text-foreground tabular-nums">
                  {article.viewsCount}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground inline-flex items-center gap-1.5">
                  <Calendar className="size-3.5" /> Actualizada
                </span>
                <span className="font-medium text-foreground">
                  {formatDateES(article.updatedAt)}
                </span>
              </div>
              {article.author?.name && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground inline-flex items-center gap-1.5">
                    <User className="size-3.5" /> Autor
                  </span>
                  <span className="font-medium text-foreground truncate">
                    {article.author.name}
                  </span>
                </div>
              )}

              {article.sourceTicket && (
                <div className="pt-2.5 border-t border-border space-y-1">
                  <span className="text-[11px] text-muted-foreground block">
                    Ticket de origen
                  </span>
                  <Link
                    href={`/tickets/${article.sourceTicket.id}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-2.5 py-2 hover:bg-accent/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-foreground block">
                        {article.sourceTicket.ticketCode}
                      </span>
                      <span className="text-[11px] text-muted-foreground truncate block">
                        {article.sourceTicket.title}
                      </span>
                    </div>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </Link>
                </div>
              )}

              {article.tags.length > 0 && (
                <div className="pt-2.5 border-t border-border space-y-1.5">
                  <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                    <Tag className="size-3" /> Etiquetas
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {article.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-foreground"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Attachments */}
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-3">
              <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
                Adjuntos ({article.attachments.length})
              </CardTitle>
              <Button size="xs" variant="outline" asChild>
                <label className="cursor-pointer">
                  <Upload className="size-3.5" />
                  Adjuntar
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
                  Sin capturas o manuales adjuntos (PDF, WebP, PNG, JPG).
                </p>
              ) : (
                <div className="space-y-2.5">
                  {article.attachments.map((att) => {
                    const url = `/api/kb/${article.id}/attachments?attachmentId=${att.id}`;
                    const isImg = att.mimeType.startsWith("image/");
                    return (
                      <div
                        key={att.id}
                        className="rounded-lg border border-border p-2.5 space-y-2"
                      >
                        {isImg && (
                          <img
                            src={url}
                            alt={att.fileName}
                            className="w-full h-32 object-cover rounded-md bg-muted"
                          />
                        )}
                        <div className="flex items-center justify-between text-xs gap-2">
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium hover:underline inline-flex items-center gap-1.5 min-w-0"
                          >
                            <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate">{att.fileName}</span>
                            <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                          </a>
                          <Button
                            variant="ghost"
                            size="xs"
                            className="text-destructive hover:text-destructive shrink-0"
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
        </aside>
      </div>
    </div>
  );
}
