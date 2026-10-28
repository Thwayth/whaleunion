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

function priceNearRef(value, refPx) {
  if (!(value > 0) || !(refPx > 0)) return true;
  const ratio = value / refPx;
  return ratio >= 0.02 && ratio <= 50;
}

/** Свечи не от другой пары (BTC close/фитиль ~80k на ADA ~0.23). */
export function candlesPlausibleForPair(candles, pair) {
  if (!Array.isArray(candles) || !candles.length || !pair) return false;
  const px = Number(pair.markPrice ?? pair.price);
  if (!(px > 0)) return true;
  for (const bar of candles) {
    if (!bar) return false;
    for (const v of [bar.c, bar.o, bar.h, bar.l]) {
      if (!priceNearRef(v, px)) return false;
    }
    const spikeH = Number(bar.spikeWickHigh ?? bar.spikePeakPrice);
    if (spikeH > 0 && !priceNearRef(spikeH, px)) return false;
  }
  return true;
}

/** Пик пролива не должен быть от чужой монеты (BTC spike на альте). */
export function spikePeakPlausibleForBar(bar, peak) {
  const ref = Number(bar?.c ?? bar?.o);
  if (!(peak > 0) || !(ref > 0)) return true;
  return priceNearRef(peak, ref);
}

/** Убрать чужой BTC-фитиль с альта (оставить OHLC у цены пары). */
export function clampCandlesToPair(candles, pair) {
  if (!Array.isArray(candles) || !candles.length || !pair) return candles;
  const px = Number(pair.markPrice ?? pair.price);
  if (!(px > 0)) return candles;
  return candles.map((bar) => {
    if (!bar || priceNearRef(bar.h, px) && priceNearRef(bar.l, px)) return bar;
    const c = Number(bar.c) || px;
    const o = Number(bar.o) || c;
    return {
      ...bar,
      h: Math.max(c, o, px * 1.08),
      l: Math.min(c, o, px * 0.92),
      spikeLock: undefined,
      spikeWickHigh: undefined,
      spikeWickLow: undefined,
      spikePeakPrice: undefined,
      spikeTroughPrice: undefined,
      spikeSettled: undefined,
    };
  });
}
