import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Raíz, scripts/, prisma/ y src/lib/ mantienen estructura limpia sin residuos ni archivos puente", () => {
  const root = process.cwd();

  // 1. Documentación principal presente y residuos eliminados
  assert.ok(fs.existsSync(path.join(root, "README.md")), "Falta README.md en la raíz");
  assert.ok(
    !fs.existsSync(path.join(root, "iniciar-sistema.bat")),
    "iniciar-sistema.bat no debe estar suelto en la raíz"
  );
  assert.ok(
    !fs.existsSync(path.join(root, "tsconfig.tsbuildinfo")),
    "tsconfig.tsbuildinfo no debe generarse en la raíz"
  );
  assert.ok(
    !fs.existsSync(path.join(root, "prisma/migraciones-datos")),
    "prisma/migraciones-datos debe estar eliminada"
  );

  // 2. scripts/ estandarizado
  const scriptsFiles = fs.readdirSync(path.join(root, "scripts")).sort();
  assert.deepEqual(scriptsFiles, [
    "db-deploy.mjs",
    "rotate-keys.ts",
    "setup-env.mjs",
    "start.bat",
    "start.sh",
    "worker.ts",
  ]);

  // 3. src/lib/ restringido únicamente a las 3 utilidades cliente/isomórficas
  const libFiles = fs.readdirSync(path.join(root, "src/lib")).sort();
  assert.deepEqual(libFiles, [
    "api-client.ts",
    "password-generator.ts",
    "utils.ts",
  ]);
});
