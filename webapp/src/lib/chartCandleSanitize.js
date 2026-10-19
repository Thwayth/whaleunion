/** Валидация OHLC перед отрисовкой и индикаторами. */

export function isValidCandle(c) {
  if (!c || typeof c !== "object") return false;
  const { o, h, l, c: cl, t } = c;
  if (!Number.isFinite(t) || t <= 0) return false;
  if (![o, h, l, cl].every((v) => Number.isFinite(v) && v > 0)) return false;
  if (h < l) return false;
  if (h < Math.max(o, cl) || l > Math.min(o, cl)) return false;
  return true;
}

export function sanitizeCandles(bars) {
  const out = (bars || []).filter(isValidCandle);
  const dropped = (bars?.length || 0) - out.length;
  if (dropped > 0 && typeof console !== "undefined") {
    const bad = (bars || []).find((b) => !isValidCandle(b));
    console.warn("[chart] dropped invalid candles:", dropped, bad);
  }
  return out;
}
