import "server-only";
import Redis from "ioredis";

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

const redisUrl = process.env.REDIS_URL?.trim() || "redis://localhost:6380";

function createRedisClient(): Redis {
  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    connectTimeout: 1500,
    enableReadyCheck: true,
    lazyConnect: true,
    retryStrategy(times) {
      return Math.min(times * 500, 15_000);
    },
  });

  let lastRedisErrorLogAt = 0;
  client.on("error", (err) => {
    if (process.env.NODE_ENV !== "test") {
      const now = Date.now();
      if (now - lastRedisErrorLogAt > 30_000) {
        lastRedisErrorLogAt = now;
        console.warn("[Redis] No disponible temporalmente (usando fallback local):", err.message);
      }
    }
  });

  return client;
}

export const redis = globalForRedis.redis ?? createRedisClient();
globalForRedis.redis = redis;

export const DASHBOARD_CACHE_KEY = "dashboard:summary";

export async function getCachedJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await redis.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function setCachedJson(
  key: string,
  value: unknown,
  ttlSeconds = 60
): Promise<void> {
  try {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    // Graceful fallback if Redis is temporarily unavailable
  }
}

export async function invalidateCache(...keys: string[]): Promise<void> {
  try {
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch {
    // Graceful fallback
  }
}

export async function checkLoginRateLimit(identifier: string): Promise<{
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}> {
  const key = `ratelimit:login:${identifier}`;
  const maxAttempts = 8;
  try {
    const current = await redis.get(key);
    const count = current ? parseInt(current, 10) : 0;
    if (count >= maxAttempts) {
      const ttl = await redis.ttl(key);
      return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(ttl, 60) };
    }
    return { allowed: true, remaining: maxAttempts - count, retryAfterSeconds: 0 };
  } catch {
    return { allowed: true, remaining: maxAttempts, retryAfterSeconds: 0 };
  }
}

const ATOMIC_RATE_LIMIT_LUA =
  "local c = redis.call('INCR', KEYS[1]); if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; local t = redis.call('TTL', KEYS[1]); if t < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]); t = tonumber(ARGV[1]); end; return {c, t}";

export async function atomicRateLimitIncr(
  key: string,
  ttlSeconds: number
): Promise<{ count: number; ttl: number }> {
  const res = (await redis.eval(
    ATOMIC_RATE_LIMIT_LUA,
    1,
    key,
    String(ttlSeconds)
  )) as [number | string, number | string];

  return {
    count: Number(res[0]),
    ttl: Number(res[1]),
  };
}

export async function recordFailedLogin(identifier: string): Promise<void> {
  const key = `ratelimit:login:${identifier}`;
  try {
    await atomicRateLimitIncr(key, 900);
  } catch {
    // ignore
  }
}

export async function clearFailedLogin(identifier: string): Promise<void> {
  try {
    await redis.del(`ratelimit:login:${identifier}`);
  } catch {
    // ignore
  }
}
