/**
 * Скриншоты перед мержем: iPhone 390×844, ocean + mono.
 * npm run build && node e2e/capture-pre-merge.mjs && node e2e/build-screenshot-pack.mjs
 */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import { apiMocks, INIT_DATA } from "./smoke-mocks.mjs";
import { captureShot, waitScreenReady } from "./screen-ready.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outRoot = join(root, "screenshots-pre-merge");
const API_HOST = "whaleunion.onrender.com";
const PORT = Number(process.env.PREVIEW_PORT) || 5188;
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

function applyTipBypass(theme) {
  return ({ theme: t }) => {
    localStorage.setItem("wu-settings-cache", JSON.stringify({ theme: t, haptics: true, hideBalanceOnStart: false }));
    localStorage.setItem("wu-theme", t);
    for (const k of ["wu-tip-home", "wu-tip-assets", "wu-tip-futures", "wu-tip-referrals", "wu-tip-wallet"]) {
      localStorage.setItem(k, "1");
    }
    localStorage.setItem("wu-seen-900001", JSON.stringify({ assets: 1, trade: 1, bot: 1 }));
    localStorage.setItem("wu-bot-intro-seen", "1");
  };
}

async function stubExternals(page) {
  await page.route("**/telegram.org/js/telegram-web-app.js", (route) => route.abort());
  await page.route("**/fonts.googleapis.com/**", (route) => route.abort());
  await page.route("**/fonts.gstatic.com/**", (route) => route.abort());
}

