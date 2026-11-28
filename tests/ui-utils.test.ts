import test from "node:test";
import assert from "node:assert/strict";
import { cn, getBreadcrumbsFromPath } from "../src/lib/utils";

test("merges Tailwind classes cleanly via cn()", () => {
  assert.equal(cn("px-2 py-1", "px-4"), "py-1 px-4");
  assert.equal(
    cn("text-sm", false && "hidden", "font-medium"),
    "text-sm font-medium"
  );
});

test("generates Spanish breadcrumbs for root and nested routes", () => {
  assert.deepEqual(getBreadcrumbsFromPath("/"), [{ label: "Panel General" }]);

  const assetDetail = getBreadcrumbsFromPath("/equipos/42");
  assert.deepEqual(assetDetail, [
    { label: "Inicio", href: "/" },
    { label: "Inventario de Equipos", href: "/equipos" },
    { label: "Detalle #42", href: undefined },
  ]);

  const network = getBreadcrumbsFromPath("/red");
  assert.deepEqual(network, [
    { label: "Inicio", href: "/" },
    { label: "Mapa de Red e IPAM", href: undefined },
  ]);
});
