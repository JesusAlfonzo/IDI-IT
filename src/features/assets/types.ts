export interface DepartmentOption {
  id: number;
  name: string;
}

export interface EmployeeOption {
  id: number;
  fullName: string;
  department: { name: string } | null;
}

export interface SupplierOption {
  id: number;
  name: string;
}

export interface AssetLicenseOption {
  id: number;
  name: string;
  seatsAvailable: number;
}

export interface AssetAuditEntry {
  id: number;
  userName: string | null;
  action: string;
  changes: Record<string, { antes?: unknown; despues?: unknown }> | null;
  createdAt: string;
}

export interface AssetRow {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  subcategory: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  status: string;
  location: string | null;
  warrantyExpiry: string | null;
  specs: Record<string, string>;
  monitorEnabled?: boolean;
  hostState?: "UP" | "DOWN" | "UNKNOWN";
  isCritical?: boolean;
  department: { id: number; name: string } | null;
  assignedEmployee: { id: number; fullName: string } | null;
}

export interface AssetAgentSnapshot {
  loggedUser?: string | null;
  uptimeDays?: number | null;
  avName?: string | null;
  avActive?: boolean | null;
  bitlockerProtected?: boolean | null;
  minDiskFreePct?: number | null;
}

export interface AssetLicenseSeat {
  id: number;
  assignedAt: string;
  license: {
    id: number;
    name: string;
    vendor: string | null;
    licenseType: string;
    expiryDate: string | null;
  };
}

export interface AssetVaultItem {
  id: number;
  title: string;
  kind: string;
  username: string | null;
  url: string | null;
  host: string | null;
  visibility: string;
}

export interface AssetStockMovement {
  id: number;
  type: string;
  quantity: number;
  createdAt: string;
  item: { id: number; sku: string; name: string; unit: string };
  location: { name: string };
}

export interface AssetSoftwareItem {
  id: number;
  name: string;
  version: string | null;
  licenseType: string | null;
  licenseKey: string | null;
  expiryDate: string | null;
}

export interface AssetMaintenanceItem {
  id: number;
  type: string;
  status: string;
  scheduledDate: string;
  completedDate: string | null;
  description: string;
  technician: { name: string } | null;
}

export interface AssetTicketItem {
  id: number;
  ticketCode: string;
  title: string;
  priority: string;
  status: string;
  createdAt: string;
}

export interface AssetAssignmentItem {
  id: number;
  actaNumber: string;
  assignedDate: string;
  returnedDate: string | null;
  conditionNotes: string | null;
  employee: { fullName: string; department: { name: string } | null };
}

export interface AssetDetail {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  subcategory: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  status: string;
  location: string | null;
  specs: Record<string, string>;
  purchaseDate: string | null;
  warrantyExpiry: string | null;
  supplier: string | null;
  purchaseCost: string | null;
  notes: string | null;
  monitorEnabled?: boolean;
  monitorHost?: string | null;
  monitorMethod?: "PING" | "TCP" | "HTTP";
  monitorPort?: number | null;
  isCritical?: boolean;
  hostState?: "UP" | "DOWN" | "UNKNOWN";
  lastLatencyMs?: number | null;
  lastSeenAt?: string | null;
  department: { id: number; name: string } | null;
  assignedEmployee: { id: number; fullName: string; position: string | null } | null;
  supplierRef?: { id: number; name: string } | null;
  parentAsset?: { id: number; assetCode: string; name: string } | null;
  uplinkPort?: string | null;
  hostname?: string | null;
  agentLastSeenAt?: string | null;
  agentSnapshot?: AssetAgentSnapshot | null;
  currency?: string;
  licenseSeats?: AssetLicenseSeat[];
  vaultItems?: AssetVaultItem[];
  stockMovements?: AssetStockMovement[];
  software: AssetSoftwareItem[];
  maintenances: AssetMaintenanceItem[];
  tickets: AssetTicketItem[];
  assignments: AssetAssignmentItem[];
}
