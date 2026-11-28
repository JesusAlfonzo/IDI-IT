"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { Send, Mail, Bell, Clock, Activity, Database, DollarSign } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { INITIAL_SETTINGS_STATE, type SettingsState, type TestChannel } from "@/features/settings/types";
import {
  TelegramSettingsTab,
  GmailSettingsTab,
  NotificationEventsTab,
  SlaSettingsTab,
  MonitorBackupTab,
  FinanceWarehousesTab,
  NotificationLogsTab,
} from "@/features/settings/components";

export default function ConfiguracionPage() {
  const [tab, setTab] = useState("telegram");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [state, setState] = useState<SettingsState>(INITIAL_SETTINGS_STATE);

  const patch = useCallback((next: Partial<SettingsState>) => {
    setState((prev) => ({ ...prev, ...next }));
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [res, meRes] = await Promise.all([fetch("/api/settings"), fetch("/api/me/telegram")]);
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const next: Partial<SettingsState> = {};
      if (res.ok) {
        const d = await res.json();
        next.tgConfigured = d.telegram.configured;
        next.tgUsername = d.telegram.botUsername || "";
        next.smtpUser = d.smtp.user || "";
        next.smtpConfigured = d.smtp.configured;
        next.businessHours = d.businessHours;
        next.holidaysText = (d.businessHours.holidays || []).join(", ");
        next.quietHours = d.quietHours;
        next.monitorConfig = d.monitorConfig;
        next.notifyEvents = d.notifyEvents;
        if (d.financeConfig) next.financeConfig = d.financeConfig;
        next.slaPolicies = d.slaPolicies || [];
        next.logs = d.recentLogs || [];
      }
      const locRes = await fetch("/api/stock/locations");
      if (locRes.ok) next.locations = (await locRes.json()).locations || [];
      if (meRes.ok) next.myTgLinked = (await meRes.json()).linked;
      patch(next);
    } catch {
      toast.error("No se pudo cargar la configuración del sistema.");
    } finally {
      setLoading(false);
    }
  }, [patch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function save(payload: Record<string, unknown>, okMsg = "Configuración guardada."): Promise<boolean> {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast.success(okMsg);
        loadAll();
        return true;
      }
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Error al guardar");
      return false;
    } catch {
      toast.error("Error al guardar");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function testChannel(channel: TestChannel) {
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.ok) {
        toast.success(
          channel === "BACKUP"
            ? `Respaldo creado en: ${d.file}`
            : `Prueba de ${channel} enviada correctamente.`
        );
        loadAll();
      } else {
        toast.error(d.error || "Falló la prueba.");
      }
    } catch {
      toast.error("Falló la prueba.");
    }
  }

  if (forbidden) {
    return (
      <Card className="p-6 border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm">
        Solo el Administrador IT puede modificar la configuración del sistema.
      </Card>
    );
  }

  if (loading) return <PageLoadingSkeleton cards={0} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configuración del Sistema"
        description="Alertas a Telegram y Gmail, políticas SLA, monitoreo automático, moneda local y respaldos."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="telegram"><Send /> Telegram</TabsTrigger>
          <TabsTrigger value="gmail"><Mail /> Gmail</TabsTrigger>
          <TabsTrigger value="events"><Bell /> Qué notificar</TabsTrigger>
          <TabsTrigger value="sla"><Clock /> SLA y horario</TabsTrigger>
          <TabsTrigger value="monitor"><Activity /> Monitoreo y respaldo</TabsTrigger>
          <TabsTrigger value="finance"><DollarSign /> Finanzas y almacenes</TabsTrigger>
          <TabsTrigger value="logs"><Database /> Registro de envíos</TabsTrigger>
        </TabsList>

        <TabsContent value="telegram">
          <TelegramSettingsTab
            tgConfigured={state.tgConfigured}
            tgUsername={state.tgUsername}
            onTgUsernameChange={(tgUsername) => patch({ tgUsername })}
            myTgLinked={state.myTgLinked}
            onTgLinked={() => patch({ myTgLinked: true })}
            saving={saving}
            onSave={save}
            onTestChannel={testChannel}
          />
        </TabsContent>
        <TabsContent value="gmail">
          <GmailSettingsTab
            smtpUser={state.smtpUser}
            onSmtpUserChange={(smtpUser) => patch({ smtpUser })}
            smtpConfigured={state.smtpConfigured}
            saving={saving}
            onSave={save}
            onTestChannel={testChannel}
          />
        </TabsContent>
        <TabsContent value="events">
          <NotificationEventsTab
            notifyEvents={state.notifyEvents}
            onNotifyEventsChange={(notifyEvents) => patch({ notifyEvents })}
            quietHours={state.quietHours}
            onQuietHoursChange={(quietHours) => patch({ quietHours })}
            saving={saving}
            onSave={save}
          />
        </TabsContent>
        <TabsContent value="sla">
          <SlaSettingsTab
            slaPolicies={state.slaPolicies}
            onSlaPoliciesChange={(slaPolicies) => patch({ slaPolicies })}
            businessHours={state.businessHours}
            onBusinessHoursChange={(businessHours) => patch({ businessHours })}
            holidaysText={state.holidaysText}
            onHolidaysTextChange={(holidaysText) => patch({ holidaysText })}
            saving={saving}
            onSave={save}
          />
        </TabsContent>
        <TabsContent value="monitor">
          <MonitorBackupTab
            monitorConfig={state.monitorConfig}
            onMonitorConfigChange={(monitorConfig) => patch({ monitorConfig })}
            saving={saving}
            onSave={save}
            onTestChannel={testChannel}
          />
        </TabsContent>
        <TabsContent value="finance">
          <FinanceWarehousesTab
            financeConfig={state.financeConfig}
            onFinanceConfigChange={(financeConfig) => patch({ financeConfig })}
            locations={state.locations}
            saving={saving}
            onSave={save}
            onReload={loadAll}
          />
        </TabsContent>
        <TabsContent value="logs">
          <NotificationLogsTab logs={state.logs} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
