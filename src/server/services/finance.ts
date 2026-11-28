import "server-only";
import type { BillingCycle } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import {
  getSettingJson,
  DEFAULT_FINANCE_CONFIG,
  type FinanceConfig,
} from "@server/config/settings";

export function annualizeAmount(
  amount: number,
  cycle: BillingCycle,
  itemDate?: Date | null,
  targetYear?: number
): number {
  if (!amount || amount <= 0) return 0;
  if (cycle === "MENSUAL") return amount * 12;
  if (cycle === "TRIMESTRAL") return amount * 4;
  if (cycle === "ANUAL") return amount;
  // UNICO: cuenta únicamente en el año de inicio/compra
  if (targetYear !== undefined && itemDate) {
    return itemDate.getFullYear() === targetYear ? amount : 0;
  }
  return amount;
}

export function convertToUsd(
  amount: number,
  currency: string,
  finance: FinanceConfig
): number {
  if (!amount) return 0;
  if (currency.toUpperCase() === "USD") return amount;
  if (finance.exchangeRate > 0) {
    return amount / finance.exchangeRate;
  }
  return 0;
}

export interface CurrencyTotals {
  USD: number;
  local: number; // Bs
  combinedUsd: number | null;
}

export function emptyCurrencyTotals(hasRate: boolean): CurrencyTotals {
  return { USD: 0, local: 0, combinedUsd: hasRate ? 0 : null };
}

export function addCost(
  bucket: CurrencyTotals,
  amount: number,
  currency: string,
  finance: FinanceConfig
): void {
  if (!amount || amount <= 0) return;
  if (currency.toUpperCase() === "USD") {
    bucket.USD = Math.round((bucket.USD + amount) * 100) / 100;
  } else {
    bucket.local = Math.round((bucket.local + amount) * 100) / 100;
  }
  if (bucket.combinedUsd !== null && finance.exchangeRate > 0) {
    const usdEq = convertToUsd(amount, currency, finance);
    bucket.combinedUsd = Math.round((bucket.combinedUsd + usdEq) * 100) / 100;
  }
}

