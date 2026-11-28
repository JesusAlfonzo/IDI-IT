"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[UI Error Boundary]:", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md border-rose-500/30">
        <CardHeader>
          <div className="size-10 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-2">
            <AlertTriangle className="size-5" />
          </div>
          <CardTitle>Ocurrió un problema inesperado</CardTitle>
          <CardDescription>
            No se pudo mostrar esta vista correctamente. Tus datos están seguros.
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
            Reintentar
          </Button>
          <Button variant="outline" asChild className="gap-1.5">
            <Link href="/">
              <Home className="size-4" />
              Ir al inicio
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
