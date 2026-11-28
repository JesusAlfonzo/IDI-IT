"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Dashboard Error Boundary]:", error);
  }, [error]);

  return (
    <div className="py-10 flex items-center justify-center">
      <Card className="w-full max-w-lg border-rose-500/30">
        <CardHeader>
          <div className="size-10 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-2">
            <AlertTriangle className="size-5" />
          </div>
          <CardTitle>No se pudo cargar este módulo</CardTitle>
          <CardDescription>
            Se produjo un error inesperado al procesar los datos de esta sección. Puedes intentar recargarla o cambiar de módulo desde el menú lateral.
          </CardDescription>
        </CardHeader>
        {process.env.NODE_ENV !== "production" && error?.message && (
          <CardContent>
            <pre className="rounded-md bg-muted p-3 text-xs font-mono overflow-x-auto whitespace-pre-wrap text-muted-foreground">
              {error.message}
            </pre>
          </CardContent>
        )}
        <CardFooter className="flex gap-2">
          <Button onClick={reset} className="gap-1.5">
            <RefreshCw className="size-4" />
            Reintentar módulo
          </Button>
          <Button variant="outline" asChild className="gap-1.5">
            <Link href="/">
              <LayoutDashboard className="size-4" />
              Panel Principal
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
