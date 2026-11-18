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
    const depMatch = path.match(/^\/api\/deposit-address\/([^/]+)$/);
    if (depMatch) {
      const net = depMatch[1];
      const mock = table[`/api/deposit-address/${net}`] || {
        address: net === "bep20" ? "0xSmokeBep20Wallet000000000001" : "TSmokeDemoWalletAddress0001",
        network: net,
      };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(mock) });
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
    window.__WU_SHEET_OPEN_LOG__ = true;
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
    if (tab.id === "trade") {
      for (const vw of [375, 390, 430]) {
        await page.setViewportSize({ width: vw, height: 844 });
        await page.waitForTimeout(250);
        const bar = page.locator("#wu-chrome-portal .trade-bar.trade-bar-fixed");
        const box = await bar.boundingBox().catch(() => null);
        const expectW = vw - 24;
        if (!box || Math.abs(box.width - expectW) > 3) {
          console.error(`FAIL trade-bar width @${vw}`, { w: box?.width, expect: expectW });
          failed = true;
        } else {
          console.log(`OK trade-bar width @${vw}:`, box.width);
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: join(shotDir, "trade-bottom.png"), fullPage: false });
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Главная", exact: true }).click({ timeout: 12_000 }).catch(() => {});
  await page.waitForTimeout(300);
  const nav = page.locator('nav[aria-label="Основная навигация"]');
  await nav.screenshot({ path: join(shotDir, "nav-390.png") });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(300);
  await nav.screenshot({ path: join(shotDir, "nav-375.png") });
  const labels = await page.evaluate(() =>
    [...document.querySelectorAll(".nav .nav-lbl")].map((el) => ({ text: el.textContent?.trim(), w: el.scrollWidth, cw: el.clientWidth })),
  );
  for (const lb of labels) {
    if (!lb.text || lb.w > lb.cw + 1) {
      console.error("FAIL nav label clip", lb);
      failed = true;
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Кошелёк", exact: true }).click();
  await waitScreenReady(page, { textRe: /USDT|Пополнить/i, timeout: 25_000 });
  const depositBtn = page.getByRole("button", { name: /^Пополнить$/ }).first();
  if (await depositBtn.isVisible().catch(() => false)) {
    await depositBtn.click();
    await page.waitForFunction(
      () => document.body.classList.contains("sheet-open") && !document.querySelector("#wu-chrome-portal .nav")?.offsetParent,
      null,
      { timeout: 8000 },
    ).catch(() => failed = true);
    const navHidden = await page.evaluate(() => {
      const n = document.querySelector("#wu-chrome-portal .nav");
      if (!n) return true;
      const st = getComputedStyle(n);
      return st.display === "none" || st.visibility === "hidden";
    });
    if (!navHidden) {
      console.error("FAIL: nav visible with deposit sheet");
      failed = true;
    } else {
      console.log("OK deposit sheet: body.sheet-open, nav hidden");
    }
    await page.getByRole("tab", { name: "BEP20" }).click();
    await page.getByRole("tab", { name: "ERC20" }).click();
    await page.getByRole("tab", { name: "BEP20" }).click();
    await page.waitForTimeout(700);
    const bepOk = await page
      .getByText(/Адрес для пополнения · BNB Smart Chain/)
      .isVisible()
      .catch(() => false);
    const bepHint = await page.getByText(/BNB Smart Chain \(BEP20\)/).isVisible().catch(() => false);
    if (!bepOk || !bepHint) {
      console.error("FAIL BEP20 deposit copy mismatch", { bepOk, bepHint });
      failed = true;
    }
    const txid = page.getByPlaceholder(/hash транзакции/i);
    await txid.click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(shotDir, "sheet-deposit-txid-focus.png"), fullPage: false });
    await page.locator("#wu-sheet-portal").getByText("Закрыть", { exact: true }).click({ force: true });
    const closed = await page
      .waitForFunction(
        () => !document.body.classList.contains("sheet-open") && !document.querySelector("#wu-sheet-portal .wu-paper-sheet"),
        null,
        { timeout: 8000 },
      )
      .then(() => true)
      .catch(() => false);
    if (!closed) {
      console.error("FAIL: deposit sheet did not close");
      failed = true;
    }
    await page.waitForTimeout(400);
  } else {
    console.warn("deposit button not found — skip deposit screenshots");
    failed = true;
  }

  const withdrawBtn = page.getByRole("button", { name: /^Вывести$/ }).first();
  if (await withdrawBtn.isVisible().catch(() => false)) {
    await withdrawBtn.click();
    await page.waitForFunction(() => document.body.classList.contains("sheet-open"), null, { timeout: 8000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(shotDir, "sheet-withdraw.png"), fullPage: false });
    await page.getByRole("button", { name: "Закрыть" }).click().catch(() => {});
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