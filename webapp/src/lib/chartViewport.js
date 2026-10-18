/** Zoom/pan viewport math (no React, no markets). */

/** Меньше zoom → больше свечей на экране (до всей истории). Больше zoom → сильное приближение. */
export const ZOOM_MIN = 0.35;
export const ZOOM_MAX = 18;
export const MIN_VISIBLE_BARS = 6;

export function visibleBarCount(n, zoom) {
  if (n <= 0) return MIN_VISIBLE_BARS;
  const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));
  const raw = Math.round(n / z);
  return Math.max(MIN_VISIBLE_BARS, Math.min(n, raw));
}

export function chartWindow(candles, zoom, pan) {
  const n = candles.length;
  const count = visibleBarCount(n, zoom);
  const end = Math.max(count, n - pan);
  const start = Math.max(0, end - count);
  return { start, end, count, view: candles.slice(start, end) };
}

export function maxPan(candles, zoom) {
  const n = candles?.length ?? 0;
  if (n === 0) return 0;
  const count = visibleBarCount(n, zoom);
  return Math.max(0, n - count);
}

export function clampPan(pan, candles, zoom) {
  return Math.max(0, Math.min(maxPan(candles, zoom), pan));
}

/** Индекс свечи под X внутри plot (0..plotW). */
export function barIndexAtPlotX(start, count, plotW, px) {
  if (count <= 0 || plotW <= 0) return start;
  const slot = plotW / count;
  const i = Math.floor(px / slot);
  return start + Math.max(0, Math.min(count - 1, i));
}

/**
 * Zoom с сохранением якорной свечи под курсором/щипком (как Binance).
 * anchorGlobalIndex — глобальный индекс свечи в series.
 */
export function zoomAtBarIndex(candles, zoom, pan, anchorGlobalIndex, nextZoom) {
  const n = candles?.length ?? 0;
  if (n === 0) return { zoom: nextZoom, pan: 0 };

  const z0 = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));
  const z1 = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, nextZoom));
  const { start: s0, count: c0 } = chartWindow(candles, z0, pan);
  const anchor = Math.max(0, Math.min(n - 1, anchorGlobalIndex));

  const rel = c0 > 0 ? (anchor - s0 + 0.5) / c0 : 0.5;
  const c1 = visibleBarCount(n, z1);
  let s1 = Math.round(anchor + 0.5 - rel * c1);
  s1 = Math.max(0, Math.min(Math.max(0, n - c1), s1));
  const end1 = s1 + c1;
  const pan1 = clampPan(n - end1, candles, z1);
  return { zoom: z1, pan: pan1 };
}

/** Сдвиг pan при перетаскивании: dx px → бары (1:1 с шириной окна). */
export function panShiftFromDrag(dx, count, plotW) {
  if (!plotW || count <= 0) return 0;
  const slot = plotW / count;
  return Math.round(-dx / slot);
}
