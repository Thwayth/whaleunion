/** Шкала времени: barSpacing ↔ zoom. */

import { ZOOM_MAX, ZOOM_MIN, visibleBarCount } from "./chartViewport.js";

export const DEFAULT_TIME_ZOOM = 1;
export const TIME_DRAG_K = 0.004;

export function barSpacing(plotW, barCount) {
  if (barCount <= 0) return plotW;
  return plotW / barCount;
}

export function scrollOffsetFromPan(pan) {
  return pan;
}

export function zoomFromTimeDrag(zoom, deltaX) {
  const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom * Math.exp(-deltaX * TIME_DRAG_K)));
  return z;
}

export function clampZoom(z) {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
}

export function barCountForZoom(n, zoom) {
  return visibleBarCount(n, zoom);
}
