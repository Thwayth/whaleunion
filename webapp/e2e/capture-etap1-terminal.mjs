/** ETAP 1: терминал — 390×844 ocean/mono (быстрый набор кадров). */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import { apiMocks, INIT_DATA } from "./smoke-mocks.mjs";
import { captureShot, waitScreenReady } from "./screen-ready.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outRoot = join(root, "screenshots-etap1");
const API_HOST = "whaleunion.onrender.com";
const PORT = Number(process.env.PREVIEW_PORT) || 5190;
const BASE = `http://127.0.0.1:${PORT}`;

function startPreview() {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["vite", "preview", "--port", String(PORT), "--host", "127.0.0.1"], {
      cwd: root,
      shell: true,
      stdio: "pipe",
    });
    const timer = setTimeout(() => reject(new Error("preview timeout")), 60_000);
    child.stdout?.on("data", (d) => {
      if (String(d).includes("Local:")) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr?.on("data", (d) => process.stderr.write(d));
    child.on("error", reject);
  });
}

function tgInitScript() {
  return `(() => {
    const user = { id: 900001, first_name: "Smoke", username: "smoke" };
    window.Telegram = {
      WebApp: {
        initData: ${JSON.stringify(INIT_DATA)},
        initDataUnsafe: { user },
        ready: () => {},
        expand: () => {},
        disableVerticalSwipes: () => {},
        setHeaderColor: () => {},
        setBackgroundColor: () => {},
        HapticFeedback: { impactOccurred: () => {}, notificationOccurred: () => {} },
        SettingsButton: { show: () => {}, hide: () => {}, onClick: () => {}, offClick: () => {} },
        BackButton: { show: () => {}, hide: () => {}, onClick: () => {}, offClick: () => {} },
        themeParams: {},
        colorScheme: "dark",
      },
    };
  })();`;
}

async function wireApi(page, theme) {
  const table = apiMocks({ theme, consentOk: true });
  await page.route(new RegExp(`${API_HOST.replace(/\./g, "\\.")}/api/`), async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/\/api/, "/api") || url.pathname;
    const key = Object.keys(table).find((k) => path.endsWith(k) || path.includes(k));
    const hit = key ? table[key] : { ok: true };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(hit) });
  });
}

async function goTradeFutures(page) {
  await page.goto(`${BASE}/#trade`, { waitUntil: "domcontentloaded" });
  await waitScreenReady(page, { textRe: "Торговля|BTC" });
  await page.locator("button").filter({ hasText: /^Фьючерсы$/ }).first().click({ force: true }).catch(() => {});
  await waitScreenReady(page, { textRe: "Позиции|Стакан" });
}

async function captureTheme(theme) {
  const dir = join(outRoot, theme);
  await mkdir(dir, { recursive: true });
  const iphone = devices["iPhone 12"];
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...iphone, locale: "ru-RU" });
  const page = await context.newPage();
  await page.addInitScript(tgInitScript());
  await page.addInitScript(({ theme: t }) => {
    localStorage.setItem("wu-settings-cache", JSON.stringify({ theme: t, haptics: true, hideBalanceOnStart: false }));
    localStorage.setItem("wu-theme", t);
    localStorage.setItem("wu-tip-futures", "1");
    localStorage.setItem("wu-seen-900001", JSON.stringify({ assets: 1, trade: 1, bot: 1 }));
  }, { theme });
  await stubExternals(page);
  await wireApi(page, theme);

  await goTradeFutures(page);
  let r = await captureShot(page, dir, "17-futures-terminal", { textRe: "Позиции|LONG|BTC" });
  console.log(theme, r.file, r.ok ? "ok" : "FAIL");

  await page.getByRole("button", { name: /Лонг/i }).first().click({ force: true }).catch(() => {});
  await waitScreenReady(page, { textRe: "Рыночный|Маржа|Плечо", within: "#wu-sheet-portal" }).catch(() => {});
  r = await captureShot(page, dir, "30-order-sheet-long", { within: "#wu-sheet-portal", textRe: "Рыночный|Плечо" });
  console.log(theme, r.file, r.ok ? "ok" : "FAIL");

  await page.keyboard.press("Escape").catch(() => {});
  await page.getByRole("button", { name: /Позиции/i }).first().click({ force: true }).catch(() => {});
  r = await captureShot(page, dir, "33-dock-positions", { textRe: "Нереализ|LONG|Позиции" });
  console.log(theme, r.file, r.ok ? "ok" : "FAIL");

  await page.getByRole("button", { name: /История PnL/i }).first().click({ force: true }).catch(() => {});
  r = await captureShot(page, dir, "29-dock-trades-pnl", { textRe: "LONG|SHORT|Сделок пока нет" });
  console.log(theme, r.file, r.ok ? "ok" : "FAIL");

  await browser.close();
}

async function stubExternals(page) {
  await page.route("**/telegram.org/js/telegram-web-app.js", (route) => route.abort());
}

const preview = await startPreview();
try {
  for (const theme of ["ocean", "mono"]) {
    await captureTheme(theme);
  }
} finally {
  preview.kill("SIGTERM");
}