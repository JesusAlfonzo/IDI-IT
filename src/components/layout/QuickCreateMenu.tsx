"use client";

import React from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  FileText,
  KeyRound,
  LifeBuoy,
  Monitor,
  Plus,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { UserRole } from "./nav-config";

export function QuickCreateMenu({ role }: { role: UserRole }) {
  const router = useRouter();

  if (role === "VIEWER") {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="h-8 gap-1.5 px-2.5 shadow-2xs">
          <Plus className="size-3.5" />
          <span className="hidden sm:inline">Crear</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs">
          Registro rápido
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/equipos?nuevo=1")}>
          <Monitor className="size-3.5 text-primary" />
          Nuevo equipo TI
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/tickets?nuevo=1")}>
          <LifeBuoy className="size-3.5 text-rose-500" />
          Reportar ticket / falla
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/mantenimientos?nuevo=1")}>
          <Wrench className="size-3.5 text-amber-500" />
          Programar mantenimiento
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/boveda?nuevo=1")}>
          <KeyRound className="size-3.5 text-emerald-500" />
          Nueva credencial cifrada
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/conocimiento?nuevo=1")}>
          <BookOpen className="size-3.5 text-sky-500" />
          Nueva guía de soporte
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/reportes?nuevo=1")}>
          <FileText className="size-3.5 text-muted-foreground" />
          Generar informe técnico
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
