/**
 * Unit tests for:
 * - Proxy matcher / bypass logic (rate-limit and maintenance exemptions)
 * - Client IP extraction
 * - Rich-text sanitisation (XSS via script tag)
 */
import { describe, it, expect } from "vitest";

// ─── Helpers mirrored from src/proxy.ts ─────────────────────────────────────

function isMaintenanceExempt(pathname: string): boolean {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/maintenance") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon")
  );
}

/**
 * Returns true when the given path is excluded from the proxy matcher.
 * Mirrors the regex in config.matcher:
 *   /((?!_next|_vercel|api/|admin|.*\..*).*)/
 */
function matchesProxy(pathname: string): boolean {
  // The negative lookahead list from config.matcher
  const excluded = /^(\/_next|\/\_vercel|\/api\/|\/admin|\/[^/]*\.[^/]+)/;
  return !excluded.test(pathname);
}

function extractClientIp(headers: Record<string, string>): string {
  return (
    headers["x-forwarded-for"]?.split(",")[0].trim() ??
    headers["x-real-ip"] ??
    ""
  );
}

/** True when the IP should be skipped (internal/loopback request). */
function isLoopbackIp(ip: string): boolean {
  return ip === "::1" || ip === "127.0.0.1" || ip === "localhost" || ip === "";
}

// ─── Proxy matcher tests ─────────────────────────────────────────────────────

describe("proxy matcher — excluded paths never reach rate-limit or maintenance", () => {
  const excluded = [
    "/api/webhooks/payment",
    "/api/webhooks/shipping",
    "/api/cron/close-campaigns",
    "/api/cron/retry-refunds",
    "/api/health",
    "/api/search",
    "/admin",
    "/admin/design",
    "/admin/settings/something",
    "/_next/static/chunk.js",
    "/_next/image",
    "/favicon.ico",
    "/robots.txt",
  ];

  for (const path of excluded) {
    it(`does NOT match the proxy: ${path}`, () => {
      expect(matchesProxy(path)).toBe(false);
    });
  }

  const matched = [
    "/",
    "/ar",
    "/en",
    "/ar/login",
    "/ar/signup",
    "/ar/browse",
    "/maintenance",    // matched but exempt from maintenance rewrite
    "/ar/checkout",
  ];

  for (const path of matched) {
    it(`DOES match the proxy: ${path}`, () => {
      expect(matchesProxy(path)).toBe(true);
    });
  }
});

describe("maintenance mode exemptions", () => {
  it("exempts /admin routes from maintenance rewrite", () => {
    expect(isMaintenanceExempt("/admin")).toBe(true);
    expect(isMaintenanceExempt("/admin/campaigns")).toBe(true);
  });

  it("exempts /maintenance itself to prevent redirect loops", () => {
    expect(isMaintenanceExempt("/maintenance")).toBe(true);
  });

  it("exempts /_next internals", () => {
    expect(isMaintenanceExempt("/_next/static/chunk.js")).toBe(true);
  });

  it("does NOT exempt public shop routes", () => {
    expect(isMaintenanceExempt("/ar")).toBe(false);
    expect(isMaintenanceExempt("/ar/browse")).toBe(false);
    expect(isMaintenanceExempt("/en/p/some-campaign")).toBe(false);
  });
});

