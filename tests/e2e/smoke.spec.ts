import { test, expect } from "@playwright/test";

test.describe("Smoke tests", () => {
  test("homepage returns HTTP 200 and renders in Arabic", async ({ page }) => {
    const response = await page.goto("/ar");
    expect(response?.status()).toBe(200);

    // Verify the html element has the correct lang and dir attributes
    const htmlEl = page.locator("html");
    await expect(htmlEl).toHaveAttribute("lang", "ar");
    await expect(htmlEl).toHaveAttribute("dir", "rtl");
  });

  test("homepage redirects to /ar by default", async ({ page }) => {
    const response = await page.goto("/");
    // Should redirect to /ar
    expect(response?.url()).toContain("/ar");
    expect(response?.status()).toBe(200);
  });

  test("English locale page returns 200", async ({ page }) => {
    const response = await page.goto("/en");
    expect(response?.status()).toBe(200);

    const htmlEl = page.locator("html");
    await expect(htmlEl).toHaveAttribute("lang", "en");
    await expect(htmlEl).toHaveAttribute("dir", "ltr");
  });
});
