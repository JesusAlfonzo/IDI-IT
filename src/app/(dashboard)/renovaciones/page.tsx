"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  List,
} from "lucide-react";
import { formatDateES } from "@shared/constants";
import { PageHeader } from "@/components/shared/page-header";
import { CardListSkeleton } from "@/components/shared/loading-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface RenewalEvent {
  uid: string;
  kind:
    | "LICENSE"
    | "CONTRACT"
    | "CONTRACT_NOTICE"
    | "WARRANTY"
    | "PASSWORD"
    | "MANTENIMIENTO";
  title: string;
  subtitle?: string;
  date: string;
  daysLeft: number;
  cost: number | null;
  currency: string | null;
  urlPath: string;
}

const KIND_STYLE: Record<string, { badge: string; label: string }> = {
  LICENSE: {
    badge:
      "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-400",
    label: "Licencia",
  },
  CONTRACT: {
    badge:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    label: "Contrato",
  },
  CONTRACT_NOTICE: {
    badge:
      "border-zinc-500/25 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300",
    label: "Preaviso",
  },
  WARRANTY: {
    badge:
      "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    label: "Garantía",
  },
  PASSWORD: {
    badge:
      "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-400",
    label: "Clave",
  },
  MANTENIMIENTO: {
    badge:
      "border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400",
    label: "Preventivo",
  },
};

export default function RenovacionesPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [view, setView] = useState("calendar");
  const [events, setEvents] = useState<RenewalEvent[]>([]);
  const [list90, setList90] = useState<RenewalEvent[]>([]);
  const [loadingMonth, setLoadingMonth] = useState(true);
  const [loadingList, setLoadingList] = useState(true);

  const loadMonth = useCallback(async () => {
    setLoadingMonth(true);
    try {
      const from = new Date(year, month, 1).toISOString();
      const to = new Date(year, month + 1, 0, 23, 59, 59).toISOString();
      const res = await fetch(`/api/renewals?from=${from}&to=${to}`);
      if (res.ok) setEvents((await res.json()).events || []);
    } finally {
      setLoadingMonth(false);
    }
  }, [year, month]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  useEffect(() => {
    setLoadingList(true);
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
    fetch(`/api/renewals?from=${from}&to=${to}`)
      .then((r) => (r.ok ? r.json() : { events: [] }))
      .then((d) => setList90(d.events || []))
      .finally(() => setLoadingList(false));
  }, []);

  function prevMonth() {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else setMonth((m) => m - 1);
  }

  function nextMonth() {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else setMonth((m) => m + 1);
  }

  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstDayOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const monthTitle = new Date(year, month, 1).toLocaleDateString("es-ES", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={CalendarClock}
        title="Calendario de Renovaciones y Vencimientos"
        description="Licencias, contratos, fechas límite de preaviso, garantías de equipos y rotación de claves."
        actions={
          <Button size="sm" asChild>
            <a href="/api/renewals/ics">
              <Download className="size-3.5" />
              Exportar .ics (Google Calendar)
            </a>
          </Button>
        }
      />

      <Tabs value={view} onValueChange={setView}>
        <TabsList className="flex-wrap h-auto justify-start max-w-full">
          <TabsTrigger value="calendar">
            <CalendarDays /> Calendario mensual
          </TabsTrigger>
          <TabsTrigger value="list">
            <List /> Próximos 90 días ({list90.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="calendar">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <Button variant="outline" size="icon-sm" onClick={prevMonth}>
                <ChevronLeft className="size-4" />
              </Button>
              <h2 className="text-base font-semibold capitalize text-foreground">
                {monthTitle}
              </h2>
              <Button variant="outline" size="icon-sm" onClick={nextMonth}>
                <ChevronRight className="size-4" />
              </Button>
            </div>

            <div className="overflow-x-auto no-scrollbar">
              <div className="min-w-[560px] space-y-2">
                <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-medium text-muted-foreground">
                  {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {loadingMonth
                    ? Array.from({ length: 35 }).map((_, idx) => (
                        <Skeleton key={idx} className="min-h-24 rounded-lg" />
                      ))
                    : cells.map((day, idx) => {
                        if (!day) {
                          return (
                            <div
                              key={`empty-${idx}`}
                              className="min-h-24 rounded-lg bg-muted/20"
                            />
                          );
                        }
                        const dayEvents = events.filter((ev) => {
                          const d = new Date(ev.date);
                          return (
                            d.getDate() === day &&
                            d.getMonth() === month &&
                            d.getFullYear() === year
                          );
                        });
                        return (
                          <div
                            key={day}
                            className="min-h-24 rounded-lg border border-border p-1.5 flex flex-col gap-1"
                          >
                            <span className="text-xs font-medium tabular-nums text-muted-foreground">
                              {day}
                            </span>
                            {dayEvents.map((ev) => {
                              const st = KIND_STYLE[ev.kind] || KIND_STYLE.LICENSE;
                              return (
                                <Link
                                  key={ev.uid}
                                  href={ev.urlPath}
                                  className={`text-[10px] px-1.5 py-0.5 rounded border truncate font-medium ${st.badge}`}
                                  title={ev.title}
                                >
                                  {ev.title}
                                </Link>
                              );
                            })}
                          </div>
                        );
                      })}
                </div>
              </div>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="list">
          {loadingList ? (
            <CardListSkeleton count={5} />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Próximos 90 días ({list90.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {list90.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-8 text-center">
                    No hay renovaciones ni vencimientos en los próximos 90 días.
                  </p>
                ) : (
                  list90.map((ev) => {
                    const st = KIND_STYLE[ev.kind] || KIND_STYLE.LICENSE;
                    return (
                      <Link
                        key={ev.uid}
                        href={ev.urlPath}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 hover:bg-accent/40 transition-colors"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`text-xs px-2 py-0.5 rounded-md border font-medium ${st.badge}`}
                          >
                            {st.label}
                          </span>
                          <div>
                            <p className="text-xs font-medium text-foreground">
                              {ev.title}
                            </p>
                            {ev.subtitle && (
                              <p className="text-xs text-muted-foreground">
                                {ev.subtitle}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="text-right text-xs">
                          <p className="font-medium text-foreground">
                            {formatDateES(ev.date)}
                          </p>
                          <p
                            className={
                              ev.daysLeft <= 15
                                ? "text-rose-600 dark:text-rose-400 font-semibold tabular-nums"
                                : "text-muted-foreground tabular-nums"
                            }
                          >
                            En {ev.daysLeft} días
                            {ev.cost != null ? ` · ${ev.cost} ${ev.currency}` : ""}
                          </p>
                        </div>
                      </Link>
                    );
                  })
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
