import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";

export type RateLimitResult = {
  allowed: boolean;
  retryAfterMs: number;
};

export function createChatRateLimiter(options: {
  maxMessages?: number;
  windowMs?: number;
  now?: () => number;
} = {}) {
  const maxMessages = options.maxMessages ?? 5;
  const windowMs = options.windowMs ?? 10_000;
  const now = options.now ?? (() => Date.now());
  const buckets = new Map<string, number[]>();

  function check(key: string): RateLimitResult {
    const timestamp = now();
    const cutoff = timestamp - windowMs;
    const recent = (buckets.get(key) ?? []).filter((t) => t > cutoff);

    if (recent.length >= maxMessages) {
      const oldest = recent[0]!;
      const retryAfterMs = Math.max(1, oldest + windowMs - timestamp);
      buckets.set(key, recent);
      return { allowed: false, retryAfterMs };
    }

    recent.push(timestamp);
    buckets.set(key, recent);
    return { allowed: true, retryAfterMs: 0 };
  }

  function reset(key?: string) {
    if (key === undefined) buckets.clear();
    else buckets.delete(key);
  }

  return { check, reset };
}

export function createRedisChatRateLimiter(
  redisUrl: string,
  options: { maxMessages?: number; windowMs?: number } = {},
) {
  const maxMessages = options.maxMessages ?? 5;
  const windowMs = options.windowMs ?? 10_000;
  const redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
  const fallback = createChatRateLimiter({ maxMessages, windowMs });

  redis.on("error", () => {
    // Fall back to in-memory limiter when Redis is temporarily unavailable
  });

  async function check(key: string): Promise<RateLimitResult> {
    const now = Date.now();
    const cutoff = now - windowMs;
    const redisKey = `krikbuzz:chat:rl:${key}`;

    try {
      await redis.zremrangebyscore(redisKey, "-inf", cutoff);
      const count = await redis.zcard(redisKey);
      if (count >= maxMessages) {
        const oldest = await redis.zrange(redisKey, 0, 0, "WITHSCORES");
        const oldestTs = oldest.length >= 2 ? Number(oldest[1]) : now;
        const retryAfterMs = Math.max(1, oldestTs + windowMs - now);
        return { allowed: false, retryAfterMs };
      }

      const member = `${now}-${randomUUID()}`;
      await redis
        .multi()
        .zadd(redisKey, now, member)
        .pexpire(redisKey, windowMs)
        .exec();
      return { allowed: true, retryAfterMs: 0 };
    } catch {
      return fallback.check(key);
    }
  }

  async function close() {
    await redis.quit().catch(() => {});
  }

  return { check, close };
}
