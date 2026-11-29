import { prisma } from "@server/db/prisma";
import { notify } from "@server/jobs/notify";
import { buildAnnualCostSummary } from "@server/services/finance";

export interface ChecklistItem {
  label: string;
  done: boolean;
}

export interface PreventiveTemplate {
  label: string;
  recurrenceDays: number;
  description: string;
  checklist: string[];
}

export const PREVENTIVE_TEMPLATES: Record<string, PreventiveTemplate> = {
  LAPTOP_PC: {
    label: "Laptop / PC de escritorio (Semestral - 180d)",
    recurrenceDays: 180,
    description:
      "Mantenimiento preventivo integral de estación de trabajo: limpieza térmica, revisión de almacenamiento, parches y antivirus.",
    checklist: [
      "Limpieza física interna de ventiladores y disipador",
      "Reemplazo o verificación de pasta térmica",
      "Verificación de salud de disco (SMART) y espacio libre",
      "Instalación de actualizaciones críticas de sistema operativo",
      "Verificación de agente antivirus / EDR activo y firmas al día",
    ],
  },
  SERVIDOR: {
    label: "Servidor físico / virtual (Trimestral - 90d)",
    recurrenceDays: 90,
    description:
      "Revisión preventiva trimestral de servidor: arreglo RAID, SMART, logs de eventos, respaldos, parches de seguridad y UPS.",
    checklist: [
      "Verificar estado de arreglo RAID y salud SMART de discos",
      "Revisar logs críticos del sistema e hipervisor",
      "Validar ejecución e integridad de respaldos recientes",
      "Aplicar parches críticos de seguridad y firmware programado",
      "Comprobar redundancia eléctrica y enlace con UPS",
    ],
  },
  RED_SWITCH: {
    label: "Switch / Router / Wi-Fi (Semestral - 180d)",
    recurrenceDays: 180,
    description:
      "Mantenimiento preventivo de equipo de red: respaldo de configuración, revisión de firmware, errores en puertos y ventilación.",
    checklist: [
      "Exportar y resguardar respaldo actualizado de configuración",
      "Revisar versión de firmware y vulnerabilidades conocidas",
      "Inspeccionar contadores de errores CRC y estado de puertos",
      "Limpiar rejillas de ventilación y ordenar cableado de patch panel",
    ],
  },
  IMPRESORA: {
    label: "Impresora / Multifuncional (Trimestral - 90d)",
    recurrenceDays: 90,
    description:
      "Mantenimiento preventivo de equipo de impresión: limpieza de rodillos, revisión de fusor/cabezales y lectura de contadores.",
    checklist: [
      "Limpieza de rodillos de arrastre y bandejas de papel",
      "Inspección de unidad fusora / cabezales y calidad de impresión",
      "Retiro de residuos de tóner o tinta acumulada",
      "Registro de contador de páginas y nivel de consumibles",
    ],
  },
  UPS_ENERGIA: {
    label: "UPS / Respaldo eléctrico (Trimestral - 90d)",
    recurrenceDays: 90,
    description:
      "Inspección preventiva de respaldo eléctrico: prueba controlada de baterías, voltajes de entrada/salida y ajuste de bornes.",
    checklist: [
      "Ejecutar autoprueba controlada de descarga de baterías",
      "Medir voltajes de entrada, salida y porcentaje de carga",
      "Inspeccionar estado físico de baterías (temperatura / sulfatación)",
      "Verificar apriete de bornes y alarmas sonoras/visuales",
    ],
  },
};

export function clampRecurrenceDays(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const num = Math.round(Number(value));
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.min(1095, Math.max(7, num));
}

