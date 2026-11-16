/** Преобразование свечей WhaleUnion → lightweight-charts. */

import { toHeikinAshi } from "./heikinAshi.js";
import { dedupeCandlesByTf } from "./candleSeriesPrep.js";

export function candleTimeSec(t) {
  return Math.floor(Number(t) / 1000);
}

export function prepareCandles(raw, tfId, chartType = "candle") {
  let src = dedupeCandlesByTf(Array.isArray(raw) ? raw : [], tfId);
  if (chartType === "heikin") src = toHeikinAshi(src);
  return src;
}

export function toLwcCandles(candles, chartType = "candle", tfId = "15m") {
  const src = prepareCandles(candles, tfId, chartType);
  const out = [];
  const seen = new Set();
  for (const c of src) {
    const time = candleTimeSec(c.t);
    if (seen.has(time)) continue;
    seen.add(time);
    out.push({
      time,
      open: c.o,
      high: c.h,
      low: c.l,
      close: c.c,
      vol: c.v,
    });
  }
  return out;
}

export function toLwcLine(candles, chartType = "candle", tfId = "15m") {
  return toLwcCandles(candles, chartType, tfId).map((b) => ({ time: b.time, value: b.close }));
}

export function toLwcVolume(candles, tfId = "15m") {
  const src = dedupeCandlesByTf(candles, tfId);
  return src.map((c) => ({
    time: candleTimeSec(c.t),
    value: c.v ?? 0,
    color: c.c >= c.o ? "rgba(34,197,94,0.55)" : "rgba(239,68,68,0.55)",
  }));
}
