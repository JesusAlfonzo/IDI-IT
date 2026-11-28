export type VaultVisibility = "COMPARTIDA" | "SOLO_ADMIN";

export interface AssetRef {
  id: number;
  assetCode: string;
  name: string;
}

export interface VaultFolderRow {
  id: number;
  name: string;
  _count: { items: number };
}

export interface VaultItemRow {
  id: number;
  folderId: number | null;
  title: string;
  kind: string;
  username: string | null;
  url: string | null;
  host: string | null;
  assetId: number | null;
  visibility: VaultVisibility;
  rotateEveryDays: number | null;
  daysSinceChange: number;
  rotationDue: boolean;
  lastViewedAt: string | null;
  folder: { id: number; name: string } | null;
  asset: AssetRef | null;
}

export interface VaultAccessHistoryEntry {
  id: number;
  userName: string | null;
  action: string;
  createdAt: string;
}

export interface RevealedData {
  secret: string;
  notes: string | null;
  secondsLeft: number;
  strength: { score: number; label: string };
  accessHistory: VaultAccessHistoryEntry[];
}

export interface WifiQrState {
  title: string;
  ssid: string;
  dataUrl: string;
}

export interface AccessHistoryModalState {
  title: string;
  rows: VaultAccessHistoryEntry[];
}
