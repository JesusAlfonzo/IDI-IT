import Redis from "ioredis";

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

export const redis =
  globalForRedis.redis ??
  new Redis(redisUrl, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times) {
      if (times > 5) return null;
      return Math.min(times * 200, 1500);
    },
  });

redis.on("error", (err) => {
  if (process.env.NODE_ENV !== "test") {
    console.error("[Redis] Error de conexión:", err.message);
  }
});

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}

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
  const windowSeconds = 900; // 15 min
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

export async function recordFailedLogin(identifier: string): Promise<void> {
  const key = `ratelimit:login:${identifier}`;
  try {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, 900);
    }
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
