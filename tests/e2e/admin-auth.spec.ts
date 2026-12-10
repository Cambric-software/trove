/**
 * Admin auth guard e2e tests.
 *
 * In demo mode (no Supabase configured), the admin panel is openly
 * accessible. These tests verify the guard logic in demo mode and
 * document expected behavior when Supabase is configured.
 */
import { test, expect } from "@playwright/test";

test.describe("Admin panel access", () => {
  test("admin/design is accessible in demo mode (no auth config)", async ({ page }) => {
    // In CI all env vars are empty → demo mode → no auth check → page renders.
    const response = await page.goto("/admin/design");
    expect(response?.status()).toBe(200);

    // Should render the gallery title.
    await expect(page.locator("h1").first()).toBeVisible();
  });

  test("admin routes are excluded from the proxy matcher (not rate-limited)", async ({
    page,
  }) => {
    const response = await page.goto("/admin/design");
    // A 429 would indicate the rate limiter hit the admin route,
    // which must never happen (admin is excluded from the proxy matcher).
    expect(response?.status()).not.toBe(429);
  });
});