export async function buildAnnualCostSummary(year: number) {
  const finance = await getSettingJson<FinanceConfig>(
    "finance.config",
    DEFAULT_FINANCE_CONFIG
  );
  const hasRate = finance.exchangeRate > 0;

  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31, 23, 59, 59, 999);

  const [licenses, contracts, stockEntries, maintenances, purchasedAssets] =
    await Promise.all([
      prisma.license.findMany({ include: { supplier: { select: { id: true, name: true } } } }),
      prisma.contract.findMany({ include: { supplier: { select: { id: true, name: true } } } }),
      prisma.stockMovement.findMany({
        where: {
          type: "ENTRADA",
          createdAt: { gte: yearStart, lte: yearEnd },
          unitCost: { not: null },
        },
        include: {
          item: { include: { supplier: { select: { id: true, name: true } } } },
        },
      }),
      prisma.maintenance.findMany({
        where: {
          scheduledDate: { gte: yearStart, lte: yearEnd },
          cost: { not: null },
        },
      }),
      prisma.asset.findMany({
        where: {
          purchaseDate: { gte: yearStart, lte: yearEnd },
          purchaseCost: { not: null },
        },
        include: { supplierRef: { select: { id: true, name: true } } },
      }),
    ]);

  const byType = {
    licenses: emptyCurrencyTotals(hasRate),
    contracts: emptyCurrencyTotals(hasRate),
    stock: emptyCurrencyTotals(hasRate),
    maintenances: emptyCurrencyTotals(hasRate),
    assets: emptyCurrencyTotals(hasRate),
    total: emptyCurrencyTotals(hasRate),
  };

  const supplierSpendUsd = new Map<string, { name: string; usd: number; local: number }>();
  const addSupplier = (name: string | null | undefined, amt: number, cur: string) => {
    if (!name || amt <= 0) return;
    const prev = supplierSpendUsd.get(name) || { name, usd: 0, local: 0 };
    if (cur.toUpperCase() === "USD") prev.usd += amt;
    else prev.local += amt;
    supplierSpendUsd.set(name, prev);
  };

  const monthlyUsd = Array.from({ length: 12 }, (_, idx) => ({
    monthIndex: idx,
    month: new Date(year, idx, 1).toLocaleDateString("es-ES", { month: "short" }),
    usd: 0,
    local: 0,
  }));

  // Licencias activas en el año
  for (const l of licenses) {
    if (!l.cost) continue;
    const raw = Number(l.cost);
    const annual = annualizeAmount(raw, l.billingCycle, l.startDate ?? l.createdAt, year);
    addCost(byType.licenses, annual, l.currency, finance);
    addCost(byType.total, annual, l.currency, finance);
    addSupplier(l.supplier?.name, annual, l.currency);

    const perMonth = annual / 12;
    for (let m = 0; m < 12; m++) {
      if (l.currency.toUpperCase() === "USD") monthlyUsd[m].usd += perMonth;
      else monthlyUsd[m].local += perMonth;
    }
  }

  // Contratos
  for (const c of contracts) {
    if (!c.cost) continue;
    if (c.startDate > yearEnd) continue;
    if (c.endDate && c.endDate < yearStart && !c.autoRenew) continue;
    const raw = Number(c.cost);
    const annual = annualizeAmount(raw, c.billingCycle, c.startDate, year);
    addCost(byType.contracts, annual, c.currency, finance);
    addCost(byType.total, annual, c.currency, finance);
    addSupplier(c.supplier?.name, annual, c.currency);

    const perMonth = annual / 12;
    for (let m = 0; m < 12; m++) {
      if (c.currency.toUpperCase() === "USD") monthlyUsd[m].usd += perMonth;
      else monthlyUsd[m].local += perMonth;
    }
  }

  // Compras de Stock
  for (const sm of stockEntries) {
    const unit = Number(sm.unitCost || 0);
    const lineTotal = unit * sm.quantity;
    const cur = sm.currency || sm.item.currency || "USD";
    addCost(byType.stock, lineTotal, cur, finance);
    addCost(byType.total, lineTotal, cur, finance);
    addSupplier(sm.item.supplier?.name, lineTotal, cur);
    const m = sm.createdAt.getMonth();
    if (cur.toUpperCase() === "USD") monthlyUsd[m].usd += lineTotal;
    else monthlyUsd[m].local += lineTotal;
  }

  // Mantenimientos
  for (const mt of maintenances) {
    const amt = Number(mt.cost || 0);
    addCost(byType.maintenances, amt, mt.currency || "USD", finance);
    addCost(byType.total, amt, mt.currency || "USD", finance);
    const m = mt.scheduledDate.getMonth();
    if ((mt.currency || "USD").toUpperCase() === "USD") monthlyUsd[m].usd += amt;
    else monthlyUsd[m].local += amt;
  }

  // Equipos comprados en el año
  for (const a of purchasedAssets) {
    const amt = Number(a.purchaseCost || 0);
    const cur = a.currency || "USD";
    addCost(byType.assets, amt, cur, finance);
    addCost(byType.total, amt, cur, finance);
    addSupplier(a.supplierRef?.name || a.supplier, amt, cur);
    if (a.purchaseDate) {
      const m = a.purchaseDate.getMonth();
      if (cur.toUpperCase() === "USD") monthlyUsd[m].usd += amt;
      else monthlyUsd[m].local += amt;
    }
  }

  const topSuppliers = [...supplierSpendUsd.values()]
    .map((s) => ({
      name: s.name,
      usd: Math.round(s.usd * 100) / 100,
      local: Math.round(s.local * 100) / 100,
      combinedUsd: hasRate
        ? Math.round((s.usd + s.local / finance.exchangeRate) * 100) / 100
        : s.usd,
    }))
    .sort((a, b) => b.combinedUsd - a.combinedUsd)
    .slice(0, 5);

  return {
    year,
    finance,
    byType,
    monthly: monthlyUsd.map((m) => ({
      ...m,
      usd: Math.round(m.usd * 100) / 100,
      local: Math.round(m.local * 100) / 100,
      combinedUsd: hasRate
        ? Math.round((m.usd + m.local / finance.exchangeRate) * 100) / 100
        : m.usd,
    })),
    topSuppliers,
  };
}
