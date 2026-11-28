export interface StockLocation {
  id: number;
  name: string;
}

export interface StockItemLevel {
  locationId: number;
  quantity: number;
  location: StockLocation;
}

export interface StockItemRow {
  id: number;
  sku: string;
  name: string;
  category: string;
  unit: string;
  minStock: number;
  compatibleWith: string | null;
  unitCost: string | null;
  currency: string;
  totalQty: number;
  lowStock: boolean;
  levels: StockItemLevel[];
}

export type StockMovementType =
  | "ENTRADA"
  | "SALIDA"
  | "TRANSFERENCIA"
  | "AJUSTE";

export interface StockMovementTarget {
  item: StockItemRow;
  type: StockMovementType;
}

export interface AssetOption {
  id: number;
  assetCode: string;
  name: string;
}

export interface TicketOption {
  id: number;
  ticketCode: string;
  title: string;
}

export interface SupplierOption {
  id: number;
  name: string;
}
