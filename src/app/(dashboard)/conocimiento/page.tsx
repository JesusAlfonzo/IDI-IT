"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { BookOpen, Plus, Search, Pin, ThumbsUp, Paperclip } from "lucide-react";
import { KB_CATEGORIES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import {
  CardGridSkeleton,
  PageLoadingSkeleton,
} from "@/components/shared/loading-skeleton";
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

interface KbRow {
  id: number;
  slug: string;
  title: string;
  category: string;
  tags: string[];
  problem: string;
  helpfulCount: number;
  viewsCount: number;
  pinned: boolean;
  updatedAt: string;
  sourceTicket: { id: number; ticketCode: true | string } | null;
  _count: { attachments: number };
}

function ConocimientoContent() {
  const searchParams = useSearchParams();
  const [articles, setArticles] = useState<KbRow[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [loading, setLoading] = useState(true);

  const wantCreate =
    searchParams.get("nuevo") === "1" || searchParams.get("new") === "1";
  const [showCreate, setShowCreate] = useState(wantCreate);
  const [title, setTitle] = useState(searchParams.get("title") || "");
  const [catForm, setCatForm] = useState<string>(KB_CATEGORIES[0]);
  const [tagsText, setTagsText] = useState("");
  const [problem, setProblem] = useState(searchParams.get("problem") || "");
  const [solution, setSolution] = useState(searchParams.get("solution") || "");
  const [pinned, setPinned] = useState(false);
  const sourceTicketId = searchParams.get("ticketId");

  useEffect(() => {
    if (wantCreate) setShowCreate(true);
  }, [wantCreate]);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (category !== "ALL") params.set("category", category);
    const res = await fetch(`/api/kb?${params.toString()}`);
    if (res.ok) setArticles((await res.json()).articles || []);
    setLoading(false);
  }, [search, category]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/kb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        category: catForm,
        tags: tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        problem,
        solution,
        pinned,
        sourceTicketId: sourceTicketId ? Number(sourceTicketId) : null,
      }),
    });
    if (res.ok) {
      toast.success("Guía publicada en la Base de Conocimiento");
      setShowCreate(false);
      setTitle("");
      setTagsText("");
      setProblem("");
      setSolution("");
      load();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al guardar guía");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={BookOpen}
        title="Base de Conocimiento"
        description="Procedimientos paso a paso para incidencias recurrentes. Sugiere soluciones automáticamente al crear tickets."
        actions={
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="size-3.5" />
            Nueva guía
          </Button>
        }
      />

      {/* Search & Category Pills */}
      <Card className="p-3.5 space-y-3">
        <div className="relative">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por síntoma, palabra clave, impresora, error..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            variant={category === "ALL" ? "default" : "outline"}
            size="xs"
            onClick={() => setCategory("ALL")}
          >
            Todas
          </Button>
          {KB_CATEGORIES.map((c) => (
            <Button
              key={c}
              variant={category === c ? "default" : "outline"}
              size="xs"
              onClick={() => setCategory(c)}
            >
              {c}
            </Button>
          ))}
        </div>
      </Card>

      {/* Articles Grid */}
      {loading ? (
        <CardGridSkeleton
          count={8}
          className="sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
        />
      ) : articles.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Sin guías encontradas"
          description="Documenta aquí soluciones paso a paso para futuras consultas rápidas."
          action={
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="size-3.5" />
              Crear primera guía
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {articles.map((a) => (
            <Link key={a.id} href={`/conocimiento/${a.id}`}>
              <Card className="card-interactive h-full p-5 justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary">{a.category}</Badge>
                    {a.pinned && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        <Pin className="size-3" /> Destacada
                      </span>
                    )}
                  </div>
                  <h2 className="font-semibold text-sm text-foreground">
                    {a.title}
                  </h2>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {a.problem}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-border text-xs text-muted-foreground">
                  <div className="flex flex-wrap gap-1">
                    {a.tags.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[11px]"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {a._count.attachments > 0 && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Paperclip className="size-3" /> {a._count.attachments}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                      <ThumbsUp className="size-3" /> {a.helpfulCount}
                    </span>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {/* Create Article Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {sourceTicketId
                ? "Convertir ticket en guía TI"
                : "Nueva guía de conocimiento"}
            </DialogTitle>
            <DialogDescription>
              Describe el síntoma y los pasos claros para resolverlo en el futuro.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Título claro del procedimiento *</Label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Cómo reiniciar cola de impresión en Windows 11"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Categoría</Label>
                <NativeSelect
                  value={catForm}
                  onChange={(e) => setCatForm(e.target.value)}
                >
                  {KB_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Etiquetas (separadas por coma)</Label>
                <Input
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="impresora, hp, red, cola"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Síntoma / ¿Cuándo ocurre? *</Label>
                <Textarea
                  rows={2}
                  required
                  value={problem}
                  onChange={(e) => setProblem(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Solución paso a paso *</Label>
                <Textarea
                  rows={6}
                  required
                  value={solution}
                  onChange={(e) => setSolution(e.target.value)}
                  placeholder={"1. Abre...\n2. Ejecuta...\n3. Verifica..."}
                  className="font-mono text-xs"
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between rounded-lg border border-border p-3">
                <Label>Fijar arriba como guía destacada</Label>
                <Switch checked={pinned} onCheckedChange={setPinned} />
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
              <Button type="submit">Publicar guía</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ConocimientoPage() {
  return (
    <Suspense fallback={<PageLoadingSkeleton cards={2} />}>
      <ConocimientoContent />
    </Suspense>
  );
}
