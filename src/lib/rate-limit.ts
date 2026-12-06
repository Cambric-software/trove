/**
 * Rate limiting utility.
 *
 * Uses Upstash Redis when UPSTASH_REDIS_URL is set.
 * Falls back to an in-memory Map for single-process demo mode.
 */

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  reset?: number;
}

export type RateLimitTier =
  | "auth"       // 10 req/min
  | "checkout"   // 5 req/min
  | "search"     // 60 req/min
  | "review"     // 5 req/hour
  | "ticket";    // 3 req/hour

interface TierConfig {
  requests: number;
  windowMs: number;
}

const TIER_CONFIG: Record<RateLimitTier, TierConfig> = {
  auth: { requests: 10, windowMs: 60_000 },
  checkout: { requests: 5, windowMs: 60_000 },
  search: { requests: 60, windowMs: 60_000 },
  review: { requests: 5, windowMs: 3_600_000 },
  ticket: { requests: 3, windowMs: 3_600_000 },
};

// ─── In-memory fallback ────────────────────────────────────────────────────

interface InMemoryEntry {
  count: number;
  resetAt: number;
}

const inMemoryStore = new Map<string, InMemoryEntry>();

function inMemoryRateLimit(
  identifier: string,
  tier: RateLimitTier
): RateLimitResult {
  const { requests, windowMs } = TIER_CONFIG[tier];
  const key = `${tier}:${identifier}`;
  const now = Date.now();

  const entry = inMemoryStore.get(key);

  if (!entry || now > entry.resetAt) {
    inMemoryStore.set(key, { count: 1, resetAt: now + windowMs });
    return { success: true, remaining: requests - 1, reset: now + windowMs };
  }

  if (entry.count >= requests) {
    return { success: false, remaining: 0, reset: entry.resetAt };
  }

  entry.count++;
  return {
    success: true,
    remaining: requests - entry.count,
    reset: entry.resetAt,
  };
}

// ─── Main rate limit function ──────────────────────────────────────────────

/**
 * Rate limit a request by identifier and tier.
 *
 * @param identifier - IP address, user ID, or other unique token
 * @param tier - Rate limit tier (determines limits)
 */
export async function rateLimit(
  identifier: string,
  tier: RateLimitTier
): Promise<RateLimitResult> {
  const redisUrl = process.env.UPSTASH_REDIS_URL;
  const redisToken = process.env.UPSTASH_REDIS_TOKEN;

  if (!redisUrl || !redisToken) {
    // Demo mode: use in-memory store
    return inMemoryRateLimit(identifier, tier);
  }

  try {
    const { Ratelimit } = await import("@upstash/ratelimit");
    const { Redis } = await import("@upstash/redis");

    const redis = new Redis({ url: redisUrl, token: redisToken });
    const { requests, windowMs } = TIER_CONFIG[tier];

    const limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(requests, `${windowMs}ms`),
      prefix: `trove:rl:${tier}`,
    });

    const result = await limiter.limit(identifier);
    return {
      success: result.success,
      remaining: result.remaining,
      reset: result.reset,
    };
  } catch {
    // If Redis fails, fall back to in-memory (fail open to avoid blocking users)
    return inMemoryRateLimit(identifier, tier);
  }
}

/**
 * Returns true when rate limiting is in demo mode (in-memory).
 * Used by DemoBanner to show the production warning.
 */
export function isRateLimitInDemoMode(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    !process.env.UPSTASH_REDIS_URL
  );
}
