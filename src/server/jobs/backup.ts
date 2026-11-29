import "server-only";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Transform, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { StringDecoder } from "node:string_decoder";
import { createGunzip, createGzip } from "node:zlib";
import { notify } from "@server/jobs/notify";
import { getServerEnv, parseDatabaseUrl } from "@/server/config/env";
import { AppError } from "@/server/http/api-handler";

const BACKUP_DIR = path.join(process.cwd(), "backups");
const UPLOADS_DIR = path.join(process.cwd(), "uploads");
export const BACKUP_RETENTION_DAYS = 14;
const DUMP_TIMEOUT_MS = 300_000;
const MAX_STDERR_BYTES = 8 * 1024;
const VERIFICATION_LOG_FILE = "verification-log.json";

const BACKUP_FILENAME_RE = /^idi_it_\d{4}-\d{2}-\d{2}(?:_\d{6})?\.sql(?:\.gz)?$/;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
const CREATE_TABLE_RE =
  /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:(?:"?[a-zA-Z0-9_]+"?\.)?"?([a-zA-Z0-9_]+)"?)/i;
const REQUIRED_CORE_TABLES = ["users", "assets", "tickets"] as const;

export interface BackupVerificationRecord {
  verifiedAt: string;
  ok: boolean;
  sha256: string;
  tablesDetected: number;
  uncompressedBytes: number;
  error?: string;
}

export interface BackupFileEntry {
  fileName: string;
  sizeBytes: number;
  sizeKb: number;
  createdAt: string;
  compressed: boolean;
  sha256: string | null;
  verification: BackupVerificationRecord | null;
}

export interface DailyBackupResult {
  ok: boolean;
  file?: string;
  filePath?: string;
  fileName?: string;
  sizeBytes?: number;
  sizeKb?: number;
  sha256?: string;
  error?: string;
}

function formatBackupTimestamp(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_` +
    `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  );
}

/**
 * Valida estrictamente el nombre de un archivo de respaldo SQL/Gzip.
 * Bloquea traversal (..), separadores (/ o \), archivos ocultos, logs y claves.
 */
export function isValidBackupFileName(fileName: string): boolean {
  if (
    typeof fileName !== "string" ||
    fileName.length === 0 ||
    fileName.length > 128 ||
    fileName.includes("\0") ||
    fileName.includes("\n") ||
    fileName.includes("\r")
  ) {
    return false;
  }
  return BACKUP_FILENAME_RE.test(fileName);
}

/**
 * Resuelve la ruta absoluta segura dentro de backups/ o lanza AppError 400.
 */
export function resolveSafeBackupPath(fileName: string): string {
  if (!isValidBackupFileName(fileName)) {
    throw new AppError(
      "Nombre de archivo de respaldo inválido o no permitido.",
      400,
      "VALIDATION_ERROR",
      { extra: { reason: "INVALID_BACKUP_NAME" } }
    );
  }

  const baseDir = path.resolve(BACKUP_DIR);
  const resolved = path.resolve(baseDir, fileName);
  const relative = path.relative(baseDir, resolved);

  if (
    !relative ||
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    path.dirname(resolved) !== baseDir
  ) {
    throw new AppError(
      "Ruta de archivo fuera del directorio de respaldos.",
      400,
      "VALIDATION_ERROR",
      { extra: { reason: "INVALID_BACKUP_NAME" } }
    );
  }

  return resolved;
}

