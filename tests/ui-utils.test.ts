import { describe, it, expect } from "vitest";
import { cn, getBreadcrumbsFromPath } from "@/lib/utils";

describe("UI Utils (shadcn standardization)", () => {
  it("merges Tailwind classes cleanly via cn()", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
    expect(cn("text-sm", false && "hidden", "font-medium")).toBe(
      "text-sm font-medium"
    );
  });

  it("generates Spanish breadcrumbs for root and nested routes", () => {
    expect(getBreadcrumbsFromPath("/")).toEqual([{ label: "Panel General" }]);

    const assetDetail = getBreadcrumbsFromPath("/equipos/42");
    expect(assetDetail).toEqual([
      { label: "Inicio", href: "/" },
      { label: "Inventario de Equipos", href: "/equipos" },
      { label: "Detalle #42", href: undefined },
    ]);

    const network = getBreadcrumbsFromPath("/red");
    expect(network).toEqual([
      { label: "Inicio", href: "/" },
      { label: "Mapa de Red e IPAM", href: undefined },
    ]);
  });
});
