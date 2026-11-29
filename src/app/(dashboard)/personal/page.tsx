"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Building2,
  Users,
  UserPlus,
  UserX,
  FileCheck,
  Printer,
  RotateCcw,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { formatDateES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  TableLoadingSkeleton,
  CardGridSkeleton,
} from "@/components/shared/loading-skeleton";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { BulkImportDialog } from "@/features/import/components/BulkImportDialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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
  active?: boolean;
  offboardedAt?: string | null;
  department: { id: number; name: string } | null;
  licenseSeats?: { id: number; license: { id: number; name: string } }[];
  _count: { assets: number; licenseSeats?: number };
}

interface OffboardResult {
  employeeName: string;
  reportId: number;
  reportCode: string;
  returnedAssetsCount: number;
  releasedSeatsCount: number;
  flaggedVaultCount: number;
}

interface Assignment {
  id: number;
  actaNumber: string;
  assignedDate: string;
  returnedDate: string | null;
  conditionNotes: string | null;
  asset: {
    id: number;
    assetCode: string;
    name: string;
    serialNumber: string | null;
  };
  employee: {
    id: number;
    fullName: string;
    department: { name: string } | null;
  };
}

interface AssetOption {
  id: number;
  assetCode: string;
  name: string;
  status?: string;
  assignedEmployeeId?: number | null;
}