async function writeSha256Sidecar(fullPath: string, sha256: string): Promise<void> {
  const fileName = path.basename(fullPath);
  await fsp.writeFile(`${fullPath}.sha256`, `${sha256}  ${fileName}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}

async function readStoredSha256(fullPath: string): Promise<string | null> {
  try {
    const raw = await fsp.readFile(`${fullPath}.sha256`, "utf8");
    const token = raw.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
    return SHA256_HEX_RE.test(token) ? token : null;
  } catch {
    return null;
  }
}

export async function getOrComputeBackupSha256(fullPath: string): Promise<string | null> {
  const existing = await readStoredSha256(fullPath);
  if (existing) return existing;

  try {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(fullPath);
    for await (const chunk of stream) {
      hash.update(chunk as Buffer);
    }
    const digest = hash.digest("hex");
    await writeSha256Sidecar(fullPath, digest).catch(() => undefined);
    return digest;
  } catch {
    return null;
  }
}

async function readVerificationLog(): Promise<Record<string, BackupVerificationRecord>> {
  const logPath = path.join(BACKUP_DIR, VERIFICATION_LOG_FILE);
  try {
    const raw = await fsp.readFile(logPath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, BackupVerificationRecord>;
  } catch {
    return {};
  }
}

async function writeVerificationLog(
  records: Record<string, BackupVerificationRecord>
): Promise<void> {
  await fsp.mkdir(BACKUP_DIR, { recursive: true });
  const logPath = path.join(BACKUP_DIR, VERIFICATION_LOG_FILE);
  await fsp.writeFile(logPath, `${JSON.stringify(records, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}

async function runPgDumpStreamingGzip(
  outPath: string
): Promise<{ sha256: string; sizeBytes: number }> {
  const env = getServerEnv();
  const db = parseDatabaseUrl(env.DATABASE_URL);

  const child =
    env.USE_NATIVE_PG_DUMP === "1"
      ? spawn(
          "pg_dump",
          [
            "-h",
            db.host,
            "-p",
            String(db.port),
            "-U",
            db.user,
            "-d",
            db.database,
            "--no-owner",
            "--no-acl",
          ],
          {
            env: { ...process.env, PGPASSWORD: db.password },
            stdio: ["ignore", "pipe", "pipe"],
          }
        )
      : spawn(
          "docker",
          [
            "exec",
            "-i",
            env.POSTGRES_CONTAINER,
            "sh",
            "-c",
            'PGPASSWORD="$POSTGRES_PASSWORD" exec pg_dump -U "${POSTGRES_USER:-$1}" -d "${POSTGRES_DB:-$2}" --no-owner --no-acl',
            "sh",
            db.user,
            db.database,
          ],
          {
            stdio: ["ignore", "pipe", "pipe"],
          }
        );

  let stderrBuf = "";
  child.stderr.on("data", (chunk: Buffer) => {
    if (stderrBuf.length < MAX_STDERR_BYTES) {
      stderrBuf += chunk.toString("utf8").slice(0, MAX_STDERR_BYTES - stderrBuf.length);
    }
  });

  const exitPromise = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("Tiempo de espera agotado ejecutando pg_dump."));
    }, DUMP_TIMEOUT_MS);

    child.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.once("close", (code, signal) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve();
      } else {
        const detail = stderrBuf.trim();
        reject(
          new Error(
            detail ||
              `pg_dump finalizó con código ${code ?? "null"}${signal ? ` (${signal})` : ""}.`
          )
        );
      }
    });
  });

  const hash = crypto.createHash("sha256");
  let sizeBytes = 0;

  const sha256Transform = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      hash.update(chunk);
      sizeBytes += chunk.length;
      callback(null, chunk);
    },
  });

  try {
    await Promise.all([
      pipeline(
        child.stdout,
        createGzip({ level: 6 }),
        sha256Transform,
        fs.createWriteStream(outPath, { mode: 0o600 })
      ),
      exitPromise,
    ]);

    const sha256 = hash.digest("hex");
    await writeSha256Sidecar(outPath, sha256);
    return { sha256, sizeBytes };
  } catch (err) {
    await fsp.unlink(outPath).catch(() => undefined);
    await fsp.unlink(`${outPath}.sha256`).catch(() => undefined);
    throw err;
  }
}

async function pruneMirrorOrphans(srcDir: string, mirrorDir: string): Promise<void> {
  const entries = await fsp.readdir(mirrorDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const mirrorPath = path.join(mirrorDir, entry.name);
    const srcStat = await fsp.stat(srcPath).catch(() => null);

    if (!srcStat) {
      if (entry.isDirectory()) {
        await pruneMirrorDirectory(mirrorPath);
      } else {
        await fsp.unlink(mirrorPath).catch(() => undefined);
      }
    } else if (entry.isDirectory() && srcStat.isDirectory()) {
      await pruneMirrorOrphans(srcPath, mirrorPath);
    } else if (entry.isDirectory() !== srcStat.isDirectory()) {
      if (entry.isDirectory()) {
        await pruneMirrorDirectory(mirrorPath);
      } else {
        await fsp.unlink(mirrorPath).catch(() => undefined);
      }
      await fsp.cp(srcPath, mirrorPath, { recursive: true, force: true });
    }
  }
}

