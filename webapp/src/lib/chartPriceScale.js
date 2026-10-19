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

export const AUTO_PAD_RATIO = 0.15;

/** k так, что протяжка на всю высоту графика ≈ ×3 диапазона. */
export function priceScaleK(innerPlotHeight) {
  const h = Math.max(120, innerPlotHeight || 200);
  return Math.log(3) / h;
}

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

function clampSpan(span, autoSpan, minTickSpan) {
  const minSpan = Math.max(minTickSpan, autoSpan * 0.02);
  const maxSpan = autoSpan * 5;
  return Math.min(maxSpan, Math.max(minSpan, span));
}

/** deltaY > 0 (вниз) → диапазон шире. Центр — середина текущего диапазона. */
export function scaleDomainByDrag(min, max, deltaY, _anchorPrice, refMin, refMax, innerPlotHeight = 200) {
  const refLo = Number.isFinite(refMin) ? refMin : min;
  const refHi = Number.isFinite(refMax) ? refMax : max;
  const autoSpan = Math.max(refHi - refLo, refHi * 0.0005, 1e-9);
  const minTick = Math.max(20, refHi * 0.00025);
  const k = priceScaleK(innerPlotHeight);
  const scale = Math.exp(Math.max(-80, Math.min(80, deltaY)) * k);
  const span0 = Math.max(max - min, autoSpan * 0.05);
  const span = clampSpan(span0 * scale, autoSpan, minTick);
  const center = (min + max) / 2;
  let nmin = center - span / 2;
  let nmax = center + span / 2;
  if (refLo > 0) nmin = Math.max(0, nmin);
  return { min: nmin, max: nmax };
}

/** Сдвиг домена по вертикали (ширина сохраняется). */
export function panPriceDomain(min, max, deltaY, innerPlotHeight, refMin, refMax) {
  const span = max - min;
  const pricePerPx = span / Math.max(1, innerPlotHeight);
  const shift = deltaY * pricePerPx;
  let nmin = min + shift;
  let nmax = max + shift;
  const refLo = Number.isFinite(refMin) ? refMin : nmin;
  const refHi = Number.isFinite(refMax) ? refMax : nmax;
  const autoSpan = Math.max(refHi - refLo, 1e-9);
  if (refLo > 0 && nmin < refLo - autoSpan * 2) {
    const d = refLo - autoSpan * 2 - nmin;
    nmin += d;
    nmax += d;
  }
  if (nmax > refHi + autoSpan * 2) {
    const d = nmax - (refHi + autoSpan * 2);
    nmin -= d;
    nmax -= d;
  }
  return { min: nmin, max: nmax };
}

export function priceToY(price, min, max, padTop, pricePaneHeight) {
  const inner = Math.max(1, pricePaneHeight - padTop);
  const denom = max - min || 1e-9;
  return padTop + (1 - (price - min) / denom) * inner;
}

export function yToPrice(y, min, max, padTop, pricePaneHeight) {
  const inner = Math.max(1, pricePaneHeight - padTop);
  const denom = max - min || 1e-9;
  return max - ((y - padTop) / inner) * denom;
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

/** Видимые свечи полностью вне диапазона? */
export function candlesOffScreen(view, min, max) {
  if (!view?.length) return null;
  const lo = Math.min(...view.map((c) => c.l));
  const hi = Math.max(...view.map((c) => c.h));
  if (hi < min) return "below";
  if (lo > max) return "above";
  return null;
}
