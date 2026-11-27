import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { notify } from "./notify";

const BACKUP_DIR = path.join(process.cwd(), "backups");
const UPLOADS_DIR = path.join(process.cwd(), "uploads");
const RETENTION_DAYS = 14;

export async function runDailyBackup(): Promise<{ ok: boolean; file?: string; error?: string }> {
  try {
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }

    const stamp = new Date().toISOString().slice(0, 10);
    const outPath = path.join(BACKUP_DIR, `idi_it_${stamp}.sql`);

    await new Promise<void>((resolve, reject) => {
      execFile(
        "docker",
        ["exec", "idi_it_postgres", "pg_dump", "-U", "idi_admin", "idi_it"],
        { maxBuffer: 50 * 1024 * 1024, timeout: 60_000 },
        (err, stdout) => {
          if (err) return reject(err);
          fs.writeFileSync(outPath, stdout, "utf8");
          resolve();
        }
      );
    });

    // Espejar documentos adjuntos (uploads/) dentro de backups/uploads_mirror
    if (fs.existsSync(UPLOADS_DIR)) {
      const mirrorDir = path.join(BACKUP_DIR, "uploads_mirror");
      fs.cpSync(UPLOADS_DIR, mirrorDir, { recursive: true, force: true });
    }

    // Limpiar respaldos SQL con más de 14 días
    const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
    for (const file of fs.readdirSync(BACKUP_DIR)) {
      if (!file.startsWith("idi_it_") || !file.endsWith(".sql")) continue;
      const full = path.join(BACKUP_DIR, file);
      const stat = fs.statSync(full);
      if (stat.mtimeMs < cutoff) {
        fs.unlinkSync(full);
      }
    }

    return { ok: true, file: outPath };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error desconocido";
    await notify("BACKUP_FAIL", {
      title: "⚠️ Falló el respaldo diario de la base de datos",
      body: `No se pudo generar el respaldo automático de PostgreSQL.\nDetalle: ${message}`,
      critical: true,
      dedupeKey: "backup-fail-daily",
      dedupeSeconds: 3600,
    });
    return { ok: false, error: message };
  }
}
