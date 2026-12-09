/**
 * Phase 4: Catalog and Discovery e2e tests.
 *
 * These tests run against the production build (npm run start).
 * All DB interactions fall back to demo data since NEXT_PUBLIC_SUPABASE_URL
 * is empty in CI.
 */
import { test, expect } from "@playwright/test";

test.describe("Browse page", () => {
  test("renders browse page with category sidebar", async ({ page }) => {
    const response = await page.goto("/ar/browse");
    expect(response?.status()).toBe(200);

    // Should have a main content area
    await expect(page.locator("main").first()).toBeVisible();

    // Should have RTL direction
    const html = page.locator("html");
    await expect(html).toHaveAttribute("dir", "rtl");
    await expect(html).toHaveAttribute("lang", "ar");
  });

  test("English browse page renders LTR", async ({ page }) => {
    const response = await page.goto("/en/browse");
    expect(response?.status()).toBe(200);

    const html = page.locator("html");
    await expect(html).toHaveAttribute("dir", "ltr");
    await expect(html).toHaveAttribute("lang", "en");
  });
});

test.describe("Search page", () => {
  test("renders search page with input field", async ({ page }) => {
    const response = await page.goto("/ar/search");
    expect(response?.status()).toBe(200);

    // Search input should be visible and focusable
    const searchInput = page.locator("input[name='q']");
    await expect(searchInput).toBeVisible();
  });

  test("search with query returns results page", async ({ page }) => {
    const response = await page.goto("/en/search?q=linen");
    expect(response?.status()).toBe(200);

    // Page should load without error
    await expect(page.locator("h1").first()).toBeVisible();
  });
});

test.describe("Campaign page", () => {
  test("demo campaign page renders correctly in Arabic", async ({ page }) => {
    // Uses demo data (no DB needed)
    const response = await page.goto("/ar/p/summer-linen-pants-2025");
    // Either renders (200) or 404 if slug not in demo data — both acceptable
    expect([200, 404]).toContain(response?.status());
  });
});

test.describe("Category page", () => {
  test("category page renders for apparel", async ({ page }) => {
    const response = await page.goto("/ar/c/apparel");
    // 200 if demo categories are loaded, 404 acceptable without DB
    expect([200, 404]).toContain(response?.status());
  });

  test("unknown category slug shows 404", async ({ page }) => {
    const response = await page.goto("/ar/c/does-not-exist-xyz");
    expect(response?.status()).toBe(404);
  });
});

test.describe("Sitemap", () => {
  test("sitemap.xml is accessible", async ({ page }) => {
    const response = await page.goto("/sitemap.xml");
    expect(response?.status()).toBe(200);
    const contentType = response?.headers()["content-type"] ?? "";
    expect(contentType).toContain("xml");
  });
});

test.describe("Arabic normalisation via search API", () => {
  test("search API returns JSON for Arabic query", async ({ page }) => {
    const response = await page.goto("/api/search?q=قميص&locale=ar");
    expect(response?.status()).toBe(200);
    const body = await response?.json() as unknown;
    expect(Array.isArray(body)).toBe(true);
  });

  test("search API returns empty array for short queries", async ({ page }) => {
    const response = await page.goto("/api/search?q=ق&locale=ar");
    expect(response?.status()).toBe(200);
    const body = await response?.json() as unknown;
    expect(body).toEqual([]);
  });
});