export function computeNextMaintenanceDate(baseDate: Date, recurrenceDays: number): Date {
  const days = Math.max(1, Math.round(recurrenceDays));
  const next = new Date(baseDate.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function normalizeChecklist(raw: unknown): ChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ChecklistItem[] = [];
  for (const entry of raw) {
    if (entry && typeof entry === "object" && "label" in entry) {
      const label = String((entry as { label: unknown }).label ?? "").trim();
      if (!label) continue;
      const done = Boolean((entry as { done?: unknown }).done);
      items.push({ label, done });
    }
  }
  return items;
}

export const CATEGORY_USEFUL_LIFE_YEARS: Record<string, number> = {
  COMPUTADORA: 4,
  SERVIDOR: 5,
  RED: 6,
  PERIFERICO: 4,
  TELEFONIA_IP: 5,
  OTRO: 5,
};

export type LifecycleRecommendation = "OK" | "OBSERVAR" | "REEMPLAZAR";

export interface AssetLifecycleEvaluation {
  usefulLifeYears: number;
  ageYears: number | null;
  bookValueUsd: number;
  depreciationPct: number;
  spendRatioPct: number;
  eolReached: boolean;
  recommendation: LifecycleRecommendation;
  reason: string;
}

export function evaluateAssetLifecycle(params: {
  category: string;
  purchaseDate: Date | null;
  purchaseCostUsd: number;
  cumulativeRepairUsd: number;
  now?: Date;
}): AssetLifecycleEvaluation {
  const { category, purchaseDate, now = new Date() } = params;
  const purchaseCostUsd = Math.max(0, Number(params.purchaseCostUsd) || 0);
  const cumulativeRepairUsd = Math.max(0, Number(params.cumulativeRepairUsd) || 0);
  const usefulLifeYears = CATEGORY_USEFUL_LIFE_YEARS[category] ?? 5;

  const ageYears =
    purchaseDate instanceof Date && !Number.isNaN(purchaseDate.getTime())
      ? Math.round(
          Math.max(
            0,
            (now.getTime() - purchaseDate.getTime()) / (365 * 24 * 60 * 60 * 1000)
          ) * 100
        ) / 100
      : null;

  const depreciationFraction =
    ageYears !== null ? Math.min(1, Math.max(0, ageYears / usefulLifeYears)) : 0;
  const bookValueUsd =
    Math.round(Math.max(0, purchaseCostUsd * (1 - depreciationFraction)) * 100) / 100;
  const depreciationPct = Math.round(depreciationFraction * 10000) / 100;
  const spendRatioPct =
    purchaseCostUsd > 0
      ? Math.round((cumulativeRepairUsd / purchaseCostUsd) * 10000) / 100
      : 0;
  const eolReached = ageYears !== null && ageYears >= usefulLifeYears;

  let recommendation: LifecycleRecommendation = "OK";
  let reason = "Operación normal dentro de parámetros de vida útil";

  if (purchaseCostUsd > 0 && spendRatioPct >= 50) {
    recommendation = "REEMPLAZAR";
    reason = `Gasto correctivo acumulado (${spendRatioPct.toFixed(0)}%) supera el 50% del valor de compra`;
  } else if (ageYears !== null && ageYears >= usefulLifeYears && spendRatioPct >= 20) {
    recommendation = "REEMPLAZAR";
    reason = `Vida útil cumplida (${ageYears.toFixed(1)}/${usefulLifeYears} años) con gasto de reparación de ${spendRatioPct.toFixed(0)}%`;
  } else if (ageYears !== null && ageYears >= usefulLifeYears + 1) {
    recommendation = "REEMPLAZAR";
    reason = `Excede por más de 1 año su vida útil estimada (${ageYears.toFixed(1)}/${usefulLifeYears} años)`;
  } else if (purchaseCostUsd > 0 && spendRatioPct >= 35) {
    recommendation = "OBSERVAR";
    reason = `Gasto acumulado en reparaciones elevado (${spendRatioPct.toFixed(0)}% del valor de compra)`;
  } else if (ageYears !== null && ageYears >= usefulLifeYears - 0.5) {
    recommendation = "OBSERVAR";
    reason = `Próximo o en fin de vida útil (${ageYears.toFixed(1)}/${usefulLifeYears} años)`;
  }

  return {
    usefulLifeYears,
    ageYears,
    bookValueUsd,
    depreciationPct,
    spendRatioPct,
    eolReached,
    recommendation,
    reason,
  };
}

export interface FleetLifecycleCandidate extends AssetLifecycleEvaluation {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  status: string;
  purchaseDate: string | null;
  purchaseCostUsd: number;
  cumulativeRepairUsd: number;
}

export interface FleetLifecycleReport {
  totalPurchaseUsd: number;
  totalBookValueUsd: number;
  totalDepreciationUsd: number;
  eolCount: number;
  replaceCount: number;
  observeCount: number;
  candidates: FleetLifecycleCandidate[];
}

function toUsd(amount: number, currency: string | null | undefined, exchangeRate: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (!currency || currency.toUpperCase() === "USD") return amount;
  return exchangeRate > 0 ? amount / exchangeRate : 0;
}

export async function buildFleetLifecycleReport(
  exchangeRate: number
): Promise<FleetLifecycleReport> {
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 1;

  const [assets, maintenances, stockMovements] = await Promise.all([
    prisma.asset.findMany({
      where: { status: { not: "DADO_DE_BAJA" } },
      select: {
        id: true,
        assetCode: true,
        name: true,
        category: true,
        status: true,
        purchaseDate: true,
        purchaseCost: true,
        currency: true,
      },
    }),
    prisma.maintenance.findMany({
      where: {
        cost: { not: null },
        asset: { status: { not: "DADO_DE_BAJA" } },
      },
      select: {
        assetId: true,
        cost: true,
        currency: true,
      },
    }),
    prisma.stockMovement.findMany({
      where: {
        type: "SALIDA",
        assetId: { not: null },
        asset: { status: { not: "DADO_DE_BAJA" } },
      },
      select: {
        assetId: true,
        quantity: true,
        item: {
          select: {
            unitCost: true,
            currency: true,
          },
        },
      },
    }),
  ]);

  const repairUsdByAsset = new Map<number, number>();

  for (const m of maintenances) {
    if (!m.cost) continue;
    const usd = toUsd(Number(m.cost), m.currency, safeRate);
    repairUsdByAsset.set(m.assetId, (repairUsdByAsset.get(m.assetId) ?? 0) + usd);
  }

  for (const sm of stockMovements) {
    if (!sm.assetId || !sm.item?.unitCost) continue;
    const lineTotal = Number(sm.item.unitCost) * sm.quantity;
    const usd = toUsd(lineTotal, sm.item.currency, safeRate);
    repairUsdByAsset.set(sm.assetId, (repairUsdByAsset.get(sm.assetId) ?? 0) + usd);
  }

  let totalPurchaseUsd = 0;
  let totalBookValueUsd = 0;
  let eolCount = 0;
  let replaceCount = 0;
  let observeCount = 0;
  const flagged: FleetLifecycleCandidate[] = [];
  const now = new Date();

  for (const a of assets) {
    const purchaseCostUsd =
      Math.round(
        toUsd(a.purchaseCost ? Number(a.purchaseCost) : 0, a.currency, safeRate) * 100
      ) / 100;
    const cumulativeRepairUsd =
      Math.round((repairUsdByAsset.get(a.id) ?? 0) * 100) / 100;

    const evalRes = evaluateAssetLifecycle({
      category: a.category,
      purchaseDate: a.purchaseDate,
      purchaseCostUsd,
      cumulativeRepairUsd,
      now,
    });

    totalPurchaseUsd += purchaseCostUsd;
    totalBookValueUsd += evalRes.bookValueUsd;
    if (evalRes.eolReached) eolCount++;
    if (evalRes.recommendation === "REEMPLAZAR") replaceCount++;
    else if (evalRes.recommendation === "OBSERVAR") observeCount++;

    if (evalRes.recommendation !== "OK") {
      flagged.push({
        id: a.id,
        assetCode: a.assetCode,
        name: a.name,
        category: a.category,
        status: a.status,
        purchaseDate: a.purchaseDate ? a.purchaseDate.toISOString() : null,
        purchaseCostUsd,
        cumulativeRepairUsd,
        ...evalRes,
      });
    }
  }

  flagged.sort((a, b) => {
    const rankA = a.recommendation === "REEMPLAZAR" ? 0 : 1;
    const rankB = b.recommendation === "REEMPLAZAR" ? 0 : 1;
    if (rankA !== rankB) return rankA - rankB;
    if (b.spendRatioPct !== a.spendRatioPct) return b.spendRatioPct - a.spendRatioPct;
    return (b.ageYears ?? -1) - (a.ageYears ?? -1);
  });

  const roundedPurchase = Math.round(totalPurchaseUsd * 100) / 100;
  const roundedBook = Math.round(totalBookValueUsd * 100) / 100;
  const roundedDep = Math.round(Math.max(0, roundedPurchase - roundedBook) * 100) / 100;

  return {
    totalPurchaseUsd: roundedPurchase,
    totalBookValueUsd: roundedBook,
    totalDepreciationUsd: roundedDep,
    eolCount,
    replaceCount,
    observeCount,
    candidates: flagged.slice(0, 50),
  };
}

export async function generateMonthlyExecutiveDigest(authorId?: number) {
  const now = new Date();
  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const monthNum = String(monthIdx + 1).padStart(2, "0");
  const yearMonth = `${year}-${monthNum}`;
  const compactYM = `${year}${monthNum}`;

  const monthStart = new Date(year, monthIdx, 1, 0, 0, 0, 0);
  const monthEnd = new Date(year, monthIdx + 1, 0, 23, 59, 59, 999);

  let resolvedAuthorId: number | null = authorId ?? null;
  if (!resolvedAuthorId) {
    const adminUser = await prisma.user.findFirst({
      where: { role: "ADMIN", active: true },
      orderBy: { id: "asc" },
      select: { id: true },
    });
    if (adminUser) {
      resolvedAuthorId = adminUser.id;
    } else {
      const anyUser = await prisma.user.findFirst({
        orderBy: { id: "asc" },
        select: { id: true },
      });
      resolvedAuthorId = anyUser?.id ?? null;
    }
  }

  const [
    totalAssets,
    operativeAssets,
    monthTickets,
    criticalChecksTotal,
    criticalChecksUp,
    costSummary,
  ] = await Promise.all([
    prisma.asset.count({ where: { status: { not: "DADO_DE_BAJA" } } }),
    prisma.asset.count({ where: { status: "OPERATIVO" } }),
    prisma.ticket.findMany({
      where: { createdAt: { gte: monthStart, lte: monthEnd } },
      select: {
        id: true,
        status: true,
        slaResolutionBreached: true,
      },
    }),
    prisma.monitorCheck.count({
      where: {
        checkedAt: { gte: monthStart, lte: monthEnd },
        asset: { isCritical: true },
      },
    }),
    prisma.monitorCheck.count({
      where: {
        checkedAt: { gte: monthStart, lte: monthEnd },
        up: true,
        asset: { isCritical: true },
      },
    }),
    buildAnnualCostSummary(year),
  ]);

  const lifecycle = await buildFleetLifecycleReport(costSummary.finance.exchangeRate);

  const ticketsTotal = monthTickets.length;
  const ticketsResolved = monthTickets.filter(
    (t) => t.status === "RESUELTO" || t.status === "CERRADO"
  ).length;
  const slaBreached = monthTickets.filter((t) => t.slaResolutionBreached).length;
  const slaCompliancePct =
    ticketsTotal > 0
      ? Math.round(((ticketsTotal - slaBreached) / ticketsTotal) * 1000) / 10
      : 100;

  const criticalUptimePct =
    criticalChecksTotal > 0
      ? Math.round((criticalChecksUp / criticalChecksTotal) * 10000) / 100
      : 100;

  const monthCostBucket = costSummary.monthly[monthIdx] ?? {
    usd: 0,
    local: 0,
    combinedUsd: 0,
  };

  const prefix = `DIG-${compactYM}-`;
  const existingCount = await prisma.report.count({
    where: { reportCode: { startsWith: prefix } },
  });

  let report = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    const seq = String(existingCount + 1 + attempt).padStart(2, "0");
    const reportCode = `${prefix}${seq}`;
    try {
      const summary = `Digest Ejecutivo Mensual de TI (${yearMonth}): ${operativeAssets}/${totalAssets} equipos operativos, cumplimiento SLA ${slaCompliancePct}%, disponibilidad crítica ${criticalUptimePct}%, ejecución mensual estimada $${monthCostBucket.combinedUsd.toLocaleString("es-ES")} USD y ${lifecycle.replaceCount} alerta(s) de reemplazo por ciclo de vida.`;

      const bodyContent = [
        `1. ESTADO DE LA FLOTA E INFRAESTRUCTURA`,
        `• Equipos activos: ${totalAssets} (${operativeAssets} operativos).`,
        `• Valor de adquisición de flota: $${lifecycle.totalPurchaseUsd.toLocaleString("es-ES")} USD.`,
        `• Valor actual en libros (depreciación lineal): $${lifecycle.totalBookValueUsd.toLocaleString("es-ES")} USD (Depreciación acumulada: $${lifecycle.totalDepreciationUsd.toLocaleString("es-ES")} USD).`,
        ``,
        `2. NIVELES DE SERVICIO Y DISPONIBILIDAD`,
        `• Cumplimiento de SLA del período: ${slaCompliancePct}% (${ticketsTotal} tickets creados, ${ticketsResolved} resueltos/cerrados, ${slaBreached} vencidos).`,
        `• Disponibilidad (Uptime) de equipos críticos monitoreados: ${criticalUptimePct}% (${criticalChecksUp}/${criticalChecksTotal} chequeos exitosos).`,
        ``,
        `3. EJECUCIÓN FINANCIERA DEL MES (${yearMonth})`,
        `• Costo mensual combinado estimado: $${monthCostBucket.combinedUsd.toLocaleString("es-ES")} USD.`,
        `• Desglose por moneda: $${monthCostBucket.usd.toLocaleString("es-ES")} USD + ${monthCostBucket.local.toLocaleString("es-ES")} ${costSummary.finance.localCurrency} (tasa: ${costSummary.finance.exchangeRate} ${costSummary.finance.localCurrency}/USD).`,
        ``,
        `4. PRONÓSTICO DE CICLO DE VIDA Y REEMPLAZO`,
        `• Equipos recomendados para REEMPLAZAR: ${lifecycle.replaceCount}.`,
        `• Equipos en OBSERVACIÓN: ${lifecycle.observeCount}.`,
        `• Equipos en fin de vida útil (EOL): ${lifecycle.eolCount}.`,
      ].join("\n");

      const recommendations =
        lifecycle.replaceCount > 0
          ? `Priorizar plan de renovación para ${lifecycle.replaceCount} equipo(s) con recomendación de reemplazo: ${lifecycle.candidates
              .filter((c) => c.recommendation === "REEMPLAZAR")
              .slice(0, 5)
              .map((c) => `${c.assetCode} (${c.name})`)
              .join(", ")}.`
          : "Mantener el cronograma de mantenimientos preventivos y monitoreo continuo de costos operativos.";

      report = await prisma.report.create({
        data: {
          reportCode,
          title: `Digest Ejecutivo de TI — ${yearMonth}`,
          recipient: "Dirección General y Jefatura de TI",
          reportType: "EJECUTIVO",
          periodFrom: monthStart,
          periodTo: monthEnd,
          summary,
          bodyContent,
          recommendations,
          metricsSnapshot: {
            yearMonth,
            totalAssets,
            operativeAssets,
            ticketsTotal,
            ticketsResolved,
            slaCompliancePct,
            criticalUptimePct,
            monthlyCostUsd: monthCostBucket.usd,
            monthlyCostLocal: monthCostBucket.local,
            monthlyCombinedUsd: monthCostBucket.combinedUsd,
            totalPurchaseUsd: lifecycle.totalPurchaseUsd,
            totalBookValueUsd: lifecycle.totalBookValueUsd,
            replaceCount: lifecycle.replaceCount,
            observeCount: lifecycle.observeCount,
            eolCount: lifecycle.eolCount,
          },
          authorId: resolvedAuthorId,
        },
      });
      break;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "P2002" && attempt < 9) continue;
      throw err;
    }
  }

  if (!report) {
    throw new Error("No se pudo generar un código único para el Digest Ejecutivo.");
  }

  await notify("RENEWAL_DUE", {
    title: `📊 Digest Ejecutivo de TI disponible (${yearMonth})`,
    body: `Flota: ${operativeAssets}/${totalAssets} operativos · SLA: ${slaCompliancePct}% · Uptime crítico: ${criticalUptimePct}% · Costo mes: $${monthCostBucket.combinedUsd.toLocaleString("es-ES")} USD · Alertas reemplazo: ${lifecycle.replaceCount}.`,
    urlPath: `/reportes/${report.id}`,
    forceEmail: true,
    dedupeKey: `digest:${yearMonth}`,
    dedupeSeconds: 86400 * 20,
  });

  return report;
}
