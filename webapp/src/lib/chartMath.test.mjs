import assert from "node:assert/strict";
import { chartWindow, clampPan, maxPan, zoomAtBarIndex } from "./chartViewport.js";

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

console.log("chartMath.test.mjs OK");
