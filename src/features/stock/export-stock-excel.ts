import { toast } from "sonner";
import type { StockItemRow, StockLocation } from "./types";

export async function exportStockExcel(
  items: StockItemRow[],
  locations: StockLocation[]
) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const invRows = items.map((it) => {
    const locCols: Record<string, number> = {};
    for (const l of locations) {
      locCols[l.name] =
        it.levels.find((lv) => lv.locationId === l.id)?.quantity ?? 0;
    }
    return {
      SKU: it.sku,
      Artículo: it.name,
      Compatible: it.compatibleWith || "",
      ...locCols,
      Total: it.totalQty,
      Mínimo: it.minStock,
      "Costo Unit.": it.unitCost ? Number(it.unitCost) : 0,
      Moneda: it.currency,
      "Valor Total": it.unitCost ? Number(it.unitCost) * it.totalQty : 0,
    };
  });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(invRows),
    "Stock Valorizado"
  );

  const shopping = items
    .filter((it) => it.lowStock)
    .map((it) => ({
      SKU: it.sku,
      Artículo: it.name,
      Disponible: it.totalQty,
      Mínimo: it.minStock,
      "Sugerido Comprar": Math.max(1, it.minStock * 2 - it.totalQty),
      Compatible: it.compatibleWith || "",
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      shopping.length ? shopping : [{ Info: "Todo sobre el mínimo" }]
    ),
    "Lista de Compras"
  );

  XLSX.writeFile(
    wb,
    `Stock_TI_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
  toast.success("Reporte de stock y lista de compras exportado");
}
