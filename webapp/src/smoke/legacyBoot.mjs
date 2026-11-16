import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const app = readFileSync(join(root, "App.jsx"), "utf8");
const main = readFileSync(join(root, "main.jsx"), "utf8");
const markets = readFileSync(join(root, "data", "markets.js"), "utf8");
const splash = readFileSync(join(root, "components", "Splash.jsx"), "utf8");

assert.ok(!app.includes("BootSplash"), "legacy App must not render BootSplash");
assert.ok(!app.includes("UiV2Provider"), "pre-v2 App must not gate UI v2");
assert.ok(main.includes("styles/wu/index.css"), "legacy bundle needs wu CSS for .seg and splash vars");
assert.match(markets, /price, change: quote\[1\]/, "markets.makePair must seed stub price until MEXC");
assert.ok(splash.includes("fixed inset-0"), "splash component must be full-screen overlay");
assert.ok(!splash.includes("INSTITUTIONAL"), "no stuck kit marketing splash copy");

console.log("OK legacy boot smoke");