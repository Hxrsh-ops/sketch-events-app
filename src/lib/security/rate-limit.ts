/**
 * Lightweight sliding-window rate limiter for public endpoints and server actions.
 *
 * Uses an in-memory bounded Map per serverless/runtime instance to throttle
 * automated abuse (registration spam, email outbox flooding, PDF generation DoS)
 * without requiring external Redis credentials to boot.
 */

interface RateLimitBucket {
  timestamps: number[];
}

const MAX_TRACKED_KEYS = 5000;
const buckets = new Map<string, RateLimitBucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  options: { limit: number; windowMs: number }
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - options.windowMs;

  let bucket = buckets.get(key);
  if (!bucket) {
    if (buckets.size >= MAX_TRACKED_KEYS) {
      // Evict oldest entry to prevent unbounded memory growth
      const firstKey = buckets.keys().next().value;
      if (firstKey !== undefined) {
        buckets.delete(firstKey);
      }
    }
    bucket = { timestamps: [] };
    buckets.set(key, bucket);
  }

  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= options.limit) {
    const oldestInWindow = bucket.timestamps[0] ?? now;
    const retryAfterMs = Math.max(1000, oldestInWindow + options.windowMs - now);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  bucket.timestamps.push(now);
  return {
    allowed: true,
    remaining: Math.max(0, options.limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function extractClientIp(
  headerGetter: (name: string) => string | null | undefined
): string {
  const forwarded = headerGetter("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headerGetter("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}
