/**
 * Phase 4 screenshot capture.
 * Saves to screenshots/ (git-ignored).
 *
 * Pages: browse (ar/en), campaign (ar/en), search (ar)
 * Viewports: 390, 768, 1440
 * Themes: light, dark
 */
import { test, type Page } from "@playwright/test";
import { mkdir } from "fs/promises";
import { join } from "path";

const PAGES = [
  { name: "browse",   arPath: "/ar/browse",  enPath: "/en/browse" },
  { name: "campaign", arPath: "/ar/p/summer-linen-pants-2025", enPath: "/en/p/summer-linen-pants-2025" },
  { name: "search",   arPath: "/ar/search?q=قميص" },
];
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
        const path = locale === "ar" ? pg.arPath : (pg.enPath ?? pg.arPath);
        const name = `${pg.name}_${locale}_${viewport.name}_${theme}.png`;

        test(`screenshot: ${name}`, async ({ browser }) => {
          const context = await browser.newContext({
            viewport: { width: viewport.width, height: viewport.height },
            locale: locale === "ar" ? "ar-EG" : "en-US",
          });
          const page = await context.newPage();
          const response = await page.goto(path, { waitUntil: "networkidle" }).catch(() => null);
          if (response && (response.status() === 200 || response.status() === 307)) {
            await setTheme(page, theme);
            await page.screenshot({ path: join(OUT, name), fullPage: false });
          }
          await context.close();
        });
      }
    }
  }
}
