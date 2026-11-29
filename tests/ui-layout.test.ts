import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("Shell UI/UX está modularizado en src/components/layout y AppShell es ligero y fluido", () => {
  const layoutFiles = [
    "src/components/layout/nav-config.ts",
    "src/components/layout/AppSidebar.tsx",
    "src/components/layout/AppTopbar.tsx",
    "src/components/layout/QuickCreateMenu.tsx",
    "src/components/layout/MobileNavDrawer.tsx",
    "src/components/layout/PageTransition.tsx",
  ];

  for (const rel of layoutFiles) {
    assert.ok(
      fs.existsSync(path.join(root, rel)),
      `Falta el componente de layout modular: ${rel}`
    );
  }

  const appShell = fs.readFileSync(
    path.join(root, "src/components/AppShell.tsx"),
    "utf8"
  );
  const appShellLines = appShell.split("\n").length;
  assert.ok(
    appShellLines <= 260,
    `AppShell.tsx debe mantenerse ligero (<= 260 líneas), actual: ${appShellLines}`
  );
  assert.ok(
    !appShell.includes("max-w-7xl"),
    "AppShell.tsx no debe imponer la restricción rígida max-w-7xl por defecto"
  );
  assert.ok(
    appShell.includes("inset-panel") && appShell.includes("PageTransition"),
    "AppShell.tsx debe usar el contenedor Sidebar Inset y PageTransition"
  );
});

test("Pestañas de Configuración aprovechan el ancho completo sin límites estrechos max-w-2xl/3xl", () => {
  const settingsTabs = [
    "src/features/settings/components/TelegramSettingsTab.tsx",
    "src/features/settings/components/GmailSettingsTab.tsx",
    "src/features/settings/components/NotificationEventsTab.tsx",
    "src/features/settings/components/SlaSettingsTab.tsx",
    "src/features/settings/components/MonitorBackupTab.tsx",
    "src/features/settings/components/FinanceWarehousesTab.tsx",
  ];

  for (const rel of settingsTabs) {
    const content = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok(
      !content.includes("max-w-2xl") && !content.includes("max-w-3xl"),
      `${rel} aún contiene restricciones estrechas max-w-2xl o max-w-3xl`
    );
  }
});

test("Primitivos de carga ofrecen variantes TableLoadingSkeleton, CardListSkeleton y CardGridSkeleton", () => {
  const skeletonFile = fs.readFileSync(
    path.join(root, "src/components/shared/loading-skeleton.tsx"),
    "utf8"
  );
  for (const fn of [
    "PageLoadingSkeleton",
    "TableLoadingSkeleton",
    "CardListSkeleton",
    "CardGridSkeleton",
  ]) {
    assert.ok(
      skeletonFile.includes(`export function ${fn}`),
      `Falta ${fn} en loading-skeleton.tsx`
    );
  }
});

test("Navegación rápida: loading.tsx presente, Turbopack/optimizePackageImports activos y xlsx diferido", () => {
  assert.ok(
    fs.existsSync(path.join(root, "src/app/(dashboard)/loading.tsx")),
    "Falta src/app/(dashboard)/loading.tsx para streaming inmediato de rutas dinámicas"
  );

  const nextConfig = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");
  assert.ok(
    nextConfig.includes("optimizePackageImports") && nextConfig.includes("lucide-react"),
    "next.config.ts debe optimizar lucide-react con optimizePackageImports"
  );

  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.ok(
    pkg.scripts.dev.includes("--turbopack"),
    "El script dev debe incluir --turbopack"
  );

  const pagesAndFeatures = [
    "src/features/import/components/BulkImportDialog.tsx",
    "src/features/stock/export-stock-excel.ts",
    "src/app/(dashboard)/equipos/page.tsx",
    "src/app/(dashboard)/mantenimientos/page.tsx",
    "src/app/(dashboard)/auditoria/page.tsx",
    "src/app/(dashboard)/reportes/page.tsx",
    "src/app/(dashboard)/metricas/page.tsx",
    "src/app/(dashboard)/costos/page.tsx",
  ];

  for (const rel of pagesAndFeatures) {
    const content = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok(
      !/^import\s+.*from\s+["']xlsx["']/m.test(content),
      `${rel} no debe importar xlsx de forma estática en la carga inicial`
    );
  }
});
