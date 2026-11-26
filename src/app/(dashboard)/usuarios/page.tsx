"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ShieldCheck, UserPlus, Database, Zap } from "lucide-react";
import { ROLE_LABELS, formatDateES } from "@/lib/constants";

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
  const [health, setHealth] = useState<{ postgres: string; redis: string } | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"ADMIN" | "TECH" | "VIEWER">("TECH");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    const [uRes, hRes] = await Promise.all([
      fetch("/api/users"),
      fetch("/api/health"),
    ]);
    if (uRes.ok) {
      const d = await uRes.json();
      setUsers(d.users || []);
    }
    const h = await hRes.json();
    setHealth(h);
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
      alert(d.error || "Error");
      return;
    }
    loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-blue-600" />
            Usuarios y Estado del Sistema
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Administra permisos de acceso (Administrador, Técnico y Jefatura) y verifica PostgreSQL y Redis.
          </p>
        </div>

        {health && (
          <div className="flex gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <Database className="w-4 h-4" />
              PostgreSQL: {health.postgres}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
              <Zap className="w-4 h-4" />
              Redis: {health.redis}
            </span>
          </div>
        )}
      </div>

      {/* Create User */}
      <form
        onSubmit={handleCreateUser}
        className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
      >
        <h2 className="font-semibold text-slate-900 flex items-center gap-2 text-sm">
          <UserPlus className="w-4 h-4 text-blue-600" />
          Crear Nueva Cuenta de Usuario
        </h2>
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nombre *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Luis Ramírez"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Correo *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="luis@empresa.local"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Contraseña *</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Rol</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "ADMIN" | "TECH" | "VIEWER")}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="ADMIN">Administrador IT</option>
              <option value="TECH">Técnico IT</option>
              <option value="VIEWER">Jefatura (Solo Lectura)</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
          >
            Crear Usuario
          </button>
        </div>
      </form>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Usuario</th>
              <th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Creado</th>
              <th className="px-4 py-3 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{u.name}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </td>
                <td className="px-4 py-3">
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 font-medium">
                    {ROLE_LABELS[u.role] || u.role}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                      u.active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {u.active ? "Activo" : "Desactivado"}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">{formatDateES(u.createdAt)}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => toggleActive(u)}
                    className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    {u.active ? "Desactivar" : "Reactivar"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