async function pruneMirrorDirectory(dirPath: string): Promise<void> {
  const entries = await fsp.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await pruneMirrorDirectory(fullPath);
    } else {
      await fsp.unlink(fullPath).catch(() => undefined);
    }
  }
  await fsp.rmdir(dirPath).catch(() => undefined);
}

async function syncUploadsMirror(srcDir: string, mirrorDir: string): Promise<void> {
  const srcStat = await fsp.stat(srcDir).catch(() => null);
  if (!srcStat || !srcStat.isDirectory()) {
    const mirrorStat = await fsp.stat(mirrorDir).catch(() => null);
    if (mirrorStat?.isDirectory()) {
      await pruneMirrorDirectory(mirrorDir);
    }
    return;
  }

  await fsp.mkdir(mirrorDir, { recursive: true });
  await fsp.cp(srcDir, mirrorDir, { recursive: true, force: true });
  await pruneMirrorOrphans(srcDir, mirrorDir);
}

async function pruneOrphanBackupArtifacts(): Promise<void> {
  const files = await fsp.readdir(BACKUP_DIR).catch(() => [] as string[]);
  const activeBackups = new Set(files.filter((f) => isValidBackupFileName(f)));

  for (const file of files) {
    if (!file.endsWith(".sha256")) continue;
    const baseName = file.slice(0, -".sha256".length);
    if (!activeBackups.has(baseName)) {
      await fsp.unlink(path.join(BACKUP_DIR, file)).catch(() => undefined);
    }
  }

  const verificationMap = await readVerificationLog();
  let modified = false;
  for (const key of Object.keys(verificationMap)) {
    if (!activeBackups.has(key)) {
      delete verificationMap[key];
      modified = true;
    }
  }
  if (modified) {
    await writeVerificationLog(verificationMap).catch(() => undefined);
  }
}

export async function listBackups(): Promise<BackupFileEntry[]> {
  const dirStat = await fsp.stat(BACKUP_DIR).catch(() => null);
  if (!dirStat || !dirStat.isDirectory()) {
    return [];
  }

  const names = await fsp.readdir(BACKUP_DIR);
  const validNames = names.filter((name) => isValidBackupFileName(name));
  const verificationMap = await readVerificationLog();

  const items: Array<BackupFileEntry & { mtimeMs: number }> = [];

  for (const fileName of validNames) {
    const fullPath = path.join(BACKUP_DIR, fileName);
    const stat = await fsp.stat(fullPath).catch(() => null);
    if (!stat || !stat.isFile()) continue;

    const sha256 = await getOrComputeBackupSha256(fullPath);
    const sizeBytes = stat.size;
    const sizeKb = sizeBytes > 0 ? Math.max(1, Math.round(sizeBytes / 1024)) : 0;

    items.push({
      fileName,
      sizeBytes,
      sizeKb,
      createdAt: stat.mtime.toISOString(),
      compressed: fileName.endsWith(".gz"),
      sha256,
      verification: verificationMap[fileName] ?? null,
      mtimeMs: stat.mtimeMs,
    });
  }

  items.sort((a, b) => b.mtimeMs - a.mtimeMs || b.fileName.localeCompare(a.fileName));

  return items.map(({ mtimeMs: _mtimeMs, ...entry }) => entry);
}

export async function deleteBackupFile(fileName: string): Promise<void> {
  const fullPath = resolveSafeBackupPath(fileName);
  const stat = await fsp.stat(fullPath).catch(() => null);
  if (!stat || !stat.isFile()) {
    throw new AppError(
      "El archivo de respaldo solicitado no existe.",
      404,
      "NOT_FOUND"
    );
  }

  await fsp.unlink(fullPath);
  await fsp.unlink(`${fullPath}.sha256`).catch(() => undefined);

  const verificationMap = await readVerificationLog();
  if (fileName in verificationMap) {
    delete verificationMap[fileName];
    await writeVerificationLog(verificationMap).catch(() => undefined);
  }
}

