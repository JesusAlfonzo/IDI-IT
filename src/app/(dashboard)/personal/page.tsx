"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Building2, UserPlus, FileCheck, Printer, RotateCcw } from "lucide-react";
import { formatDateES } from "@/lib/constants";

interface Department {
  id: number;
  name: string;
  location: string | null;
  _count: { employees: number; assets: number };
}

interface Employee {
  id: number;
  fullName: string;
  position: string | null;
  email: string | null;
  phone: string | null;
  department: { id: number; name: string } | null;
  _count: { assets: number };
}

interface Assignment {
  id: number;
  actaNumber: string;
  assignedDate: string;
  returnedDate: string | null;
  conditionNotes: string | null;
  asset: { id: number; assetCode: string; name: string; serialNumber: string | null };
  employee: { id: number; fullName: string; department: { name: string } | null };
}

interface AssetOption {
  id: number;
  assetCode: string;
  name: string;
}

export default function PersonalPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [tab, setTab] = useState<"actas" | "empleados" | "departamentos">("actas");

  // Forms
  const [deptName, setDeptName] = useState("");
  const [deptLoc, setDeptLoc] = useState("");

  const [empName, setEmpName] = useState("");
  const [empPos, setEmpPos] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empDeptId, setEmpDeptId] = useState("");

  const [asgAssetId, setAsgAssetId] = useState("");
  const [asgEmpId, setAsgEmpId] = useState("");
  const [asgNotes, setAsgNotes] = useState("");

  const loadAll = useCallback(async () => {
    const [d, e, a, eq] = await Promise.all([
      fetch("/api/organization/departments").then((r) => r.json()),
      fetch("/api/organization/employees").then((r) => r.json()),
      fetch("/api/assignments").then((r) => r.json()),
      fetch("/api/assets").then((r) => r.json()),
    ]);
    setDepartments(d.departments || []);
    setEmployees(e.employees || []);
    setAssignments(a.assignments || []);
    setAssets(eq.assets || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function addDepartment(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/organization/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: deptName, location: deptLoc }),
    });
    if (res.ok) {
      setDeptName("");
      setDeptLoc("");
      loadAll();
    } else {
      const d = await res.json();
      alert(d.error || "Error");
    }
  }

  async function addEmployee(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/organization/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: empName,
        position: empPos,
        email: empEmail,
        departmentId: empDeptId ? Number(empDeptId) : null,
      }),
    });
    if (res.ok) {
      setEmpName("");
      setEmpPos("");
      setEmpEmail("");
      setEmpDeptId("");
      loadAll();
    }
  }

  async function createAssignment(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assetId: Number(asgAssetId),
        employeeId: Number(asgEmpId),
        conditionNotes: asgNotes,
      }),
    });
    if (res.ok) {
      setAsgAssetId("");
      setAsgEmpId("");
      setAsgNotes("");
      loadAll();
    } else {
      const d = await res.json();
      alert(d.error || "No se pudo asignar el equipo.");
    }
  }

  async function markReturned(id: number) {
    if (!confirm("¿Confirmar la devolución de este equipo al almacén de TI?")) return;
    await fetch(`/api/assignments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    loadAll();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Personal, Áreas y Actas de Entrega</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Asigna equipos a empleados y genera actas de responsabilidad imprimibles con firmas.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: "actas", label: `Actas de Entrega (${assignments.length})`, icon: FileCheck },
          { id: "empleados", label: `Empleados (${employees.length})`, icon: UserPlus },
          { id: "departamentos", label: `Departamentos (${departments.length})`, icon: Building2 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer ${
                tab === t.id
                  ? "bg-blue-600 text-white"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Actas */}
      {tab === "actas" && (
        <div className="space-y-6">
          <form
            onSubmit={createAssignment}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Equipo *</label>
              <select
                required
                value={asgAssetId}
                onChange={(e) => setAsgAssetId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">Selecciona equipo...</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.assetCode} - {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Empleado *</label>
              <select
                required
                value={asgEmpId}
                onChange={(e) => setAsgEmpId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">Selecciona empleado...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Condición / Accesorios
              </label>
              <input
                type="text"
                value={asgNotes}
                onChange={(e) => setAsgNotes(e.target.value)}
                placeholder="Ej: Con cargador y maletín"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              Asignar y Crear Acta
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">N° Acta</th>
                    <th className="px-4 py-3">Equipo</th>
                    <th className="px-4 py-3">Empleado</th>
                    <th className="px-4 py-3">Entrega / Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignments.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {a.actaNumber}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/equipos/${a.asset.id}`}
                          className="font-medium text-blue-600 hover:underline"
                        >
                          {a.asset.assetCode} · {a.asset.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{a.employee.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {a.employee.department?.name || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p>Entregado: {formatDateES(a.assignedDate)}</p>
                        {a.returnedDate ? (
                          <span className="text-slate-500">
                            Devuelto: {formatDateES(a.returnedDate)}
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-semibold">Asignación activa</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <Link
                          href={`/actas/${a.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Imprimir Acta
                        </Link>
                        {!a.returnedDate && (
                          <button
                            onClick={() => markReturned(a.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Devolver
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab Empleados */}
      {tab === "empleados" && (
        <div className="space-y-6">
          <form
            onSubmit={addEmployee}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nombre Completo *
              </label>
              <input
                type="text"
                required
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="Ej: Ana Pérez"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Cargo</label>
              <input
                type="text"
                value={empPos}
                onChange={(e) => setEmpPos(e.target.value)}
                placeholder="Ej: Asistente"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Correo</label>
              <input
                type="email"
                value={empEmail}
                onChange={(e) => setEmpEmail(e.target.value)}
                placeholder="ana@empresa.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Departamento</label>
              <select
                value={empDeptId}
                onChange={(e) => setEmpDeptId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">Sin departamento</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              Agregar Empleado
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Nombre</th>
                  <th className="px-4 py-3">Cargo</th>
                  <th className="px-4 py-3">Departamento</th>
                  <th className="px-4 py-3">Equipos Asignados</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{e.fullName}</td>
                    <td className="px-4 py-3 text-slate-600">{e.position || "—"}</td>
                    <td className="px-4 py-3 text-slate-600">{e.department?.name || "—"}</td>
                    <td className="px-4 py-3 font-semibold text-blue-700">{e._count.assets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Departamentos */}
      {tab === "departamentos" && (
        <div className="space-y-6">
          <form
            onSubmit={addDepartment}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nombre del Departamento *
              </label>
              <input
                type="text"
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="Ej: Recursos Humanos"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Ubicación</label>
              <input
                type="text"
                value={deptLoc}
                onChange={(e) => setDeptLoc(e.target.value)}
                placeholder="Ej: Piso 2 - Oficina 204"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              Crear Departamento
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((d) => (
              <div
                key={d.id}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm"
              >
                <h3 className="font-semibold text-slate-900">{d.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{d.location || "Sin ubicación"}</p>
                <div className="flex gap-4 mt-3 text-xs font-medium text-slate-700">
                  <span>{d._count.employees} empleados</span>
                  <span>{d._count.assets} equipos</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