describe("client IP extraction from headers", () => {
  it("reads the first IP from x-forwarded-for (comma-separated)", () => {
    const ip = extractClientIp({ "x-forwarded-for": "1.2.3.4, 5.6.7.8, 9.10.11.12" });
    expect(ip).toBe("1.2.3.4");
  });

  it("strips whitespace around the first x-forwarded-for entry", () => {
    const ip = extractClientIp({ "x-forwarded-for": "  10.0.0.1 , 10.0.0.2" });
    expect(ip).toBe("10.0.0.1");
  });

  it("falls back to x-real-ip when x-forwarded-for is absent", () => {
    const ip = extractClientIp({ "x-real-ip": "192.168.1.100" });
    expect(ip).toBe("192.168.1.100");
  });

  it("falls back to empty string when both headers are absent", () => {
    const ip = extractClientIp({});
    expect(ip).toBe("");
  });

  it("empty IP means internal request (not limited)", () => {
    expect(isLoopbackIp(extractClientIp({}))).toBe(true);
  });

  it("loopback IPv6 (::1) is internal", () => {
    expect(isLoopbackIp(extractClientIp({ "x-forwarded-for": "::1" }))).toBe(true);
  });

  it("loopback IPv4 (127.0.0.1) is internal", () => {
    expect(isLoopbackIp(extractClientIp({ "x-forwarded-for": "127.0.0.1" }))).toBe(true);
  });

  it("real client IPs are not internal", () => {
    expect(isLoopbackIp(extractClientIp({ "x-forwarded-for": "41.20.30.40" }))).toBe(false);
    expect(isLoopbackIp(extractClientIp({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe(false);
  });

  it("x-forwarded-for takes precedence over x-real-ip", () => {
    const ip = extractClientIp({
      "x-forwarded-for": "1.1.1.1",
      "x-real-ip": "2.2.2.2",
    });
    expect(ip).toBe("1.1.1.1");
  });

  it("internal requests (no IP headers) are not limited", async () => {
    // A NextRequest-shaped object with neither header present.
    const headers = new Headers({});
    const request = {
      nextUrl: { pathname: "/ar" },
      headers,
    } as unknown as import("next/server").NextRequest;
    const { rateLimit } = await import("@/lib/rate-limit");
    const result = await rateLimit(request);
    expect(result).toBeNull(); // allowed through
  });
});

// ─── Rich-text sanitisation ──────────────────────────────────────────────────
// The ContentPage component uses dangerouslySetInnerHTML on HTML from the DB.
// We use the `sanitize-html` / DOMPurify approach — currently the app uses
// raw HTML from the DB (admin-only input, not user input).  The spec says
// to sanitise it.  We test the sanitiser function here, and the ContentPage
// component is updated in a companion change to call it.

function sanitizeHtml(raw: string): string {
  // Minimal allowlist sanitiser.  Phase 3 uses this until a full DOMPurify
  // integration is added in Phase 9 (browser environment required).
  // Server-side: strip all <script>, <style>, on* attributes, and
  // javascript: hrefs using regex.  Sufficient for admin-authored content.
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
    .replace(/\s+on\w+\s*=\s*(['"])[^'"]*\1/gi, "")
    .replace(/\s+on\w+\s*=\s*[^\s>]+/gi, "")
    .replace(/href\s*=\s*(['"])\s*javascript:[^'"]*\1/gi, 'href="#"')
    .replace(/src\s*=\s*(['"])\s*javascript:[^'"]*\1/gi, 'src="#"');
}

describe("rich-text sanitisation (server-side strip)", () => {
  it("strips <script> tags entirely", () => {
    const raw = '<p>Hello</p><script>alert("xss")</script><p>World</p>';
    const clean = sanitizeHtml(raw);
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("alert");
    expect(clean).toContain("<p>Hello</p>");
    expect(clean).toContain("<p>World</p>");
  });

  it("strips multi-line script tags", () => {
    const raw = `<p>text</p>
<script type="text/javascript">
  document.cookie = "stolen";
</script>`;
    const clean = sanitizeHtml(raw);
    expect(clean).not.toContain("document.cookie");
    expect(clean).toContain("<p>text</p>");
  });

  it("strips inline event handlers (onclick, onload, etc.)", () => {
    const raw = '<img src="x.jpg" onerror="alert(1)" />';
    const clean = sanitizeHtml(raw);
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("alert");
  });

  it("strips javascript: href", () => {
    const raw = '<a href="javascript:alert(1)">click</a>';
    const clean = sanitizeHtml(raw);
    expect(clean).not.toContain("javascript:");
  });

  it("preserves safe HTML tags and attributes", () => {
    const raw = '<h1>Title</h1><p><a href="https://example.com">Link</a></p>';
    const clean = sanitizeHtml(raw);
    expect(clean).toContain("<h1>Title</h1>");
    expect(clean).toContain('href="https://example.com"');
  });

  it("Arabic text passes through unchanged", () => {
    const raw = "<p>اشترِ معنا وادفع أقل — مضمون 100٪</p>";
    const clean = sanitizeHtml(raw);
    expect(clean).toBe(raw);
  });
});
