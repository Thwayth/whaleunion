/** Ценовая шкала (TradingView-like): домен, метки, жесты. */

function axisDecimals(p) {
  const a = Math.abs(p);
  if (a >= 10000) return 1;
  if (a >= 1000) return 2;
  if (a >= 1) return 2;
  if (a >= 0.01) return 4;
  return 6;
}

export const PRICE_SCALE_K = 0.005;
export const AUTO_PAD_RATIO = 0.1;

export function autoPriceRange(rawMin, rawMax, paddingRatio = AUTO_PAD_RATIO) {
  if (!(rawMax > rawMin)) {
    const m = rawMax || rawMin || 1;
    const pad = m * 0.001;
    return { min: m - pad, max: m + pad };
  }
  const span = rawMax - rawMin;
  const pad = span * paddingRatio;
  return { min: rawMin - pad, max: rawMax + pad };
}

export function resolvePriceDomain(autoScale, manual, auto) {
  if (autoScale) return { min: auto.min, max: auto.max };
  if (manual && Number.isFinite(manual.min) && Number.isFinite(manual.max) && manual.max > manual.min) {
    return { min: manual.min, max: manual.max };
  }
  return { min: auto.min, max: auto.max };
}

/** deltaY > 0 (вниз) → диапазон шире. */
export function scaleDomainByDrag(min, max, deltaY, anchorPrice) {
  const scale = Math.exp(deltaY * PRICE_SCALE_K);
  const span = Math.max((max - min) * scale, 1e-12);
  const center = anchorPrice != null ? anchorPrice : (min + max) / 2;
  return { min: center - span / 2, max: center + span / 2 };
}

/** Сдвиг домена при вертикальном пане (py растёт вниз → контент вверх → цены ниже). */
export function panPriceDomain(min, max, deltaY, innerPlotHeight) {
  const span = max - min;
  const pricePerPx = span / Math.max(1, innerPlotHeight);
  const shift = deltaY * pricePerPx;
  return { min: min + shift, max: max + shift };
}

export function priceToY(price, min, max, padTop, pricePaneHeight) {
  const inner = Math.max(1, pricePaneHeight - padTop);
  return padTop + (1 - (price - min) / (max - min)) * inner;
}

export function yToPrice(y, min, max, padTop, pricePaneHeight) {
  const inner = Math.max(1, pricePaneHeight - padTop);
  return max - ((y - padTop) / inner) * (max - min);
}

/** «Красивый» шаг: ~50–80 px между метками. */
export function niceTicksByPixels(min, max, pricePaneHeight, padTop = 8, targetPx = 65) {
  const inner = Math.max(1, pricePaneHeight - padTop);
  const span = max - min;
  if (!(span > 0)) return [min];
  const approx = inner / targetPx;
  const raw = span / Math.max(1, approx);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 0.001; v += step) ticks.push(v);
  return ticks.length ? ticks : [min, max];
}

export function formatAxisPrice(price) {
  const d = axisDecimals(price);
  return price.toLocaleString("ru-RU", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
}
