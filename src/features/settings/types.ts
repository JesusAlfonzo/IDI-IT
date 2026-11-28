export interface SlaPolicy {
  priority: "CRITICA" | "ALTA" | "MEDIA" | "BAJA";
  responseMinutes: number;
  resolutionMinutes: number;
  businessHoursOnly: boolean;
}

export interface NotifLog {
  id: number;
  channel: string;
  event: string;
  recipient: string;
  message: string;
  success: boolean;
  error: string | null;
  createdAt: string;
}

export interface StockLocationRow {
  id: number;
  name: string;
  details: string | null;
}

export interface QuietHoursConfig {
  enabled: boolean;
  startHour: number;
  endHour: number;
}

export interface BusinessHoursConfig {
  days: number[];
  startHour: number;
  endHour: number;
  holidays: string[];
}

export interface MonitorConfig {
  intervalSec: number;
  failThreshold: number;
  autoTicketCritical: boolean;
}

export interface FinanceConfig {
  localCurrency: string;
  exchangeRate: number;
}

export type TestChannel = "TELEGRAM" | "EMAIL" | "BACKUP";

export type SaveSettingsHandler = (
  payload: Record<string, unknown>,
  okMsg?: string
) => Promise<boolean>;

export type TestChannelHandler = (channel: TestChannel) => Promise<void>;

export interface SettingsState {
  tgConfigured: boolean;
  tgUsername: string;
  myTgLinked: boolean;
  smtpUser: string;
  smtpConfigured: boolean;
  notifyEvents: Record<string, boolean>;
  quietHours: QuietHoursConfig;
  slaPolicies: SlaPolicy[];
  businessHours: BusinessHoursConfig;
  holidaysText: string;
  monitorConfig: MonitorConfig;
  financeConfig: FinanceConfig;
  locations: StockLocationRow[];
  logs: NotifLog[];
}

export const INITIAL_SETTINGS_STATE: SettingsState = {
  tgConfigured: false,
  tgUsername: "",
  myTgLinked: false,
  smtpUser: "",
  smtpConfigured: false,
  notifyEvents: {},
  quietHours: {
    enabled: true,
    startHour: 22,
    endHour: 7,
  },
  slaPolicies: [],
  businessHours: {
    days: [1, 2, 3, 4, 5],
    startHour: 8,
    endHour: 17,
    holidays: [],
  },
  holidaysText: "",
  monitorConfig: {
    intervalSec: 60,
    failThreshold: 3,
    autoTicketCritical: true,
  },
  financeConfig: {
    localCurrency: "Bs",
    exchangeRate: 50,
  },
  locations: [],
  logs: [],
};
