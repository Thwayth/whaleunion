/** Преобразование свечей WhaleUnion → lightweight-charts. */

import { toHeikinAshi } from "./heikinAshi.js";

export function candleTimeSec(t) {
  return Math.floor(Number(t) / 1000);
}

export function toLwcCandles(candles, chartType = "candle") {
  let src = Array.isArray(candles) ? candles : [];
  if (chartType === "heikin") src = toHeikinAshi(src);
  const out = [];
  let lastSec = -1;
  for (const c of src) {
    if (!(c?.t > 0)) continue;
    let time = candleTimeSec(c.t);
    if (time <= lastSec) time = lastSec + 1;
    lastSec = time;
    out.push({
      time,
      open: c.o,
      high: c.h,
      low: c.l,
      close: c.c,
    });
  }
  return out;
}

export function toLwcLine(candles, chartType = "candle") {
  const bars = toLwcCandles(candles, chartType);
  return bars.map((b) => ({ time: b.time, value: b.close }));
}

export function lwcBarCount(bars) {
  return bars?.length ?? 0;
}
