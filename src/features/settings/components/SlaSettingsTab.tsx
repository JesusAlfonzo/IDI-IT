"use client";

import React from "react";
import { Calendar, Clock, Info } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  BusinessHoursConfig,
  SaveSettingsHandler,
  SlaPolicy,
} from "@/features/settings/types";

const DAY_NAMES = [
  { n: 1, label: "Lun" },
  { n: 2, label: "Mar" },
  { n: 3, label: "Mié" },
  { n: 4, label: "Jue" },
  { n: 5, label: "Vie" },
  { n: 6, label: "Sáb" },
  { n: 0, label: "Dom" },
];

interface SlaSettingsTabProps {
  slaPolicies: SlaPolicy[];
  onSlaPoliciesChange: (policies: SlaPolicy[]) => void;
  businessHours: BusinessHoursConfig;
  onBusinessHoursChange: (businessHours: BusinessHoursConfig) => void;
  holidaysText: string;
  onHolidaysTextChange: (value: string) => void;
  saving: boolean;
  onSave: SaveSettingsHandler;
}

export function SlaSettingsTab({
  slaPolicies,
  onSlaPoliciesChange,
  businessHours,
  onBusinessHoursChange,
  holidaysText,
  onHolidaysTextChange,
  saving,
  onSave,
}: SlaSettingsTabProps) {
  function handleSaveSla() {
    const holidays = holidaysText
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));
    onSave(
      { slaPolicies, businessHours: { ...businessHours, holidays } },
      "Políticas SLA y horario guardados."
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <Card className="xl:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="size-4 text-muted-foreground" />
            Políticas de SLA por prioridad
          </CardTitle>
          <CardDescription>
            Plazos objetivo en minutos para primera respuesta técnica y resolución definitiva
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-lg border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Prioridad</TableHead>
                  <TableHead>1ra respuesta (min)</TableHead>
                  <TableHead>Resolución (min)</TableHead>
                  <TableHead>Solo horario laboral</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {slaPolicies.map((p, idx) => (
                  <TableRow key={p.priority}>
                    <TableCell className="font-semibold text-xs">
                      {p.priority}
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={5}
                        value={p.responseMinutes}
                        onChange={(e) => {
                          const next = [...slaPolicies];
                          next[idx] = {
                            ...p,
                            responseMinutes: Number(e.target.value),
                          };
                          onSlaPoliciesChange(next);
                        }}
                        className="w-24 h-8"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={15}
                        value={p.resolutionMinutes}
                        onChange={(e) => {
                          const next = [...slaPolicies];
                          next[idx] = {
                            ...p,
                            resolutionMinutes: Number(e.target.value),
                          };
                          onSlaPoliciesChange(next);
                        }}
                        className="w-24 h-8"
                      />
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={p.businessHoursOnly}
                        onCheckedChange={(v) => {
                          const next = [...slaPolicies];
                          next[idx] = { ...p, businessHoursOnly: v };
                          onSlaPoliciesChange(next);
                        }}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <Button disabled={saving} onClick={handleSaveSla}>
            Guardar SLA y horario
          </Button>
        </CardContent>
      </Card>

      <Card className="xl:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Calendar className="size-4 text-muted-foreground" />
            Jornada laboral y feriados
          </CardTitle>
          <CardDescription>
            Define qué días y horas cuentan como hábiles en el cálculo de SLA
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Días hábiles de atención</Label>
            <div className="flex flex-wrap gap-1.5">
              {DAY_NAMES.map((d) => {
                const active = businessHours.days.includes(d.n);
                return (
                  <Button
                    type="button"
                    key={d.n}
                    variant={active ? "default" : "outline"}
                    size="xs"
                    onClick={() => {
                      const days = active
                        ? businessHours.days.filter((x) => x !== d.n)
                        : [...businessHours.days, d.n];
                      onBusinessHoursChange({ ...businessHours, days });
                    }}
                  >
                    {d.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Horario de oficina (24 h)</Label>
            <div className="flex items-center gap-2 text-xs">
              <span>De</span>
              <Input
                type="number"
                min={0}
                max={23}
                value={businessHours.startHour}
                onChange={(e) =>
                  onBusinessHoursChange({
                    ...businessHours,
                    startHour: Number(e.target.value),
                  })
                }
                className="w-20"
              />
              <span>:00 a</span>
              <Input
                type="number"
                min={1}
                max={24}
                value={businessHours.endHour}
                onChange={(e) =>
                  onBusinessHoursChange({
                    ...businessHours,
                    endHour: Number(e.target.value),
                  })
                }
                className="w-20"
              />
              <span>:00</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>
              Días feriados (separados por coma en formato AAAA-MM-DD)
            </Label>
            <Input
              value={holidaysText}
              onChange={(e) => onHolidaysTextChange(e.target.value)}
              placeholder="Ej: 2026-12-25, 2027-01-01"
              className="font-mono"
            />
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground flex items-start gap-2">
            <Info className="size-4 shrink-0 mt-0.5 text-foreground" />
            <p className="leading-relaxed">
              Cuando un ticket alcanza el <strong className="text-foreground">75%</strong> de su tiempo objetivo, se dispara automáticamente el aviso preventivo de SLA por vencer.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
