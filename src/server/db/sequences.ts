import "server-only";

const prefixQueues = new Map<string, Promise<unknown>>();

/**
 * Serializa operaciones concurrentes sobre una misma secuencia dentro del proceso actual
 * (por ejemplo, múltiples hosts cayendo en el mismo ciclo de Promise.allSettled).
 */
export async function withSequenceLock<T>(
  lockName: string,
  fn: () => Promise<T>
): Promise<T> {
  const previous = prefixQueues.get(lockName) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  prefixQueues.set(lockName, chained);

  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (prefixQueues.get(lockName) === chained) {
      prefixQueues.delete(lockName);
    }
  }
}

export function isPrismaUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const maybe = err as { code?: unknown; name?: unknown };
  return (
    maybe.code === "P2002" ||
    (maybe.name === "PrismaClientKnownRequestError" && maybe.code === "P2002")
  );
}

/**
 * Genera e inserta una entidad con código secuencial único de forma segura ante concurrencia
 * tanto intra-proceso (mutex por prefijo) como multi-proceso (reintento automático ante P2002).
 */
export async function createWithSequentialCode<T>(opts: {
  lockName: string;
  maxAttempts?: number;
  generateCode: (attemptOffset: number) => Promise<string>;
  createRecord: (code: string) => Promise<T>;
}): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 10;

  return withSequenceLock(opts.lockName, async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const code = await opts.generateCode(attempt);
      try {
        return await opts.createRecord(code);
      } catch (err) {
        if (isPrismaUniqueConstraintError(err) && attempt < maxAttempts - 1) {
          lastError = err;
          continue;
        }
        throw err;
      }
    }
    throw lastError ?? new Error(`No se pudo asignar código único (${opts.lockName})`);
  });
}
