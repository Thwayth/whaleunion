/** Симуляция reload: чистые свечи MEXC + wicks с API. */
import { applyPersistedWicksToCandles, mergeKlinePoll } from "../src/lib/chartMath.js";
import { ingestSpikeWicks } from "../src/lib/marketSpikes.js";
import { getPersistedWicksForBase } from "../src/lib/marketSpikes.js";

const tf = "15m";
const barT = Math.floor(Date.now() / (15 * 60 * 1000)) * 15 * 60 * 1000;
const startedAt = barT + 60_000;

ingestSpikeWicks([{ asset: "BTC", startedAt, peak: 86000, fromPrice: 80100 }]);

const freshMexc = [{ t: barT, o: 80000, h: 80200, l: 79900, c: 80100, v: 1 }];
let series = applyPersistedWicksToCandles(freshMexc, getPersistedWicksForBase("BTC"), tf);
let last = series[series.length - 1];
console.log("reload apply", { h: last.h, c: last.c });

const poll = [{ t: barT, o: 80000, h: 80250, l: 79850, c: 80050, v: 3 }];
series = mergeKlinePoll(series, poll);
series = applyPersistedWicksToCandles(series, getPersistedWicksForBase("BTC"), tf);
last = series[series.length - 1];
console.log("after poll", { h: last.h, c: last.c });

if (last.h < 86000) {
  console.error("FAIL reload wick");
  process.exit(1);
}
console.log("PASS reload wick persists");
