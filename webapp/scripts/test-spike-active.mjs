import { ingestSingleSpike, isSpikeActive, effectiveMarkPrice } from "../src/lib/marketSpikes.js";

const st = Date.now();
const spike = ingestSingleSpike(
  { asset: "BTC", to: 95000, fromPrice: 80724, startedAt: st, until: st + 700, durationMs: 700 },
  st,
);

console.log("aliveMs", spike.until - Date.now());
console.log("active", isSpikeActive("BTC"));
console.log("mark", effectiveMarkPrice("BTC", 80724));
if (!isSpikeActive("BTC") || effectiveMarkPrice("BTC", 80724) !== 95000) {
  console.error("FAIL fresh spike");
  process.exit(1);
}
console.log("PASS fresh spike");
