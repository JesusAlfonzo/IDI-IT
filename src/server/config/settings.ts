import "server-only";
import { prisma } from "@server/db/prisma";
import { encryptSecret, decryptSecret, isEncryptedPayload } from "@server/security/crypto";
import { getCachedJson, setCachedJson, invalidateCache } from "@server/db/redis";

const SETTINGS_CACHE_PREFIX = "setting:";

export interface BusinessHoursConfig {
  days: number[]; // 0=Dom, 1=Lun .. 6=Sab
  startHour: number;
  endHour: number;
  holidays: string[]; // YYYY-MM-DD
}

export interface QuietHoursConfig {
  enabled: boolean;
  startHour: number;
  endHour: number;
}

export interface MonitorConfig {
  intervalSec: number;
  failThreshold: number;
  autoTicketCritical: boolean;
}

export interface FinanceConfig {
  localCurrency: string;
  exchangeRate: number; // Bs por 1 USD (0 = no convertir)
}

export interface NotifyEventsConfig {
  TICKET_NEW: boolean;
  TICKET_CRITICAL: boolean;
  SLA_WARNING: boolean;
  SLA_BREACH: boolean;
  HOST_DOWN: boolean;
  HOST_UP: boolean;
  DAILY_DIGEST: boolean;
  BACKUP_FAIL: boolean;
  RENEWAL_DUE: boolean;
  CONTRACT_NOTICE: boolean;
  STOCK_LOW: boolean;
  LICENSE_OVERUSE: boolean;
  PASSWORD_ROTATION: boolean;
  AGENT_NEW_ASSET: boolean;
  AGENT_HW_CHANGE: boolean;
  AGENT_DISK_ALERT: boolean;
  AGENT_AV_OFF: boolean;
  AGENT_UPTIME: boolean;
  IP_CONFLICT_OR_ROGUE: boolean;
}

export const DEFAULT_FINANCE_CONFIG: FinanceConfig = {
  localCurrency: "Bs",
  exchangeRate: 50,
};

export const DEFAULT_BUSINESS_HOURS: BusinessHoursConfig = {
  days: [1, 2, 3, 4, 5],
  startHour: 8,
  endHour: 17,
  holidays: [],
};

export const DEFAULT_QUIET_HOURS: QuietHoursConfig = {
  enabled: true,
  startHour: 22,
  endHour: 7,
};

export const DEFAULT_MONITOR_CONFIG: MonitorConfig = {
  intervalSec: 60,
  failThreshold: 3,
  autoTicketCritical: true,
};

export const DEFAULT_NOTIFY_EVENTS: NotifyEventsConfig = {
  TICKET_NEW: true,
  TICKET_CRITICAL: true,
  SLA_WARNING: true,
  SLA_BREACH: true,
  HOST_DOWN: true,
  HOST_UP: true,
  DAILY_DIGEST: true,
  BACKUP_FAIL: true,
  RENEWAL_DUE: true,
  CONTRACT_NOTICE: true,
  STOCK_LOW: true,
  LICENSE_OVERUSE: true,
  PASSWORD_ROTATION: true,
  AGENT_NEW_ASSET: true,
  AGENT_HW_CHANGE: true,
  AGENT_DISK_ALERT: true,
  AGENT_AV_OFF: true,
  AGENT_UPTIME: true,
  IP_CONFLICT_OR_ROGUE: true,
};

export async function getSettingRaw(key: string): Promise<string | null> {
  const cacheKey = `${SETTINGS_CACHE_PREFIX}${key}`;
  const cached = await getCachedJson<{ value: string | null }>(cacheKey);
  if (cached !== null) return cached.value;

  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row) {
    await setCachedJson(cacheKey, { value: null }, 60);
    return null;
  }

  let val = row.value;
  if (row.encrypted && isEncryptedPayload(val)) {
    try {
      val = decryptSecret(val);
    } catch {
      return null;
    }
  }

  await setCachedJson(cacheKey, { value: val }, 60);
  return val;
}

export async function getSettingJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await getSettingRaw(key);
  if (!raw) return fallback;
  try {
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export async function setSetting(
  key: string,
  value: unknown,
  options?: { secret?: boolean }
): Promise<void> {
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  const encrypted = Boolean(options?.secret);
  const stored = encrypted ? encryptSecret(serialized) : serialized;

  await prisma.setting.upsert({
    where: { key },
    update: { value: stored, encrypted },
    create: { key, value: stored, encrypted },
  });

  await invalidateCache(`${SETTINGS_CACHE_PREFIX}${key}`);
}

export async function deleteSetting(key: string): Promise<void> {
  await prisma.setting.deleteMany({ where: { key } });
  await invalidateCache(`${SETTINGS_CACHE_PREFIX}${key}`);
}
