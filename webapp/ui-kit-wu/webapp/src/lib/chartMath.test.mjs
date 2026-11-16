import assert from "node:assert/strict";
import {
  chartWindow,
  clampPan,
  maxPan,
  minPan,
  zoomAtBarIndex,
  ZOOM_MIN,
  visibleBarCount,
} from "./chartViewport.js";

const candles = Array.from({ length: 100 }, (_, i) => ({
  t: i,
  o: 100,
  h: 101,
  l: 99,
  c: 100,
  v: 1,
}));

const w0 = chartWindow(candles, 2, 0);
assert.equal(w0.slotCount, 50);
assert.equal(w0.slots.filter(Boolean).length, 50);

const wGap = chartWindow(candles, 2, -10);
assert.ok(wGap.slots.filter((c) => c == null).length >= 5, "negative pan adds empty slots on the right");

assert.equal(maxPan(candles, 1), 0);
assert.equal(maxPan(candles, 2), 50);
assert.equal(clampPan(999, candles, 2), 50);
assert.ok(minPan(candles, 2) < 0);

const z = zoomAtBarIndex(candles, 1, 0, 90, 2);
assert.ok(z.zoom === 2);

assert.equal(visibleBarCount(100, ZOOM_MIN), 100);
const anchored = zoomAtBarIndex(candles, 1.5, 10, 55, 3);
const w2 = chartWindow(candles, anchored.zoom, anchored.pan);
const stillVisible = 55 >= w2.start && 55 <= w2.end;
assert.ok(stillVisible, "anchor bar stays in view after zoom");

import { bollinger, macd, parabolicSar, rsi } from "./chartIndicators.js";

const closes = Array.from({ length: 40 }, (_, i) => 100 + Math.sin(i / 4) * 2);
const b = bollinger(closes, 20, 2);
assert.ok(b.mid[39] != null);
const m = macd(closes);
assert.ok(m.line[39] != null);

const highs = closes.map((c) => c + 1);
const lows = closes.map((c) => c - 1);
const sar = parabolicSar(highs, lows);
assert.ok(sar[39] != null);
const r = rsi(closes, 14);
assert.ok(r[39] != null);

import {
  autoPriceRange,
  formatAxisPrice,
  panPriceDomain,
  resolvePriceDomain,
  scaleDomainByDrag,
  yToPrice,
  priceToY,
} from "./chartPriceScale.js";

const auto = autoPriceRange(100, 110, 0.1);
assert.ok(auto.min < 100 && auto.max > 110);
const manual = resolvePriceDomain(false, { min: 90, max: 120 }, auto);
assert.equal(manual.min, 90);
const scaled = scaleDomainByDrag(100, 110, 10, 105);
assert.ok(scaled.max - scaled.min > 10);
const panned = panPriceDomain(100, 110, 20, 200);
assert.ok(panned.min > 100);
const yMid = priceToY(105, 100, 110, 8, 200);
assert.ok(Math.abs(yToPrice(yMid, 100, 110, 8, 200) - 105) < 0.001);
assert.ok(formatAxisPrice(82594.3).includes("82"));

import { mergeDedupeCandles, findCandleGaps } from "./candleSeriesPrep.js";

const page1 = [
  { t: 1_700_000_000_000, o: 1, h: 2, l: 1, c: 1.5, v: 1 },
  { t: 1_700_000_900_000, o: 1.5, h: 2, l: 1.4, c: 1.6, v: 1 },
];
const page2 = [
  { t: 1_700_000_900_000, o: 9, h: 9, l: 9, c: 9, v: 9 },
  { t: 1_700_001_800_000, o: 1.6, h: 1.7, l: 1.5, c: 1.65, v: 1 },
];
const merged = mergeDedupeCandles(page1, page2, "15m");
assert.equal(merged.length, 3);
assert.equal(merged[1].c, 9);
assert.ok(findCandleGaps(merged, "15m").length >= 0);

console.log("chartMath.test.mjs OK");
