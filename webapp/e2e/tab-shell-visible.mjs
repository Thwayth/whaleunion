/**
 * Gate: на каждой вкладке видим контент в .app-shell-scroll (не чёрный экран).
 * npm run build && node e2e/tab-shell-visible.mjs
 */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import { apiMocks, INIT_DATA } from "./smoke-mocks.mjs";
import { waitScreenReady } from "./screen-ready.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shotDir = join(root, "screenshots-p0-fix");
const API_HOST = "whaleunion.onrender.com";
const PORT = Number(process.env.PREVIEW_PORT) || 5192;
const BASE = `http://127.0.0.1:${PORT}`;

const TABS = [
  { id: "home", label: "Главная", ready: /Общий баланс|Главная/i },
  { id: "assets", label: "Активы", ready: /Мои активы|Активы|BTC/i },
  { id: "trade", label: "Торговля", ready: /BTCUSDT|Bitcoin|Фьючерсы/i },
  { id: "referral", label: "Рефералы", ready: /Реферал|приглаш/i },
  { id: "usdt", label: "Кошелёк", ready: /USDT|Пополнить|Кошел/i },
];

function startPreview() {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["vite", "preview", "--port", String(PORT), "--host", "127.0.0.1"], {
      cwd: root,
      shell: true,
      stdio: "pipe",
    });
    const timer = setTimeout(() => reject(new Error("preview timeout")), 90_000);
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
        BackButton: { show: () => {}, hide: () => {}, onClick: () => {}, offClick: () => {} },
        themeParams: {},
        colorScheme: "dark",
      },
    };
  })();`;
}

async function wireApi(page) {
  const table = apiMocks({ theme: "ocean", consentOk: true });
  await page.route("**/telegram.org/js/telegram-web-app.js", (route) => route.abort());
  await page.route(new RegExp(`${API_HOST.replace(/\./g, "\\.")}/api/`), async (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = table[path];
    if (body !== undefined) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
      return;
    }
    if (path.includes("mexc") || path.includes("candles") || path.includes("depth") || path.includes("book")) {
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

async function assertPortalPointerEvents(page) {
  return page.evaluate(() => {
    const chrome = document.getElementById("wu-chrome-portal");
    const sheet = document.getElementById("wu-sheet-portal");
    const shell = document.querySelector('[data-app-scroll="main"]') || document.querySelector(".app-shell-scroll");
    if (!chrome || !shell) return { ok: false, reason: "missing chrome or shell" };
    const chromePe = getComputedStyle(chrome).pointerEvents;
    const sheetPe = sheet ? getComputedStyle(sheet).pointerEvents : "none";
    if (chromePe !== "none" || sheetPe !== "none") {
      return { ok: false, reason: `portal pe chrome=${chromePe} sheet=${sheetPe}` };
    }
    const nav = chrome.querySelector(".nav");
    if (nav && getComputedStyle(nav).pointerEvents === "none") {
    return { ok: false, reason: "nav should receive pointer events" };
  }
    const x = Math.floor(window.innerWidth / 2);
    const y = Math.floor(window.innerHeight * 0.38);
    const top = document.elementFromPoint(x, y);
    if (!top) return { ok: false, reason: "elementFromPoint empty" };
    const blockedByPortal =
      top.id === "wu-chrome-portal" ||
      top.id === "wu-sheet-portal" ||
      (Boolean(top.closest("#wu-chrome-portal")) &&
        !top.closest(".nav, .trade-bar, .trade-bar-fixed, .toast-motion"));
    const inShell = Boolean(top.closest(".app-shell-scroll, .app-frame, .app.ui-v2"));
    if (blockedByPortal || !inShell) {
      return { ok: false, reason: "center tap blocked", tag: top.tagName, cls: top.className?.slice?.(0, 80) };
    }
    return { ok: true, chromePe, sheetPe };
  });
}

async function assertTapThrough(page) {
  let failed = false;
  const pe = await assertPortalPointerEvents(page);
  if (!pe.ok) {
    console.error("FAIL portal pointer-events:", pe);
    failed = true;
  } else {
    console.log("OK portal pointer-events:", pe);
  }

  await page.getByRole("button", { name: "Главная", exact: true }).click({ timeout: 15_000 });
  await waitScreenReady(page, { textRe: /Общий баланс/i, timeout: 25_000 });

  const depositHome = page.locator(".app-shell-scroll button.act.pri").filter({ hasText: "Пополнить" });
  if (!(await depositHome.isVisible().catch(() => false))) {
    console.error("FAIL: home Пополнить not visible in shell");
    failed = true;
  } else {
    await depositHome.click({ timeout: 10_000 });
    await page.waitForTimeout(600);
    const walletReady = await waitScreenReady(page, { textRe: /USDT|Кошел|Пополнить|Вывести/i, timeout: 20_000 });
    const onWallet = await page.getByRole("button", { name: "Кошелёк", exact: true }).evaluate((el) => el.classList.contains("on"));
    if (!walletReady || !onWallet) {
      console.error("FAIL: home Пополнить tap — wallet not active", { walletReady, onWallet });
      failed = true;
    } else {
      console.log("OK tap: home Пополнить → кошелёк");
    }
  }

  await page.getByRole("button", { name: "Торговля", exact: true }).click({ timeout: 15_000 });
  await waitScreenReady(page, { textRe: /BTCUSDT|Bitcoin|Фьючерсы/i, timeout: 35_000 });
  await page.waitForTimeout(500);

  const tf1h = page.locator(".tf button, .app-shell-scroll button").filter({ hasText: /^1ч$/ }).first();
  const tfBefore = await tf1h.getAttribute("class").catch(() => "");
  await tf1h.click({ timeout: 12_000 });
  await page.waitForTimeout(400);
  const tfAfter = await tf1h.getAttribute("class").catch(() => "");
  const active = tfAfter?.includes("on") || (await tf1h.evaluate((el) => getComputedStyle(el).backgroundColor !== "rgba(0, 0, 0, 0)"));
  if (!active) {
    console.error("FAIL: chart TF 1ч not selected", { tfBefore, tfAfter });
    failed = true;
  } else {
    console.log("OK tap: trade TF 1ч selected");
  }

  return failed;
}

async function assertShellContent(page) {
  return page.evaluate(() => {
    const shell = document.querySelector('[data-app-scroll="main"]') || document.querySelector(".app-shell-scroll");
    const chrome = document.getElementById("wu-chrome-portal");
    const chromeBg = chrome ? getComputedStyle(chrome).backgroundColor : "";
    const chromeOpaque =
      chrome &&
      chromeBg !== "rgba(0, 0, 0, 0)" &&
      chromeBg !== "transparent" &&
      !chromeBg.endsWith(", 0)");
    if (!shell) return { ok: false, reason: "no .app-shell-scroll" };
    const shellOp = parseFloat(getComputedStyle(shell).opacity);
    const shellH = shell.getBoundingClientRect().height;
    if (shellH < 80) return { ok: false, reason: `shell height ${shellH}`, chromeOpaque, shellOp };
    if (shellOp < 0.05) return { ok: false, reason: `shell opacity ${shellOp}`, chromeOpaque };
    const nodes = shell.querySelectorAll(".card, .screen, section, h1, .h, button, nav, [class*='card']");
    for (const el of nodes) {
      const r = el.getBoundingClientRect();
      const op = parseFloat(getComputedStyle(el).opacity);
      const vis = getComputedStyle(el).visibility;
      const disp = getComputedStyle(el).display;
      if (disp === "none" || vis === "hidden" || op < 0.2) continue;
      if (r.height >= 36 && r.width >= 80) {
        return { ok: true, h: r.height, chromeOpaque, shellOp, shellH };
      }
    }
    return { ok: false, reason: "no block with height/opacity", chromeOpaque, shellOp, shellH };
  });
}

async function main() {
  await mkdir(shotDir, { recursive: true });
  const preview = await startPreview();
  const iPhone = devices["iPhone 12"];
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...iPhone, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.addInitScript({ content: tgInitScript() });
  await page.addInitScript(() => {
    localStorage.setItem("wu-settings-cache", JSON.stringify({ theme: "ocean", haptics: true, hideBalanceOnStart: false }));
    localStorage.setItem("wu-theme", "ocean");
    localStorage.setItem("wu-theme-chosen", "1");
    localStorage.setItem("wu-theme-record", JSON.stringify({ theme: "ocean", at: 1 }));
    localStorage.setItem("wu-onboarding-v2-done", "1");
    localStorage.setItem("wu-consent-ok", "1");
    localStorage.setItem("wu-seen-900001", JSON.stringify({ assets: 1, trade: 1, bot: 1 }));
    localStorage.setItem("wu-bot-intro-seen", "1");
    for (const k of ["wu-tip-home", "wu-tip-assets", "wu-tip-futures", "wu-tip-referrals", "wu-tip-wallet"]) {
      localStorage.setItem(k, "1");
    }
  });
  await page.route("**/fonts.googleapis.com/**", (route) => route.abort());
  await page.route("**/fonts.gstatic.com/**", (route) => route.abort());
  await wireApi(page);
  await page.goto(`${BASE}/?tab=home`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.getByRole("button", { name: "Понятно" }).click({ timeout: 2000 }).catch(() => {});
  await page.getByRole("button", { name: "Пропустить" }).click({ timeout: 1500 }).catch(() => {});
  const ready = await waitScreenReady(page, { textRe: "Главная", timeout: 90_000 });
  if (!ready) {
    await page.screenshot({ path: join(shotDir, "FAIL-boot.png"), fullPage: true });
    const dbg = await page.evaluate(() => ({
      html: document.body?.innerText?.slice(0, 500),
      hasShell: Boolean(document.querySelector(".app-shell-scroll, [data-app-scroll='main']")),
      hasApp: Boolean(document.querySelector(".app.ui-v2")),
    }));
    console.error("boot not ready:", dbg);
    await browser.close();
    preview.kill("SIGTERM");
    process.exit(1);
  }
  await page.waitForSelector(".app-shell-scroll, [data-app-scroll='main']", { timeout: 15_000 });
  await page.waitForTimeout(800);

  let failed = false;
  if (await assertTapThrough(page)) failed = true;
  await page.getByRole("button", { name: "Главная", exact: true }).click({ timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(400);
  for (const tab of TABS) {
    await page.getByRole("button", { name: tab.label, exact: true }).click({ timeout: 20_000 });
    await page.getByRole("button", { name: "Понятно" }).click({ timeout: 800 }).catch(() => {});
    const tabReady = await waitScreenReady(page, { textRe: tab.ready.source, timeout: 35_000 });
    if (!tabReady) {
      console.error(`FAIL tab ${tab.id}: screen text not ready`);
      failed = true;
    }
    await page.waitForTimeout(700);
    const check = await assertShellContent(page);
    const path = join(shotDir, `tab-${tab.id}.png`);
    await page.screenshot({ path, fullPage: false });
    if (!check.ok) {
      console.error(`FAIL tab ${tab.id}:`, check);
      failed = true;
    } else {
      console.log(`OK tab ${tab.id}:`, check);
    }
  }

  await page.getByRole("button", { name: "Кошелёк" }).click();
  await page.waitForTimeout(500);
  const depositBtn = page.getByRole("button", { name: /Пополнить/i }).first();
  if (await depositBtn.isVisible().catch(() => false)) {
    await depositBtn.click();
    await page.waitForTimeout(600);
    const input = page.locator('input[inputmode="decimal"], input[type="text"]').first();
    await input.click().catch(() => {});
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(shotDir, "sheet-deposit-focus.png"), fullPage: false });
    const sheetZ = await page.evaluate(() => {
      const portal = document.getElementById("wu-sheet-portal");
      return portal ? getComputedStyle(portal).zIndex : null;
    });
    console.log("deposit sheet z-index portal:", sheetZ);
  } else {
    console.warn("deposit button not found — skip sheet screenshot");
  }

  await browser.close();
  preview.kill("SIGTERM");

  if (failed) process.exit(1);
  console.log("OK tab-shell-visible — screenshots in", shotDir);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});