import React from "react";
import Link from "next/link";
import { FileQuestion, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="size-10 rounded-lg bg-muted text-muted-foreground flex items-center justify-center mb-2">
            <FileQuestion className="size-5" />
          </div>
          <CardTitle>Página no encontrada (404)</CardTitle>
          <CardDescription>
            La dirección que intentas abrir no existe o el recurso fue movido.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button asChild className="gap-1.5">
            <Link href="/">
              <Home className="size-4" />
              Volver al Panel Principal
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
