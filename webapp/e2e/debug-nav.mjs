import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import { apiMocks, INIT_DATA } from "./smoke-mocks.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4173;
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
    child.on("error", reject);
  });
}

const tgInitScript = `(() => {
  const user = { id: 900001, first_name: "Smoke", username: "smoke" };
  window.Telegram = {
    WebApp: {
      initData: ${JSON.stringify(INIT_DATA)},
      initDataUnsafe: { user },
      ready: () => {},
      expand: () => {},
      disableVerticalSwipes: () => {},
      SettingsButton: { show: () => {}, hide: () => {}, onClick: () => {}, offClick: () => {} },
    },
  };
})();`;

async function main() {
  const preview = await startPreview();
  const browser = await chromium.launch({ headless: true, channel: "msedge" });
  const ctx = await browser.newContext({ ...devices["iPhone 12"], viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(tgInitScript);
  const page = await ctx.newPage();
  await page.route("**/telegram.org/js/telegram-web-app.js", (route) => route.abort());
  await page.route(/whaleunion\.onrender\.com\/api\//, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const table = apiMocks({ theme: "ocean", consentOk: true });
    const body = table[path];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body !== undefined ? body : {}),
    });
  });
  await page.goto(`${BASE}/?tab=home`);
  await page.waitForTimeout(5000);
  const bodyText = await page.locator("body").innerText();
  console.log("BODY (first 800 chars):\n", bodyText.slice(0, 800));
  await page.screenshot({ path: join(root, "screenshots-pre-merge", "debug.png") });
  await browser.close();
  preview.kill("SIGTERM");
}

main().catch(console.error);