export async function verifyBackupIntegrity(
  fileName?: string
): Promise<BackupVerificationRecord & { fileName: string }> {
  let targetFileName = fileName;

  if (!targetFileName) {
    const dirStat = await fsp.stat(BACKUP_DIR).catch(() => null);
    if (!dirStat || !dirStat.isDirectory()) {
      throw new AppError(
        "No existen copias de respaldo disponibles para verificar.",
        404,
        "NOT_FOUND"
      );
    }

    const candidates: Array<{ name: string; mtimeMs: number }> = [];
    for (const entry of await fsp.readdir(BACKUP_DIR)) {
      if (!isValidBackupFileName(entry)) continue;
      const st = await fsp.stat(path.join(BACKUP_DIR, entry)).catch(() => null);
      if (st?.isFile()) {
        candidates.push({ name: entry, mtimeMs: st.mtimeMs });
      }
    }
    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));
    if (candidates.length === 0) {
      throw new AppError(
        "No existen copias de respaldo disponibles para verificar.",
        404,
        "NOT_FOUND"
      );
    }
    targetFileName = candidates[0]!.name;
  }

  const fullPath = resolveSafeBackupPath(targetFileName);
  const stat = await fsp.stat(fullPath).catch(() => null);
  if (!stat || !stat.isFile()) {
    throw new AppError(
      "El archivo de respaldo solicitado no existe.",
      404,
      "NOT_FOUND"
    );
  }

  const storedSha256 = await readStoredSha256(fullPath);
  const verifiedAt = new Date().toISOString();

  const persistAndAlertIfFailed = async (
    record: BackupVerificationRecord
  ): Promise<BackupVerificationRecord & { fileName: string }> => {
    const verificationMap = await readVerificationLog();
    verificationMap[targetFileName] = record;
    await writeVerificationLog(verificationMap);

    if (!record.ok) {
      await notify("BACKUP_FAIL", {
        title: "🚨 Falló la verificación de integridad del respaldo",
        body: `El archivo ${targetFileName} no superó la prueba de integridad y estructura SQL.\nDetalle: ${record.error || "Error desconocido"}`,
        urlPath: "/configuracion",
        critical: true,
        dedupeKey: `backup-verify-fail:${targetFileName}`,
        dedupeSeconds: 3600,
      }).catch((err) => {
        console.error("[Backup] Error notificando fallo de verificación:", err);
      });
    }

    return { fileName: targetFileName, ...record };
  };

  if (stat.size <= 128) {
    return persistAndAlertIfFailed({
      verifiedAt,
      ok: false,
      sha256: "",
      tablesDetected: 0,
      uncompressedBytes: 0,
      error: `Archivo de respaldo vacío o truncado (${stat.size} bytes).`,
    });
  }

  const hash = crypto.createHash("sha256");
  const hashPassThrough = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      hash.update(chunk);
      callback(null, chunk);
    },
  });

  let uncompressedBytes = 0;
  let hasHeader = false;
  let hasFooter = false;
  const detectedTables = new Set<string>();
  const decoder = new StringDecoder("utf8");
  let lineRemainder = "";

  const inspectLine = (rawLine: string) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    if (trimmed.includes("PostgreSQL database dump complete")) {
      hasFooter = true;
      return;
    }
    if (trimmed.includes("PostgreSQL database dump")) {
      hasHeader = true;
      return;
    }

    const tableMatch = CREATE_TABLE_RE.exec(trimmed);
    if (tableMatch?.[1]) {
      detectedTables.add(tableMatch[1].toLowerCase());
    }
  };

  const processDecodedText = (text: string) => {
    const combined = lineRemainder + text;
    const lines = combined.split("\n");
    const tail = lines.pop() ?? "";
    // Evitar crecimiento de memoria ante filas COPY extensas sin salto de línea
    lineRemainder = tail.length > 4096 ? tail.slice(-512) : tail;
    for (const line of lines) {
      inspectLine(line);
    }
  };

  const sqlInspector = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      uncompressedBytes += chunk.length;
      processDecodedText(decoder.write(chunk));
      callback();
    },
    final(callback) {
      const rest = decoder.end();
      if (rest) processDecodedText(rest);
      if (lineRemainder) {
        inspectLine(lineRemainder);
        lineRemainder = "";
      }
      callback();
    },
  });

  try {
    if (targetFileName.endsWith(".gz")) {
      await pipeline(
        fs.createReadStream(fullPath),
        hashPassThrough,
        createGunzip(),
        sqlInspector
      );
    } else {
      await pipeline(fs.createReadStream(fullPath), hashPassThrough, sqlInspector);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Archivo corrupto o ilegible";
    return persistAndAlertIfFailed({
      verifiedAt,
      ok: false,
      sha256: "",
      tablesDetected: detectedTables.size,
      uncompressedBytes,
      error: `Error leyendo o descomprimiendo el respaldo: ${message}`,
    });
  }

  const computedSha256 = hash.digest("hex");

  if (storedSha256 && storedSha256 !== computedSha256) {
    return persistAndAlertIfFailed({
      verifiedAt,
      ok: false,
      sha256: computedSha256,
      tablesDetected: detectedTables.size,
      uncompressedBytes,
      error:
        "Discrepancia de checksum SHA-256 respecto al archivo .sha256 almacenado.",
    });
  }

  if (!hasHeader) {
    return persistAndAlertIfFailed({
      verifiedAt,
      ok: false,
      sha256: computedSha256,
      tablesDetected: detectedTables.size,
      uncompressedBytes,
      error: "No se encontró la cabecera válida de volcado PostgreSQL (pg_dump).",
    });
  }

  const missingCore = REQUIRED_CORE_TABLES.filter((t) => !detectedTables.has(t));
  if (missingCore.length > 0) {
    return persistAndAlertIfFailed({
      verifiedAt,
      ok: false,
      sha256: computedSha256,
      tablesDetected: detectedTables.size,
      uncompressedBytes,
      error: `Faltan definiciones DDL de tablas críticas: ${missingCore.join(", ")}.`,
    });
  }

  if (!hasFooter) {
    return persistAndAlertIfFailed({
      verifiedAt,
      ok: false,
      sha256: computedSha256,
      tablesDetected: detectedTables.size,
      uncompressedBytes,
      error:
        "Volcado incompleto: no se encontró la marca final 'PostgreSQL database dump complete'.",
    });
  }

  if (!storedSha256) {
    await writeSha256Sidecar(fullPath, computedSha256).catch(() => undefined);
  }

  return persistAndAlertIfFailed({
    verifiedAt,
    ok: true,
    sha256: computedSha256,
    tablesDetected: detectedTables.size,
    uncompressedBytes,
  });
}

