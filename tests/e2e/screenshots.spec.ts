/**
 * Screenshot capture spec for Phase 3.
 * Saves screenshots to screenshots/ (git-ignored).
 *
 * Pages captured:
 *   - Homepage       /ar and /en
 *   - Login          /ar/login and /en/login
 *   - Gallery        /admin/design
 *
 * Viewports: 390 (mobile), 768 (tablet), 1440 (desktop)
 * Themes: light, dark
 *
 * Total: 3 pages × 2 locales × 3 viewports × 2 themes = 36 screenshots
 * (gallery has no locale prefix, so 1 × 3 × 2 = 6 for it)
 */
import { test, expect, type Page } from "@playwright/test";
import { mkdir } from "fs/promises";
import { join } from "path";

const PAGES = [
  { name: "homepage", arPath: "/ar", enPath: "/en" },
  { name: "login",    arPath: "/ar/login", enPath: "/en/login" },
];
const GALLERY = "/admin/design";
const VIEWPORTS = [
  { name: "390",  width: 390,  height: 844 },
  { name: "768",  width: 768,  height: 1024 },
  { name: "1440", width: 1440, height: 900 },
];
const OUT = join(process.cwd(), "screenshots");

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.evaluate((t) => {
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(t);
    localStorage.setItem("theme", t);
  }, theme);
  await page.waitForTimeout(200);
}

test.beforeAll(async () => {
  await mkdir(OUT, { recursive: true });
});

for (const viewport of VIEWPORTS) {
  for (const theme of ["light", "dark"] as const) {
    for (const pg of PAGES) {
      for (const locale of ["ar", "en"] as const) {
        const path = locale === "ar" ? pg.arPath : pg.enPath;
        const name = `${pg.name}_${locale}_${viewport.name}_${theme}.png`;

        test(`screenshot: ${name}`, async ({ browser }) => {
          const context = await browser.newContext({
            viewport: { width: viewport.width, height: viewport.height },
            locale: locale === "ar" ? "ar-EG" : "en-US",
          });
          const page = await context.newPage();
          await page.goto(path, { waitUntil: "networkidle" });
          await setTheme(page, theme);
          await page.screenshot({ path: join(OUT, name), fullPage: false });
          await context.close();
        });
      }
    }

    // Gallery (no locale)
    const galleryName = `gallery_1locale_${viewport.name}_${theme}.png`;
    test(`screenshot: ${galleryName}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      });
      const page = await context.newPage();
      await page.goto(GALLERY, { waitUntil: "networkidle" });
      await setTheme(page, theme);
      await page.screenshot({ path: join(OUT, galleryName), fullPage: false });
      await context.close();
    });
  }
}
