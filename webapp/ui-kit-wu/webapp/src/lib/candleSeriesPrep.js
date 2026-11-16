/** Нормализация свечей перед графиком: merge, dedupe, sort. */

import { mergeCandleSeries } from "./chartMath.js";
import { tfMs } from "./tfMs.js";

export { mergeCandleSeries };

/** Склеить две страницы и убрать дубликаты по bucket времени. */
export function mergeDedupeCandles(existing, incoming, tfId = "15m") {
  const merged = mergeCandleSeries(existing, incoming);
  return dedupeCandlesByTf(merged, tfId);
}

export function dedupeCandlesByTf(candles, tfId = "15m") {
  const ms = tfMs(tfId);
  const map = new Map();
  for (const c of candles || []) {
    if (!(c?.t > 0)) continue;
    const bucket = Math.floor(Number(c.t) / ms) * ms;
    map.set(bucket, { ...c, t: bucket });
  }
  return [...map.values()].sort((a, b) => a.t - b.t);
}

/** Проверка равномерности шага (для тестов и логов). */
export function findCandleGaps(candles, tfId = "15m") {
  const ms = tfMs(tfId);
  const gaps = [];
  for (let i = 1; i < (candles?.length ?? 0); i++) {
    const dt = candles[i].t - candles[i - 1].t;
    if (dt > ms * 1.5) gaps.push({ after: candles[i - 1].t, before: candles[i].t, bars: Math.round(dt / ms) - 1 });
  }
  return gaps;
}
