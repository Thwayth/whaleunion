/** Ценовая шкала (TradingView-like): домен, метки, жесты. */

import { formatPrice } from "./numberFormat.js";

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

/** deltaY > 0 (вниз) → диапазон шире. Ограничено ref-диапазоном видимых свечей. */
export function scaleDomainByDrag(min, max, deltaY, anchorPrice, refMin, refMax) {
  const refLo = Number.isFinite(refMin) ? refMin : min;
  const refHi = Number.isFinite(refMax) ? refMax : max;
  const refSpan = Math.max(refHi - refLo, refHi * 0.0005, 1e-9);
  const scale = Math.exp(Math.max(-120, Math.min(120, deltaY)) * PRICE_SCALE_K);
  const span0 = Math.max(max - min, refSpan * 0.02);
  const span = Math.min(refSpan * 35, Math.max(refSpan * 0.02, span0 * scale));
  const center = anchorPrice != null && anchorPrice > 0 ? anchorPrice : (min + max) / 2;
  let nmin = center - span / 2;
  let nmax = center + span / 2;
  if (refLo > 0) nmin = Math.max(0, nmin);
  nmax = Math.min(refHi * 2.5, nmax);
  nmin = Math.max(refLo * 0.5, nmin);
  if (nmax <= nmin) nmax = nmin + refSpan * 0.1;
  return { min: nmin, max: nmax };
}

/** Сдвиг домена при вертикальном пане (py растёт вниз → контент вверх → цены ниже). */
export function panPriceDomain(min, max, deltaY, innerPlotHeight, refMin, refMax) {
  const span = max - min;
  const pricePerPx = span / Math.max(1, innerPlotHeight);
  const shift = deltaY * pricePerPx;
  let nmin = min + shift;
  let nmax = max + shift;
  const refLo = Number.isFinite(refMin) ? refMin : nmin;
  const refHi = Number.isFinite(refMax) ? refMax : nmax;
  if (refLo > 0 && nmin < refLo * 0.5) {
    nmax += refLo * 0.5 - nmin;
    nmin = refLo * 0.5;
  }
  if (nmax > refHi * 2) {
    nmin -= nmax - refHi * 2;
    nmax = refHi * 2;
  }
  return { min: nmin, max: nmax };
}

/** Предохранитель: домен в разумных пределах относительно видимых свечей. */
export function isDomainSane(min, max, refMin, refMax) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return false;
  if (refMin > 0 && min < 0) return false;
  const refSpan = Math.max(refMax - refMin, refMax * 0.0003, 1e-9);
  const span = max - min;
  if (span > refSpan * 50 || span < refSpan * 0.0005) return false;
  if (refMin > 0 && min < refMin * 0.5) return false;
  if (max > refMax * 2.5) return false;
  return true;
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
  return formatPrice(price);
}
