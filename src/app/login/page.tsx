"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Activity,
  AlertCircle,
  KeyRound,
  LifeBuoy,
  Loader2,
  Monitor,
  Moon,
  Server,
  ShieldCheck,
  Sun,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

const PLATFORM_PILLARS = [
  {
    icon: Monitor,
    title: "Inventario y Ciclo de Vida",
    desc: "Trazabilidad completa de hardware, software, licencias, stock y actas.",
  },
  {
    icon: Activity,
    title: "Monitoreo e IPAM en Vivo",
    desc: "Vigilancia continua de hosts críticos, topología y subredes corporativas.",
  },
  {
    icon: LifeBuoy,
    title: "Mesa de Ayuda con SLA",
    desc: "Control de tiempos de respuesta, base de conocimiento y alertas multicanal.",
  },
  {
    icon: KeyRound,
    title: "Bóveda Cifrada AES-256",
    desc: "Resguardo auditado de credenciales con desbloqueo temporal y llave maestra.",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [email, setEmail] = useState("admin@idi-it.local");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Credenciales inválidas");
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("No se pudo conectar con el servidor.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background text-foreground">
      {/* Left Brand Showcase (Desktop) */}
      <div className="hidden lg:flex lg:col-span-7 xl:col-span-7 relative overflow-hidden bg-zinc-950 text-zinc-50 p-10 xl:p-14 flex-col justify-between">
        {/* Ambient Indigo Glow + Subtle Grid */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,oklch(0.51_0.2_264_/_0.28),transparent_55%),radial-gradient(circle_at_80%_85%,oklch(0.64_0.16_162_/_0.14),transparent_50%)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px]"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="size-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-md ring-1 ring-white/15">
            <Server className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold tracking-tight">IDI-IT</span>
              <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                Enterprise ITSM
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Plataforma Integral de Gestión y Operaciones TI
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-8 my-auto py-8">
          <div className="space-y-3">
            <h1 className="text-3xl xl:text-4xl font-semibold tracking-tight leading-tight text-white">
              Visibilidad total de tu infraestructura, soporte y seguridad en un solo lugar.
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Diseñado para equipos de tecnología que requieren control en tiempo real, auditoría completa y operación sin fricciones en red local.
            </p>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
            {PLATFORM_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-xs p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-indigo-300">
                    <Icon className="size-4 shrink-0" />
                    <h2 className="text-xs font-semibold text-zinc-100">
                      {pillar.title}
                    </h2>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {pillar.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-zinc-500 border-t border-white/10 pt-5">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <ShieldCheck className="size-4 text-emerald-400" />
            Sesiones firmadas JWT · Auditoría activa
          </span>
          <span>Operación On-Premise</span>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-5 xl:col-span-5 relative flex flex-col items-center justify-center p-6 sm:p-10">
        <div
          aria-hidden
          className="pointer-events-none fixed lg:absolute inset-0 bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:20px_20px] opacity-45"
        />

        {/* Theme Toggle */}
        <div className="fixed lg:absolute top-4 right-4 z-10">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
            title="Alternar tema"
          >
            {mounted && resolvedTheme === "dark" ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
          </Button>
        </div>

        <div className="relative z-10 w-full max-w-md space-y-6 animate-page-in">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden flex-col items-center text-center space-y-2">
            <div className="size-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
              <Server className="size-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                IDI-IT
              </h1>
              <p className="text-xs text-muted-foreground">
                Plataforma de Control y Gestión de Tecnología
              </p>
            </div>
          </div>

          <Card className="shadow-sm border-border/90">
            <CardHeader className="pb-4 space-y-1">
              <CardTitle className="text-lg">Iniciar sesión</CardTitle>
              <CardDescription>
                Ingresa tus credenciales del departamento de TI para continuar
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-400">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="email">Correo electrónico</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="usuario@idi-it.local"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Contraseña</Label>
                  <Input
                    id="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>

                <Button type="submit" disabled={loading} className="w-full h-9.5">
                  {loading && <Loader2 className="size-4 animate-spin" />}
                  {loading ? "Verificando acceso..." : "Acceder al sistema"}
                </Button>
              </form>
            </CardContent>
            {(process.env.NODE_ENV !== "production" ||
              process.env.NEXT_PUBLIC_SHOW_DEMO_USERS === "1") && (
              <CardFooter className="flex-col items-start gap-1.5 bg-muted/35 text-[11px] text-muted-foreground rounded-b-xl border-t border-border/60 pt-3.5">
                <p className="font-medium text-foreground/85">
                  Cuentas locales iniciales (entorno de desarrollo):
                </p>
                <div className="w-full space-y-0.5 font-mono text-[11px]">
                  <p>admin@idi-it.local · Admin123!</p>
                  <p>tecnico@idi-it.local · Tecnico123!</p>
                  <p>jefatura@idi-it.local · Jefe123!</p>
                </div>
              </CardFooter>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
