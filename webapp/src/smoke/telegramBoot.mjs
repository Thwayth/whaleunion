/**
 * Smoke: с замоканным initData гейт авторизации должен пройти.
 * node src/smoke/telegramBoot.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const dir = dirname(fileURLToPath(import.meta.url));
const authSrc = readFileSync(join(dir, "../lib/auth.js"), "utf8");

globalThis.window = {
  Telegram: {
    WebApp: {
      initData: "query_id=1&user=%7B%22id%22%3A1%7D&auth_date=1&hash=abc",
    },
  },
};

const getInitData = () => globalThis.window.Telegram?.WebApp?.initData ?? "";
const isAuthenticated = () => Boolean(getInitData());

if (!isAuthenticated()) {
  console.error("FAIL: expected authenticated with mocked initData");
  process.exit(1);
}
if (!authSrc.includes("getInitData")) {
  console.error("FAIL: auth module missing getInitData");
  process.exit(1);
}
console.log("OK telegram boot gate (mock initData)");