async function wireApi(page, theme, consentOk) {
  const table = apiMocks({ theme, consentOk });
  await page.route(new RegExp(`${API_HOST.replace(/\./g, "\\.")}/api/`), async (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = table[path];
    if (body !== undefined) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
      return;
    }
    if (path.includes("mexc") || path.includes("candles") || path.includes("depth")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          bids: [{ price: 95100, size: 1.5 }],
          asks: [{ price: 95120, size: 1.2 }],
          lastPrice: 95110,
          items: [],
        }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
}

async function dismissOverlays(page) {
  await page.getByRole("button", { name: "Понятно" }).click({ timeout: 2000 }).catch(() => {});
  await page.getByRole("button", { name: "Пропустить" }).click({ timeout: 1500 }).catch(() => {});
}

async function closeSheets(page) {
  await page.keyboard.press("Escape").catch(() => {});
  for (let i = 0; i < 5; i++) {
    const close = page.locator("[aria-label='Закрыть'], [aria-label='Назад']").first();
    if (!(await close.isVisible().catch(() => false))) break;
    await close.click({ timeout: 1200 }).catch(() => {});
    await page.waitForTimeout(250);
  }
}

const TAB_IDS = {
  Главная: "home",
  Активы: "assets",
  Торговля: "trade",
  Рефералы: "referral",
  Кошелёк: "usdt",
};

async function goTab(page, label) {
  await closeSheets(page);
  await dismissOverlays(page);
  const id = TAB_IDS[label];
  await page.goto(`${BASE}/?tab=${id || "home"}`);
  await page.locator('nav[aria-label="Основная навигация"]').waitFor({ timeout: 20_000 }).catch(() => {});
  await dismissOverlays(page);
}

async function waitNav(page) {
  await waitScreenReady(page, { textRe: "Главная" });
}

async function openFromProfile(page, itemLabel) {
  await closeSheets(page);
  await goTab(page, "Главная");
  await page.getByRole("button", { name: "Профиль" }).click();
  await waitScreenReady(page, { text: "Документы" });
  await page.getByRole("button", { name: itemLabel }).click({ timeout: 12_000 }).catch(() => {});
  await page.waitForTimeout(400);
}

async function prepareTradeFutures(page) {
  await goTab(page, "Торговля");
  await waitScreenReady(page, { textRe: "BTCUSDT|Bitcoin" });
  await page.locator("button").filter({ hasText: /^Фьючерсы$/ }).first().click({ force: true }).catch(() => {});
  await waitScreenReady(page, { textRe: "Лонг|Long" });
}

async function openOrderSheetLong(page) {
  const long = page.locator(".trade-bar .btn-long, .trade-bar button:has-text('Лонг')").first();
  const ok = await long
    .click({ force: true, timeout: 8_000 })
    .then(() => true)
    .catch(async () => {
      return page
        .evaluate(() => document.querySelector(".trade-bar .btn-long, .trade-bar .btn.btn-long")?.click())
        .then(() => Boolean(true))
        .catch(() => false);
    });
  if (!ok) throw new Error("long button missing");
  await waitScreenReady(page, { textRe: "Рыночный|Лимитный|Маржа" });
}

async function captureTheme(browser, theme) {
  const dir = join(outRoot, theme);
  await mkdir(dir, { recursive: true });
  const failures = [];

  const newPage = async () => {
    const ctx = await browser.newContext({
      ...devices["iPhone 12"],
      viewport: { width: 390, height: 844 },
      locale: "ru-RU",
    });
    await ctx.addInitScript(tgInitScript());
    await ctx.addInitScript(applyTipBypass(theme), { theme });
    const page = await ctx.newPage();
    await stubExternals(page);
    return { ctx, page };
  };

  // consent
  {
    const { ctx, page } = await newPage();
    await wireApi(page, theme, false);
    await page.goto(`${BASE}/?tab=home`);
    const r = await captureShot(page, dir, "00-consent", { text: "Согласие с условиями", noSkeleton: false });
    if (!r.ok) failures.push(r.file);
    await ctx.close();
  }

  const { ctx, page } = await newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await wireApi(page, theme, true);
  await page.goto(`${BASE}/?tab=home`);
  await waitNav(page);

  let r = await captureShot(page, dir, "01-home", {
    within: '[aria-label="Баланс"]',
    textRe: "12[\\s\\u00a0.,]*500|12500",
  });
  if (!r.ok) failures.push(r.file);

  await goTab(page, "Активы");
  r = await captureShot(page, dir, "02-assets", { textRe: "USDT|Пополнить" });
  if (!r.ok) failures.push(r.file);

  await prepareTradeFutures(page);
  r = await captureShot(page, dir, "03-trade-futures", { textRe: "BTCUSDT|Bitcoin" });
  if (!r.ok) failures.push(r.file);

  r = await captureShot(page, dir, "03b-orderbook", { textRe: "951|Ask|Bid|Last" });
  if (!r.ok) failures.push(r.file);

  await page.locator("button").filter({ hasText: /^Спот$/ }).first().click({ force: true }).catch(() => {});
  r = await captureShot(page, dir, "04-trade-spot", { textRe: "Купить|Продать" });
  if (!r.ok) failures.push(r.file);

  await goTab(page, "Торговля");
  await waitScreenReady(page, { textRe: "BTCUSDT|Bitcoin" });
  await page.locator("button").filter({ hasText: /^Фьючерсы$/ }).first().click({ force: true }).catch(() => {});
  await waitScreenReady(page, { textRe: "Стакан|Позиции" });

  try {
    await openOrderSheetLong(page);
  } catch {
    /* sheet может не открыться — кадр уйдёт в --FAIL */
  }
  r = await captureShot(page, dir, "05-order-sheet-market-long", {
    within: "#wu-sheet-portal",
    textRe: "Рыночный|Маржа",
  });
  if (!r.ok) failures.push(r.file);

  const limit = page.locator("#wu-sheet-portal").getByRole("button", { name: "Лимитный" });
  if (await limit.count()) await limit.click();
  r = await captureShot(page, dir, "06-order-sheet-limit", { within: "#wu-sheet-portal", text: "Лимитный" });
  if (!r.ok) failures.push(r.file);
  await closeSheets(page);

  await page.locator("button").filter({ hasText: /BTCUSDT|USDT/ }).first().click({ force: true, timeout: 8000 }).catch(() => {});
  r = await captureShot(page, dir, "07-pair-sheet", { textRe: "BTC|Ethereum|SOL" });
  if (!r.ok) failures.push(r.file);
  await closeSheets(page);

  await page.getByRole("button", { name: /Позиции/i }).first().evaluate((el) => el.click()).catch(() => {});
  r = await captureShot(page, dir, "08-dock-positions", { textRe: "Позиции|Long|Лонг" });
  if (!r.ok) failures.push(r.file);

  await page.getByRole("button", { name: /История PnL/i }).first().click({ force: true }).catch(() => {});
  await waitScreenReady(page, { textRe: "LONG|SHORT|Сделок пока нет" });
  r = await captureShot(page, dir, "08c-dock-trades-pnl", { textRe: "LONG|SHORT|Сделок пока нет" });
  if (!r.ok) failures.push(r.file);
  await page.getByRole("button", { name: /Позиции/i }).first().click({ force: true }).catch(() => {});

  await page
    .locator("button")
    .filter({ hasText: /^Закрыть$/ })
    .first()
    .click({ force: true, timeout: 8000 })
    .catch(() => {});
  r = await captureShot(page, dir, "08b-close-position-sheet", {
    within: "#wu-sheet-portal, .tsheet",
    text: "Закрыть по рынку",
  });
  if (!r.ok) failures.push(r.file);
  await closeSheets(page);

  await goTab(page, "Кошелёк");
  await page
    .waitForFunction(
      () => document.body.innerText.includes("Tether USD") && !document.querySelector(".sk[style*=\"180\"]"),
      { timeout: 15_000 },
    )
    .catch(() => {});
  r = await captureShot(page, dir, "09-wallet", { text: "Tether USD", textRe: "Доступно" });
  if (!r.ok) failures.push(r.file);

  await page.getByRole("button", { name: /Пополнить/i }).first().click({ force: true });
  r = await captureShot(page, dir, "10-deposit-sheet", { textRe: "TRC20|BEP20|Пополн" });
  if (!r.ok) failures.push(r.file);
  await closeSheets(page);

  await page.getByRole("button", { name: /Вывести/i }).first().click({ force: true });
  r = await captureShot(page, dir, "11-withdraw-sheet", { textRe: "Вывод|адрес|сеть" });
  if (!r.ok) failures.push(r.file);
  await closeSheets(page);

  await goTab(page, "Рефералы");
  r = await captureShot(page, dir, "12-referral", { textRe: "Реферал|приглас|SMOKE|WU-" });
  if (!r.ok) failures.push(r.file);

  await goTab(page, "Главная");
  await page.getByRole("button", { name: "Профиль" }).click();
  r = await captureShot(page, dir, "13-profile", { textRe: "Профиль|Тема|Гид" });
  if (!r.ok) failures.push(r.file);

  await openFromProfile(page, "Гид и вопросы");
  r = await captureShot(page, dir, "14-guide", { textRe: "Гид|справк|Сделка" });
  if (!r.ok) failures.push(r.file);

  await openFromProfile(page, "Документы");
  r = await captureShot(page, dir, "17-legal", { text: "Документы" });
  if (!r.ok) failures.push(r.file);

  await openFromProfile(page, "Условия начисления");
  r = await captureShot(page, dir, "18-terms-accrual", { text: "Условия начисления" });
  if (!r.ok) failures.push(r.file);
  await closeSheets(page);

  for (const slide of [0, 1, 2]) {
    const { ctx: sc, page: p } = await newPage();
    await wireApi(p, theme, true);
    await p.goto(`${BASE}/?screenshot=onboarding&slide=${slide}&tab=home`);
    r = await captureShot(p, dir, `15-onboarding-slide-${slide}`, { textRe: "WhaleUnion|депозит|торгов" });
    if (!r.ok) failures.push(r.file);
    await sc.close();
  }

  await goTab(page, "Главная");
  await waitScreenReady(page, { text: "Торговый бот" });
  await page.getByRole("button", { name: "Сетапы" }).first().click({ force: true });
  r = await captureShot(page, dir, "16-bot-screen", { text: "Торговый бот" });
  if (!r.ok) failures.push(r.file);
  await page.getByRole("button", { name: "Назад", exact: true }).click().catch(() => {});

  await goTab(page, "Главная");
  await page.getByRole("button", { name: "Поделиться", exact: true }).first().click({ force: true, timeout: 12_000 });
  r = await captureShot(page, dir, "19-share-card", { text: "Поделиться" });
  if (!r.ok) failures.push(r.file);

  await ctx.close();

  if (failures.length) {
    console.warn(`[${theme}] FAIL shots:`, failures.join(", "));
  }
  return errors;
}

async function main() {
  let preview = null;
  if (process.env.SKIP_PREVIEW !== "1") {
    preview = await startPreview();
  } else {
    console.log(`Using existing preview at ${BASE}`);
  }
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.PW_CHANNEL || "msedge",
  });
  try {
    const allErrors = [];
    for (const theme of ["ocean", "mono"]) {
      console.log(`Capturing theme=${theme}`);
      const errs = await captureTheme(browser, theme);
      allErrors.push(...errs.map((e) => `[${theme}] ${e}`));
    }
    if (allErrors.length) {
      console.error("Console/page errors:", allErrors.slice(0, 20));
    }
    console.log(`Done → ${outRoot}`);
    const { spawnSync } = await import("node:child_process");
    spawnSync(process.execPath, [join(root, "e2e", "build-screenshot-pack.mjs")], { stdio: "inherit", cwd: root });
  } finally {
    await browser.close();
    preview?.kill("SIGTERM");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});