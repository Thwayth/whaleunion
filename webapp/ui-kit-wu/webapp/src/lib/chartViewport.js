/** Zoom/pan viewport (Bybit-like): fractional pan, пустое место справа от live. */

export const ZOOM_MIN = 0.08;
export const ZOOM_MAX = 40;
export const MIN_VISIBLE_BARS = 4;
/** Доля окна — пустые «будущие» бары справа от последней свечи (pan < 0). */
/** Пустое «будущее» справа — не больше ~30% окна (Binance-like). */
export const MAX_RIGHT_GAP_RATIO = 0.3;
export const RIGHT_OFFSET_BARS = 5;

export function clampZoom(zoom) {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));
}

export function visibleBarCount(n, zoom) {
  const z = clampZoom(zoom);
  if (n <= 0) return MIN_VISIBLE_BARS;
  const raw = n / z;
  return Math.max(MIN_VISIBLE_BARS, Math.min(n, Math.round(raw)));
}

/**
 * @param pan — сдвиг от live: 0 = последняя свеча у правого края; >0 = история; <0 = зазор справа
 * @returns slots — массив длины slotCount (свеча или null)
 */
export function chartWindow(candles, zoom, pan) {
  const n = candles?.length ?? 0;
  const slotCount = n > 0 ? visibleBarCount(n, zoom) : MIN_VISIBLE_BARS;
  const p = Number(pan) || 0;
  const end = n - p;
  const start = end - slotCount;
  const slots = new Array(slotCount);
  for (let i = 0; i < slotCount; i++) {
    const gi = Math.floor(start + i);
    slots[i] = gi >= 0 && gi < n ? candles[gi] : null;
  }
  const firstGi = Math.max(0, Math.floor(start));
  const lastGi = Math.min(n, Math.ceil(end));
  return {
    start: firstGi,
    end: lastGi,
    slotCount,
    windowStart: start,
    windowEnd: end,
    pan: p,
    slots,
    view: slots.filter(Boolean),
  };
}

export function maxPan(candles, zoom) {
  const n = candles?.length ?? 0;
  if (n === 0) return 0;
  const slotCount = visibleBarCount(n, zoom);
  return Math.max(0, n - slotCount);
}

export function minPan(candles, zoom) {
  const slotCount = visibleBarCount(candles?.length ?? 0, zoom);
  return -Math.max(RIGHT_OFFSET_BARS, Math.floor(slotCount * MAX_RIGHT_GAP_RATIO));
}

export function clampPan(pan, candles, zoom) {
  const max = maxPan(candles, zoom);
  const min = minPan(candles, zoom);
  return Math.max(min, Math.min(max, pan));
}

export function barIndexAtPlotX(windowStart, slotCount, plotW, px) {
  if (slotCount <= 0 || plotW <= 0) return 0;
  const slot = plotW / slotCount;
  const i = Math.floor(px / slot);
  return Math.max(0, Math.min(slotCount - 1, i));
}

export function globalBarIndex(windowStart, slotIndex) {
  return Math.floor(windowStart + slotIndex);
}

export function zoomAtBarIndex(candles, zoom, pan, anchorGlobalIndex, nextZoom) {
  const n = candles?.length ?? 0;
  if (n === 0) return { zoom: nextZoom, pan: 0 };

  const z0 = clampZoom(zoom);
  const z1 = clampZoom(nextZoom);
  const w0 = chartWindow(candles, z0, pan);
  const anchor = Math.max(0, Math.min(n - 1, anchorGlobalIndex));
  const rel = w0.slotCount > 0 ? (anchor - w0.windowStart + 0.5) / w0.slotCount : 0.5;
  const w1 = chartWindow(candles, z1, pan);
  const slotCount1 = w1.slotCount;
  let windowStart1 = anchor + 0.5 - rel * slotCount1;
  let pan1 = n - (windowStart1 + slotCount1);
  pan1 = clampPan(pan1, candles, z1);
  return { zoom: z1, pan: pan1 };
}

/** dx px → сдвиг pan в барах (дробный, для плавного скролла). */
export function panShiftFromDrag(dx, slotCount, plotW) {
  if (!plotW || slotCount <= 0) return 0;
  const slot = plotW / slotCount;
  return -dx / slot;
}
