/**
 * Rate-limiting module.
 *
 * Uses Upstash Redis when UPSTASH_REDIS_URL is configured.
 * Falls back to an in-memory Map for demo mode (single-process only).
 *
 * Returns a 429 NextResponse when the limit is exceeded, or null to continue.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

// ─── Tier configuration ─────────────────────────────────────────────────────

type Tier = "auth" | "checkout" | "search" | "review" | "ticket" | "default";

const LIMITS: Record<Tier, { requests: number; windowMs: number }> = {
  auth:     { requests: 10, windowMs: 60_000 },
  checkout: { requests: 5,  windowMs: 60_000 },
  search:   { requests: 60, windowMs: 60_000 },
  review:   { requests: 5,  windowMs: 3_600_000 },
  ticket:   { requests: 3,  windowMs: 3_600_000 },
  default:  { requests: 120, windowMs: 60_000 },
};

function getTier(pathname: string): Tier {
  if (pathname.includes("/api/auth/") || pathname.includes("/login") || pathname.includes("/signup")) return "auth";
  if (pathname.includes("/checkout")) return "checkout";
  if (pathname.includes("/search") || pathname.includes("/api/search")) return "search";
  if (pathname.includes("/api/reviews")) return "review";
  if (pathname.includes("/api/tickets") || pathname.includes("/contact")) return "ticket";
  return "default";
}

// ─── In-memory fallback store ───────────────────────────────────────────────

const memStore = new Map<string, { count: number; resetAt: number }>();

function memLimit(key: string, tier: Tier): boolean {
  const { requests, windowMs } = LIMITS[tier];
  const now = Date.now();
  const entry = memStore.get(key);

  if (!entry || entry.resetAt < now) {
    memStore.set(key, { count: 1, resetAt: now + windowMs });
    return false; // not limited
  }

  entry.count++;
  if (entry.count > requests) return true; // limited
  return false;
}

// ─── Upstash Ratelimit (lazy import) ────────────────────────────────────────

let upstashLimiter: ((key: string, tier: Tier) => Promise<boolean>) | null = null;

async function getUpstashLimiter() {
  if (upstashLimiter) return upstashLimiter;
  if (!process.env.UPSTASH_REDIS_URL || !process.env.UPSTASH_REDIS_TOKEN) return null;

  try {
    const { Ratelimit } = await import("@upstash/ratelimit");
    const { Redis } = await import("@upstash/redis");
    const redis = new Redis({
      url: process.env.UPSTASH_REDIS_URL,
      token: process.env.UPSTASH_REDIS_TOKEN,
    });

    const limiters: Record<Tier, InstanceType<typeof Ratelimit>> = {} as Record<Tier, InstanceType<typeof Ratelimit>>;
    for (const [tier, cfg] of Object.entries(LIMITS) as [Tier, typeof LIMITS[Tier]][]) {
      limiters[tier] = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(cfg.requests, `${cfg.windowMs}ms`),
        prefix: `rl:${tier}`,
      });
    }

    upstashLimiter = async (key: string, tier: Tier) => {
      const result = await limiters[tier].limit(key);
      return !result.success;
    };

    return upstashLimiter;
  } catch {
    return null;
  }
}

// ─── Public API ─────────────────────────────────────────────────────────────

/**
 * Returns a 429 NextResponse if the request is rate-limited, or null to allow.
 * Call this from the proxy before any other processing.
 *
 * Requests with no real client IP (x-forwarded-for and x-real-ip both
 * absent) are NOT limited: production platforms always set x-forwarded-for
 * for real client traffic, so a missing header means an internal/local
 * request (e.g. local e2e test runs against next start).
 */
export async function rateLimit(request: NextRequest): Promise<NextResponse | null> {
  const { pathname } = request.nextUrl;
  const tier = getTier(pathname);

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    request.headers.get("x-real-ip") ??
    "";

  // Internal requests are not limited: no IP header at all, or a
  // loopback address (next start populates x-forwarded-for with ::1
  // for local connections). Production platforms always provide the
  // real client IP here.
  const isLoopback = ip === "::1" || ip === "127.0.0.1" || ip === "localhost" || ip === "";
  if (isLoopback) return null;

  const key = `${ip}:${tier}`;

  let limited = false;

  const upstash = await getUpstashLimiter();
  if (upstash) {
    limited = await upstash(key, tier);
  } else {
    limited = memLimit(key, tier);
  }

  if (limited) {
    return new NextResponse("Too Many Requests", {
      status: 429,
      headers: { "Retry-After": "60" },
    });
  }

  return null;
}

/** True when running in production with no Redis URL configured. */
export function isRateLimitInDemoMode(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    !process.env.UPSTASH_REDIS_URL
  );
}
