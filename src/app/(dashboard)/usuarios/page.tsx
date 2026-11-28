"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { UserPlus, Database, Zap, ShieldCheck } from "lucide-react";
import { ROLE_LABELS, formatDateES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TableLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "TECH" | "VIEWER";
  active: boolean;
  createdAt: string;
}

export default function UsuariosPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<{
    postgres: string;
    redis: string;
  } | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"ADMIN" | "TECH" | "VIEWER">("TECH");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, hRes] = await Promise.all([
        fetch("/api/users"),
        fetch("/api/health"),
      ]);
      if (uRes.ok) {
        const d = await uRes.json();
        setUsers(d.users || []);
      }
      const h = await hRes.json().catch(() => null);
      if (h) setHealth(h);
    } catch {
      toast.error("No se pudo verificar el estado de usuarios y servicios.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, role }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "No se pudo crear el usuario.");
      return;
    }
    toast.success("Usuario creado correctamente");
    setName("");
    setEmail("");
    setPassword("");
    loadData();
  }

  async function toggleActive(u: UserRow) {
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !u.active }),
    });
    if (!res.ok) {
      const d = await res.json();
      toast.error(d.error || "No se pudo cambiar el estado del usuario");
      return;
    }
    toast.success(u.active ? "Usuario desactivado" : "Usuario reactivado");
    loadData();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ShieldCheck}
        title="Usuarios y Estado del Sistema"
        description="Administra permisos de acceso (Administrador, Técnico y Jefatura) y verifica PostgreSQL y Redis."
        actions={
          health && (
            <>
              <StatusBadge
                tone={
                  health.postgres === "ok" || health.postgres === "online"
                    ? "success"
                    : "danger"
                }
              >
                <Database className="size-3" /> PG: {health.postgres}
              </StatusBadge>
              <StatusBadge
                tone={
                  health.redis === "ok" || health.redis === "online"
                    ? "info"
                    : "neutral"
                }
              >
                <Zap className="size-3" /> Redis: {health.redis}
              </StatusBadge>
            </>
          )
        }
      />

      {/* Create User */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="size-4 text-muted-foreground" />
            Crear nueva cuenta de usuario
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateUser} className="space-y-3">
            {error && (
              <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">
                {error}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div className="space-y-1.5">
                <Label>Nombre *</Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Luis Ramírez"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Correo *</Label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="luis@empresa.local"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Contraseña *</Label>
                <Input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Rol</Label>
                <NativeSelect
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as "ADMIN" | "TECH" | "VIEWER")
                  }
                >
                  <option value="ADMIN">Administrador IT</option>
                  <option value="TECH">Técnico IT</option>
                  <option value="VIEWER">Jefatura (Solo Lectura)</option>
                </NativeSelect>
              </div>
              <Button type="submit">Crear usuario</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Users Table */}
      {loading ? (
        <TableLoadingSkeleton columns={5} rows={5} />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuario</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Creado</TableHead>
                <TableHead className="text-right">Acción</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <p className="font-medium text-xs text-foreground">
                      {u.name}
                    </p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {ROLE_LABELS[u.role] || u.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={u.active ? "success" : "neutral"}>
                      {u.active ? "Activo" : "Desactivado"}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateES(u.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => toggleActive(u)}
                    >
                      {u.active ? "Desactivar" : "Reactivar"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