export async function runDailyBackup(): Promise<DailyBackupResult> {
  try {
    await fsp.mkdir(BACKUP_DIR, { recursive: true });

    const stamp = formatBackupTimestamp();
    const fileName = `idi_it_${stamp}.sql.gz`;
    const outPath = path.join(BACKUP_DIR, fileName);

    const { sha256, sizeBytes } = await runPgDumpStreamingGzip(outPath);
    const sizeKb = sizeBytes > 0 ? Math.max(1, Math.round(sizeBytes / 1024)) : 0;

    // Sincronizar documentos adjuntos (uploads/) dentro de backups/uploads_mirror
    const mirrorDir = path.join(BACKUP_DIR, "uploads_mirror");
    await syncUploadsMirror(UPLOADS_DIR, mirrorDir);

    // Limpiar respaldos SQL (.sql y .sql.gz) con más de 14 días y artefactos huérfanos
    const cutoff = Date.now() - BACKUP_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const files = await fsp.readdir(BACKUP_DIR);
    for (const file of files) {
      if (!isValidBackupFileName(file)) {
        continue;
      }
      const full = path.join(BACKUP_DIR, file);
      const stat = await fsp.stat(full).catch(() => null);
      if (stat && stat.mtimeMs < cutoff) {
        await fsp.unlink(full).catch(() => undefined);
        await fsp.unlink(`${full}.sha256`).catch(() => undefined);
      }
    }

    await pruneOrphanBackupArtifacts();

    return {
      ok: true,
      file: outPath,
      filePath: outPath,
      fileName,
      sizeBytes,
      sizeKb,
      sha256,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error desconocido";
    await notify("BACKUP_FAIL", {
      title: "⚠️ Falló el respaldo diario de la base de datos",
      body: `No se pudo generar el respaldo automático de PostgreSQL.\nDetalle: ${message}`,
      critical: true,
      dedupeKey: "backup-fail-daily",
      dedupeSeconds: 3600,
    }).catch(() => undefined);
    return { ok: false, error: message };
  }
}