export default function PersonalPage() {
  const confirm = useConfirm();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("actas");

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

  // Offboarding Paz y Salvo TI state
  const [offboardTarget, setOffboardTarget] = useState<Employee | null>(null);
  const [offboardNotes, setOffboardNotes] = useState("");
  const [offboarding, setOffboarding] = useState(false);
  const [offboardSuccess, setOffboardSuccess] = useState<OffboardResult | null>(
    null
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [d, e, a, eq] = await Promise.all([
        fetch("/api/organization/departments").then((r) =>
          r.ok ? r.json() : { departments: [] }
        ),
        fetch("/api/organization/employees").then((r) =>
          r.ok ? r.json() : { employees: [] }
        ),
        fetch("/api/assignments").then((r) =>
          r.ok ? r.json() : { assignments: [] }
        ),
        fetch("/api/assets?compact=1").then((r) =>
          r.ok ? r.json() : { assets: [] }
        ),
      ]);
      setDepartments(d.departments || []);
      setEmployees(e.employees || []);
      setAssignments(a.assignments || []);
      setAssets(eq.assets || []);
    } catch {
      toast.error("No se pudieron cargar los datos de personal.");
    } finally {
      setLoading(false);
    }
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
      toast.success("Departamento creado");
      setDeptName("");
      setDeptLoc("");
      loadAll();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al crear departamento");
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
      toast.success("Empleado registrado");
      setEmpName("");
      setEmpPos("");
      setEmpEmail("");
      setEmpDeptId("");
      loadAll();
    } else {
      const d = await res.json();
      toast.error(d.error || "Error al registrar empleado");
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
      toast.success("Equipo asignado y acta generada");
      setAsgAssetId("");
      setAsgEmpId("");
      setAsgNotes("");
      loadAll();
    } else {
      const d = await res.json();
      toast.error(d.error || "No se pudo asignar el equipo.");
    }
  }

  async function markReturned(id: number) {
    const ok = await confirm({
      title: "Confirmar devolución de equipo",
      description:
        "¿Deseas registrar la devolución de este equipo al almacén de TI?",
      confirmText: "Confirmar devolución",
    });
    if (!ok) return;
    const res = await fetch(`/api/assignments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "No se pudo registrar la devolución.");
      return;
    }
    toast.success("Devolución registrada");
    loadAll();
  }

  async function executeOffboard(e: React.FormEvent) {
    e.preventDefault();
    if (!offboardTarget) return;
    setOffboarding(true);
    try {
      const res = await fetch(
        `/api/organization/employees/${offboardTarget.id}/offboard`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            notes: offboardNotes.trim() || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "No se pudo completar el Paz y Salvo TI.");
        return;
      }

      const summary: OffboardResult = {
        employeeName: offboardTarget.fullName,
        reportId: data.reportId,
        reportCode: data.reportCode,
        returnedAssetsCount: data.returnedAssetsCount,
        releasedSeatsCount: data.releasedSeatsCount,
        flaggedVaultCount: data.flaggedVaultCount,
      };

      setOffboardSuccess(summary);
      setOffboardTarget(null);
      setOffboardNotes("");
      toast.success(`Paz y Salvo TI emitido (${data.reportCode})`);
      loadAll();
    } catch {
      toast.error("Error de red al procesar la baja del empleado.");
    } finally {
      setOffboarding(false);
    }
  }

  const activeAssignedAssetIds = new Set(
    assignments.filter((a) => !a.returnedDate).map((a) => a.asset.id)
  );
  const assignableAssets = assets.filter(
    (a) =>
      a.status !== "DADO_DE_BAJA" &&
      !a.assignedEmployeeId &&
      !activeAssignedAssetIds.has(a.id)
  );
  const activeEmployees = employees.filter((emp) => emp.active !== false);

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Users}
        title="Personal, Áreas y Actas de Entrega"
        description="Asigna equipos a colaboradores y genera actas formales de responsabilidad con firmas."
        actions={<BulkImportDialog entity="employees" onSuccess={loadAll} />}
      />

      {offboardSuccess && (
        <Card className="border-emerald-500/40 bg-emerald-500/10 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-foreground">
                  Acta de Paz y Salvo TI generada ({offboardSuccess.reportCode}) —{" "}
                  {offboardSuccess.employeeName}
                </p>
                <p className="text-muted-foreground">
                  {offboardSuccess.returnedAssetsCount} equipo(s) reingresado(s) a almacén ·{" "}
                  {offboardSuccess.releasedSeatsCount} licencia(s) liberada(s) ·{" "}
                  {offboardSuccess.flaggedVaultCount} credencial(es) marcada(s) para rotación.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" asChild>
                <Link href={`/reportes/${offboardSuccess.reportId}`}>
                  <Printer className="size-3.5" />
                  Imprimir Acta Paz y Salvo
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setOffboardSuccess(null)}
              >
                Cerrar
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap h-auto justify-start max-w-full">
          <TabsTrigger value="actas">
            <FileCheck /> Actas de entrega ({assignments.length})
          </TabsTrigger>
          <TabsTrigger value="empleados">
            <UserPlus /> Empleados ({employees.length})
          </TabsTrigger>
          <TabsTrigger value="departamentos">
            <Building2 /> Departamentos ({departments.length})
          </TabsTrigger>
        </TabsList>

        {/* Actas */}
        <TabsContent value="actas" className="space-y-4">
          <Card className="p-4">
            <form
              onSubmit={createAssignment}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
            >
              <div className="space-y-1.5">
                <Label>Equipo *</Label>
                <NativeSelect
                  required
                  value={asgAssetId}
                  onChange={(e) => setAsgAssetId(e.target.value)}
                >
                  <option value="">Selecciona equipo...</option>
                  {assignableAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} - {a.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Empleado *</Label>
                <NativeSelect
                  required
                  value={asgEmpId}
                  onChange={(e) => setAsgEmpId(e.target.value)}
                >
                  <option value="">Selecciona empleado...</option>
                  {activeEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Condición / accesorios</Label>
                <Input
                  value={asgNotes}
                  onChange={(e) => setAsgNotes(e.target.value)}
                  placeholder="Ej: Con cargador y maletín"
                />
              </div>
              <Button type="submit">Asignar y crear acta</Button>
            </form>
          </Card>

          {loading ? (
            <TableLoadingSkeleton columns={5} rows={5} />
          ) : assignments.length === 0 ? (
            <EmptyState
              icon={FileCheck}
              title="Sin actas de entrega registradas"
              description="Selecciona un equipo y un colaborador arriba para generar la primera acta formal."
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nº Acta</TableHead>
                    <TableHead>Equipo</TableHead>
                    <TableHead>Empleado</TableHead>
                    <TableHead>Entrega / Estado</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono font-medium text-xs">
                        {a.actaNumber}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Link
                          href={`/equipos/${a.asset.id}`}
                          className="font-medium text-foreground hover:underline"
                        >
                          <span className="font-mono text-muted-foreground mr-1.5">
                            {a.asset.assetCode}
                          </span>
                          {a.asset.name}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <p className="text-xs font-medium text-foreground">
                          {a.employee.fullName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {a.employee.department?.name || "—"}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="text-muted-foreground">
                          Entregado: {formatDateES(a.assignedDate)}
                        </p>
                        {a.returnedDate ? (
                          <StatusBadge tone="neutral" dot={false}>
                            Devuelto {formatDateES(a.returnedDate)}
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="success">Vigente</StatusBadge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                          <Button size="xs" asChild>
                            <Link href={`/actas/${a.id}`}>
                              <Printer className="size-3.5" />
                              Imprimir acta
                            </Link>
                          </Button>
                          {!a.returnedDate && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => markReturned(a.id)}
                            >
                              <RotateCcw className="size-3.5" />
                              Devolver
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* Empleados */}
        <TabsContent value="empleados" className="space-y-4">
          <Card className="p-4">
            <form
              onSubmit={addEmployee}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div className="space-y-1.5">
                <Label>Nombre completo *</Label>
                <Input
                  required
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  placeholder="Ej: Ana Pérez"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Cargo</Label>
                <Input
                  value={empPos}
                  onChange={(e) => setEmpPos(e.target.value)}
                  placeholder="Ej: Analista"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Correo</Label>
                <Input
                  type="email"
                  value={empEmail}
                  onChange={(e) => setEmpEmail(e.target.value)}
                  placeholder="ana@empresa.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Departamento</Label>
                <NativeSelect
                  value={empDeptId}
                  onChange={(e) => setEmpDeptId(e.target.value)}
                >
                  <option value="">Sin departamento</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <Button type="submit">Agregar empleado</Button>
            </form>
          </Card>

          {loading ? (
            <TableLoadingSkeleton columns={5} rows={5} />
          ) : employees.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Sin empleados registrados"
              description="Registra colaboradores arriba para asignarles equipos y licencias."
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Cargo / Área</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Equipos</TableHead>
                    <TableHead>Licencias asignadas</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employees.map((e) => {
                    const isActive = e.active !== false;
                    return (
                      <TableRow key={e.id}>
                        <TableCell className="font-medium text-xs">
                          <p>{e.fullName}</p>
                          {e.email && (
                            <p className="text-[11px] text-muted-foreground font-normal">
                              {e.email}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <p className="text-foreground/90">{e.position || "—"}</p>
                          <p className="text-[11px]">{e.department?.name || "Sin área"}</p>
                        </TableCell>
                        <TableCell className="text-xs">
                          {isActive ? (
                            <StatusBadge tone="success">Activo</StatusBadge>
                          ) : (
                            <div className="space-y-0.5">
                              <StatusBadge tone="neutral" dot={false}>
                                Baja / Paz y Salvo
                              </StatusBadge>
                              {e.offboardedAt && (
                                <p className="text-[10px] text-muted-foreground">
                                  {formatDateES(e.offboardedAt)}
                                </p>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="font-semibold tabular-nums text-xs">
                          {e._count.assets}
                        </TableCell>
                        <TableCell className="text-xs">
                          {e.licenseSeats && e.licenseSeats.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {e.licenseSeats.map((ls) => (
                                <Badge key={ls.id} variant="secondary" asChild>
                                  <Link href={`/licencias/${ls.license.id}`}>
                                    {ls.license.name}
                                  </Link>
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">0</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {isActive ? (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                setOffboardTarget(e);
                                setOffboardNotes("");
                              }}
                            >
                              <UserX className="size-3.5 text-rose-600 dark:text-rose-400" />
                              Paz y Salvo TI
                            </Button>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">
                              Desvinculado
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* Departamentos */}
        <TabsContent value="departamentos" className="space-y-4">
          <Card className="p-4">
            <form
              onSubmit={addDepartment}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end"
            >
              <div className="space-y-1.5">
                <Label>Nombre del departamento *</Label>
                <Input
                  required
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="Ej: Recursos Humanos"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Ubicación</Label>
                <Input
                  value={deptLoc}
                  onChange={(e) => setDeptLoc(e.target.value)}
                  placeholder="Ej: Piso 2 - Oficina 204"
                />
              </div>
              <Button type="submit">Crear departamento</Button>
            </form>
          </Card>

          {loading ? (
            <CardGridSkeleton count={6} />
          ) : departments.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="Sin departamentos creados"
              description="Registra las áreas o gerencias para organizar equipos y personal."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
              {departments.map((d) => (
                <Card
                  key={d.id}
                  className="card-interactive p-5 justify-between gap-2"
                >
                  <div>
                    <h3 className="font-semibold text-sm text-foreground">
                      {d.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {d.location || "Sin ubicación"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Badge variant="outline">
                      {d._count.employees} empleados
                    </Badge>
                    <Badge variant="outline">{d._count.assets} equipos</Badge>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Offboarding Paz y Salvo TI Modal */}
      <Dialog
        open={Boolean(offboardTarget)}
        onOpenChange={(open) => {
          if (!open && !offboarding) {
            setOffboardTarget(null);
            setOffboardNotes("");
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
              Emitir Paz y Salvo TI (Baja en 1 clic)
            </DialogTitle>
            <DialogDescription>
              Proceso integral de cierre tecnológico para{" "}
              <strong className="text-foreground">
                {offboardTarget?.fullName}
              </strong>
              .
            </DialogDescription>
          </DialogHeader>

          {offboardTarget && (
            <form onSubmit={executeOffboard} className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-xs space-y-1.5">
                <p className="font-semibold text-foreground">
                  Acciones automáticas que se ejecutarán:
                </p>
                <ul className="list-disc pl-4 space-y-1 text-muted-foreground">
                  <li>
                    Cierre de actas abiertas y reingreso a almacén de{" "}
                    <strong className="text-foreground">
                      {offboardTarget._count.assets} equipo(s)
                    </strong>{" "}
                    asignado(s).
                  </li>
                  <li>
                    Liberación inmediata de{" "}
                    <strong className="text-foreground">
                      {offboardTarget.licenseSeats?.length ?? 0} licencia(s)
                    </strong>{" "}
                    de software activas.
                  </li>
                  <li>
                    Alerta de rotación obligatoria sobre credenciales compartidas
                    vinculadas a sus equipos.
                  </li>
                  <li>
                    Emisión de certificado oficial imprimible{" "}
                    <strong className="text-foreground">PZS-AAAA-XXXX</strong> con
                    doble bloque de firmas.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <Label>Observaciones de recepción / estado físico (opcional)</Label>
                <Input
                  value={offboardNotes}
                  onChange={(e) => setOffboardNotes(e.target.value)}
                  placeholder="Ej: Entregó laptop, cargador original y credencial sin daños"
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={offboarding}
                  onClick={() => setOffboardTarget(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" size="sm" disabled={offboarding}>
                  {offboarding ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Procesando Paz y Salvo...
                    </>
                  ) : (
                    <>
                      <FileCheck className="size-3.5" />
                      Confirmar Paz y Salvo TI
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
