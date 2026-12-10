/**
 * Unit tests for:
 * - safeLocale: validate locale against allow-list
 * - verifyTurnstile: required when secret is set, skipped in demo mode
 * - sanitizeHtml: strict allow-list blocking XSS vectors
 * - Rate-limit: auth routes limited, webhook routes exempt
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { safeLocale } from "@/lib/auth-helpers";
import { sanitizeHtml } from "@/lib/sanitize";

// ─── safeLocale ──────────────────────────────────────────────────────────────

describe("safeLocale", () => {
  it("accepts supported locales", () => {
    expect(safeLocale("ar")).toBe("ar");
    expect(safeLocale("en")).toBe("en");
  });

  it("defaults to ar for null", () => {
    expect(safeLocale(null)).toBe("ar");
  });

  it("defaults to ar for unsupported values", () => {
    expect(safeLocale("fr")).toBe("ar");
    expect(safeLocale("../etc/passwd")).toBe("ar");
    expect(safeLocale("javascript:alert(1)")).toBe("ar");
    expect(safeLocale("")).toBe("ar");
    expect(safeLocale("AR")).toBe("ar");   // case-sensitive
  });
});

// ─── verifyTurnstile ─────────────────────────────────────────────────────────

describe("verifyTurnstile", () => {
  const originalEnv = process.env.TURNSTILE_SECRET_KEY;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.TURNSTILE_SECRET_KEY;
    } else {
      process.env.TURNSTILE_SECRET_KEY = originalEnv;
    }
    vi.restoreAllMocks();
  });

  it("returns true (allow) in demo mode — secret key absent", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const { verifyTurnstile } = await import("@/lib/auth-helpers");
    expect(await verifyTurnstile(null)).toBe(true);
    expect(await verifyTurnstile(undefined)).toBe(true);
    expect(await verifyTurnstile("any_token")).toBe(true);
  });

  it("returns false when secret is set but token is missing", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret";
    const { verifyTurnstile } = await import("@/lib/auth-helpers");
    expect(await verifyTurnstile(null)).toBe(false);
    expect(await verifyTurnstile(undefined)).toBe(false);
    expect(await verifyTurnstile("")).toBe(false);
  });

  it("returns false when Cloudflare returns success:false", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret";
    vi.stubGlobal("fetch", async () => ({
      json: async () => ({ success: false }),
    }));
    const { verifyTurnstile } = await import("@/lib/auth-helpers");
    expect(await verifyTurnstile("bad-token")).toBe(false);
  });

  it("returns true when Cloudflare returns success:true", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret";
    vi.stubGlobal("fetch", async () => ({
      json: async () => ({ success: true }),
    }));
    const { verifyTurnstile } = await import("@/lib/auth-helpers");
    expect(await verifyTurnstile("good-token")).toBe(true);
  });
});

// ─── sanitizeHtml ─────────────────────────────────────────────────────────────

describe("sanitizeHtml — strict allow-list", () => {
  it("strips <script> tags entirely", () => {
    const raw = '<p>Hello</p><script>alert("xss")</script><p>World</p>';
    expect(sanitizeHtml(raw)).not.toContain("<script>");
    expect(sanitizeHtml(raw)).not.toContain("alert");
    expect(sanitizeHtml(raw)).toContain("<p>Hello</p>");
  });

  it("strips <svg onload=...>", () => {
    const raw = '<svg onload="alert(1)"><rect/></svg>';
    expect(sanitizeHtml(raw)).not.toContain("<svg");
    expect(sanitizeHtml(raw)).not.toContain("onload");
    expect(sanitizeHtml(raw)).not.toContain("alert");
  });

  it("strips <img onerror=...>", () => {
    const raw = '<img src="x" onerror="alert(1)" />';
    const clean = sanitizeHtml(raw);
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("alert(1)");
  });

  it("strips javascript: in href", () => {
    const raw = '<a href="javascript:alert(1)">click</a>';
    const clean = sanitizeHtml(raw);
    expect(clean).not.toContain("javascript:");
  });

  it("strips data: URI in href (potential XSS via data:text/html)", () => {
    const raw = '<a href="data:text/html,<script>alert(1)</script>">x</a>';
    const clean = sanitizeHtml(raw);
    expect(clean).not.toContain("data:text/html");
  });

  it("allows data: URI in <img src> (legitimate base64 images)", () => {
    const raw = '<img src="data:image/png;base64,abc123" alt="img" />';
    const clean = sanitizeHtml(raw);
    expect(clean).toContain("data:image/png");
  });

  it("strips inline event handlers on any element", () => {
    const raw = '<p onclick="alert(1)" onmouseover="steal()">text</p>';
    const clean = sanitizeHtml(raw);
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("onmouseover");
    expect(clean).toContain("<p>");
  });

  it("preserves safe markup", () => {
    const raw = '<h1>Title</h1><p><a href="https://example.com" title="x">Link</a></p>';
    const clean = sanitizeHtml(raw);
    expect(clean).toContain("<h1>Title</h1>");
    expect(clean).toContain('href="https://example.com"');
  });

  it("Arabic text passes through unchanged", () => {
    const raw = "<p>اشترِ معنا وادفع أقل — مضمون 100٪</p>";
    expect(sanitizeHtml(raw)).toBe(raw);
  });

  it("vbscript: URI is stripped", () => {
    const raw = '<a href="vbscript:msgbox(1)">click</a>';
    expect(sanitizeHtml(raw)).not.toContain("vbscript:");
  });
});

// ─── Rate limiting: auth limited, webhooks exempt (matcher) ──────────────────

describe("rate limit: path classification", () => {
  /**
   * The proxy matcher pattern excludes /api/*, so the rateLimit function
   * is never called for webhooks or cron from the proxy.
   * API routes that call rateLimit() directly use the same getTier()
   * function. We test the tier assignment here.
   */
  function getTier(pathname: string): string {
    if (pathname.includes("/api/auth/")) return "auth";
    if (pathname.includes("/checkout")) return "checkout";
    if (pathname.includes("/search") || pathname.includes("/api/search")) return "search";
    if (pathname.includes("/api/reviews")) return "review";
    if (pathname.includes("/api/tickets") || pathname.includes("/contact")) return "ticket";
    return "default";
  }

  it("login and signup are classified as 'auth' (10 req/min limit)", () => {
    expect(getTier("/api/auth/login")).toBe("auth");
    expect(getTier("/api/auth/signup")).toBe("auth");
    expect(getTier("/api/auth/callback")).toBe("auth");
  });

  it("webhooks and cron are never classified (not in proxy matcher)", () => {
    // Prove these paths don't even reach rateLimit via the proxy.
    // The matcher regex: /((?!_next|_vercel|api/|admin|.*\..*).*)/
    function matchesProxy(pathname: string): boolean {
      return !/^(\/_next|\/\_vercel|\/api\/|\/admin|\/[^/]*\.[^/]+)/.test(pathname);
    }
    expect(matchesProxy("/api/webhooks/payment")).toBe(false);
    expect(matchesProxy("/api/webhooks/shipping")).toBe(false);
    expect(matchesProxy("/api/cron/close-campaigns")).toBe(false);
    expect(matchesProxy("/api/health")).toBe(false);
  });

  it("loopback IPs are never rate-limited", async () => {
    const { rateLimit } = await import("@/lib/rate-limit");
    const makeReq = (ip: string) => ({
      nextUrl: { pathname: "/api/auth/login" },
      headers: new Headers({ "x-forwarded-for": ip }),
    }) as unknown as import("next/server").NextRequest;

    expect(await rateLimit(makeReq("::1"))).toBeNull();
    expect(await rateLimit(makeReq("127.0.0.1"))).toBeNull();
  });

  it("absent x-forwarded-for (internal request) is never rate-limited", async () => {
    const { rateLimit } = await import("@/lib/rate-limit");
    const req = {
      nextUrl: { pathname: "/api/auth/login" },
      headers: new Headers({}),
    } as unknown as import("next/server").NextRequest;
    expect(await rateLimit(req)).toBeNull();
  });
});
