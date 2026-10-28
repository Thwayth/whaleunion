import { mergeCandleSeries, mergeKlinePoll, applySpikeToCandles } from "../src/lib/chartMath.js";

const t = 1_700_000_000_000;
let bar = { t, o: 80000, h: 80200, l: 79900, c: 80100, v: 1 };
const spike = { to: 99000, fromPrice: 80100, startedAt: Date.now() - 1000, until: Date.now() - 200, durationMs: 700 };
bar = applySpikeToCandles([bar], spike, 80100)[0];

const mexcPoll = [{ t, o: 80000, h: 80250, l: 79850, c: 80050, v: 2 }];
const afterMerge = mergeKlinePoll([bar], mexcPoll);
const last = afterMerge[afterMerge.length - 1];

console.log("after MEXC poll", { h: last.h, l: last.l, c: last.c, peak: last.spikePeakPrice });
if (last.h < 99000) {
  console.error("FAIL: wick wiped by poll");
  process.exit(1);
}

const mexcNewBar = [
  { t, o: 80000, h: 80250, l: 79850, c: 80050, v: 2 },
  { t: t + 900_000, o: 80050, h: 80100, l: 79900, c: 80020, v: 1 },
];
const afterNew = mergeKlinePoll([bar], mexcNewBar);
const closed = afterNew.find((c) => c.t === t);
console.log("closed bar after new candle", { h: closed?.h, peak: closed?.spikePeakPrice });
if (!closed || closed.h < 99000) {
  console.error("FAIL: wick lost when new bar opened");
  process.exit(1);
}
console.log("PASS wick persists through poll and new bar");
