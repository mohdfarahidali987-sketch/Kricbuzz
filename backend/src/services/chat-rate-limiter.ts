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
