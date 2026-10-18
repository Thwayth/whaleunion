/** Zoom/pan viewport math (no React, no markets). */

export function chartWindow(candles, zoom, pan) {
  const n = candles.length;
  const count = Math.max(20, Math.round(n / zoom));
  const end = Math.max(count, n - pan);
  const start = Math.max(0, end - count);
  return { start, end, count, view: candles.slice(start, end) };
}

export function maxPan(candles, zoom) {
  const n = candles?.length ?? 0;
  if (n === 0) return 0;
  const count = Math.max(20, Math.round(n / zoom));
  return Math.max(0, n - count);
}

export function clampPan(pan, candles, zoom) {
  return Math.max(0, Math.min(maxPan(candles, zoom), pan));
}

const ZOOM_MIN = 1;
const ZOOM_MAX = 4;

export function zoomAtBarIndex(candles, zoom, pan, anchorGlobalIndex, nextZoom) {
  const n = candles?.length ?? 0;
  if (n === 0) return { zoom: nextZoom, pan: 0 };
  const z0 = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));
  const z1 = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, nextZoom));
  const { start: s0, count: c0 } = chartWindow(candles, z0, pan);
  const anchor = Math.max(0, Math.min(n - 1, anchorGlobalIndex));
  const rel = c0 > 0 ? (anchor - s0) / c0 : 1;
  const c1 = Math.max(20, Math.round(n / z1));
  let start1 = Math.round(anchor - rel * c1);
  start1 = Math.max(0, Math.min(n - c1, start1));
  const end1 = start1 + c1;
  const pan1 = clampPan(n - end1, candles, z1);
  return { zoom: z1, pan: pan1 };
}
