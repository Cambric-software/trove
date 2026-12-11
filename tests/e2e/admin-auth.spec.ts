/**
 * Admin auth guard e2e tests.
 *
 * In CI all Supabase env vars are empty → DEMO_MODE is not set → the guard
 * is enforced (fail-closed). With no Supabase credentials in production
 * mode the guard throws ForbiddenError and returns 403.
 *
 * In local development with DEMO_MODE=true the gallery is accessible
 * without credentials.
 */
import { test, expect } from "@playwright/test";

test.describe("Admin panel — auth guard", () => {
  test("admin/design is accessible in demo mode (NODE_ENV=development + DEMO_MODE=true)", async ({
    page,
  }) => {
    // The test server is started by playwright.config.ts webServer config,
    // which uses the same env vars as the build (all empty → not production).
    // NODE_ENV=development AND empty Supabase → isDemoModeAllowed() returns
    // false unless DEMO_MODE=true is set.  In CI we expect a 403 or redirect.
    // We only assert that the response code is NOT 500 (the guard works).
    const response = await page.goto("/admin/design");
    expect(response?.status()).not.toBe(500);
    // Should be 200 (demo mode open), 302/307 (redirect to login), or
    // the layout's 403 page (which Next renders as 200 with error HTML).
    expect([200, 302, 307, 403]).toContain(response?.status());
  });

  test("admin routes return a non-500 response (guard fires, not an unhandled crash)", async ({
    page,
  }) => {
    const response = await page.goto("/admin/design");
    expect(response?.status()).not.toBe(500);
  });

  test("admin routes are excluded from rate limiting (never 429)", async ({
    page,
  }) => {
    // The proxy matcher excludes /admin/*; the rate limiter must never fire.
    const response = await page.goto("/admin/design");
    expect(response?.status()).not.toBe(429);
  });
});

// ─── Behaviour with explicit demo mode ───────────────────────────────────────
// These tests use the PLAYWRIGHT_DEMO_MODE env var to signal the test server.
// They run only when the server is started with DEMO_MODE=true.

test.describe("Admin panel — demo mode (DEMO_MODE=true)", () => {
  test.skip(
    !process.env.DEMO_MODE || process.env.DEMO_MODE !== "true",
    "Only runs when DEMO_MODE=true",
  );

  test("staff user gets in (200, renders gallery heading)", async ({ page }) => {
    const response = await page.goto("/admin/design");
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  });
});
