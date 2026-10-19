import { TIMEFRAMES } from "../data/markets";
export {
  chartWindow,
  clampPan,
  maxPan,
  zoomAtBarIndex,
  panShiftFromDrag,
  barIndexAtPlotX,
  globalBarIndex,
  ZOOM_MIN,
  ZOOM_MAX,
} from "./chartViewport";
import { chartWindow, clampPan, maxPan } from "./chartViewport";

export function tfMs(tfId) {
  return TIMEFRAMES.find((t) => t.id === tfId)?.ms ?? 15 * 60 * 1000;
}

/** Mid из стакана MEXC — тот же mark для графика и compact book. */
export function depthMark(depth) {
  if (!depth) return null;
  const bids = depth.bids || [];
  const asks = depth.asks || [];
  const bid = bids.length ? Math.max(...bids.map((b) => Number(b.price))) : 0;
  const ask = asks.length ? Math.min(...asks.map((a) => Number(a.price))) : 0;
  if (bid > 0 && ask > 0) return (bid + ask) / 2;
  if (bid > 0) return bid;
  if (ask > 0) return ask;
  return null;
}

/** Обновить только последнюю свечу по live-цене (без перезагрузки истории). */
export function tickLastCandle(candles, price, tfId) {
  if (!candles?.length || !(price > 0)) return candles;
  const last = candles[candles.length - 1];
  const rel = Math.max(Math.abs(last.c) * 0.00006, 1e-8);
  if (Math.abs(price - last.c) < rel && price <= last.h + rel && price >= last.l - rel) return candles;
  const h = Math.max(last.h, price);
  const l = Math.min(last.l, price);
  if (h === last.h && l === last.l && last.c === price) return candles;
  const next = candles.slice(0, -1);
  next.push({ ...last, h, l, c: price });
  return next;
}

/**
 * Подклеить хвост kline-poll: новые бары + обновление последней.
 * Возвращает prev, если ничего не изменилось (меньше ре-рендеров).
 */
export function mergeKlinePoll(prev, incoming) {
  if (!incoming?.length) return prev;
  if (!prev?.length) return incoming;
  const merged = mergeCandleSeries(prev, incoming);
  if (merged.length === prev.length) {
    const a = merged[merged.length - 1];
    const b = prev[prev.length - 1];
    if (a.t === b.t && a.o === b.o && a.h === b.h && a.l === b.l && a.c === b.c && a.v === b.v) return prev;
    return [...prev.slice(0, -1), a];
  }
  if (merged.length > prev.length) {
    const tail = merged.slice(prev.length - 1);
    return [...prev.slice(0, -1), ...tail];
  }
  return merged;
}

/** SMA по полной серии закрытий; null пока недостаточно истории. */
export function sma(values, period) {
  const out = [];
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(null);
      continue;
    }
    let s = 0;
    for (let j = i - period + 1; j <= i; j++) s += values[j];
    out.push(s / period);
  }
  return out;
}

/** Объединить серии по времени `t`; при совпадении берём более свежий объект из incoming. */
export function mergeCandleSeries(existing, incoming) {
  const map = new Map();
  for (const c of existing || []) map.set(c.t, c);
  for (const c of incoming || []) map.set(c.t, c);
  return [...map.values()].sort((a, b) => a.t - b.t);
}

/** Пользователь дотянул pan до левого края загруженной истории. */
export function atChartLeftEdge(candles, zoom, pan, slack = 1) {
  const n = candles?.length || 0;
  if (n < 2) return false;
  const w = chartWindow(candles, zoom, pan);
  if (w.start !== 0) return false;
  const panMax = maxPan(candles, zoom);
  return pan >= panMax - slack;
}

/** Осталось мало баров слева от окна — пора подгружать историю (как barsBefore в lightweight-charts). */
export function nearHistoryLeft(candles, zoom, pan, threshold = 100) {
  const n = candles?.length || 0;
  if (n < 2) return false;
  const w = chartWindow(candles, zoom, pan);
  return w.start < threshold;
}
