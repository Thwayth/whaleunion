/**
 * P0.1 smoke: 390px — при открытой шторке nav скрыт (body.sheet-open).
 * Запуск: npm run build && node e2e/p0-sheet-chrome.mjs
 */
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const index = path.join(root, "dist", "index.html");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`file://${index}`);
await page.waitForTimeout(800);

await page.evaluate(() => {
  document.body.classList.add("sheet-open");
});
const navDisplay = await page.evaluate(() => {
  const nav = document.querySelector("#wu-chrome-portal .nav");
  if (!nav) return "no-nav";
  return getComputedStyle(nav).display;
});

await browser.close();

if (navDisplay !== "none") {
  console.error("FAIL: nav display =", navDisplay, "(expected none with sheet-open)");
  process.exit(1);
}
console.log("OK p0-sheet-chrome: nav hidden when body.sheet-open");