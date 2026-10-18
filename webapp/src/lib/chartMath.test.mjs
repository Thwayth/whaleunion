import assert from "node:assert/strict";
import {
  chartWindow,
  clampPan,
  maxPan,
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

assert.equal(chartWindow(candles, 2, 0).view.length, 50);
assert.equal(maxPan(candles, 1), 0);
assert.equal(maxPan(candles, 2), 50);
assert.equal(clampPan(999, candles, 2), 50);

const z = zoomAtBarIndex(candles, 1, 0, 90, 2);
assert.ok(z.zoom === 2);
assert.ok(z.pan >= 0);

assert.equal(visibleBarCount(100, ZOOM_MIN), 100);
const anchored = zoomAtBarIndex(candles, 1.5, 10, 55, 3);
const w1 = chartWindow(candles, 1.5, 10);
const w2 = chartWindow(candles, anchored.zoom, anchored.pan);
const stillVisible = 55 >= w2.start && 55 < w2.end;
assert.ok(stillVisible, "anchor bar stays in view after zoom");

import { bollinger, macd } from "./chartIndicators.js";

const closes = Array.from({ length: 40 }, (_, i) => 100 + Math.sin(i / 4) * 2);
const b = bollinger(closes, 20, 2);
assert.ok(b.mid[39] != null);
const m = macd(closes);
assert.ok(m.line[39] != null);

console.log("chartMath.test.mjs OK");
