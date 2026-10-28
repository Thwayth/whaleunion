export { tfMs } from "./tfMs.js";
import { tfMs } from "./tfMs.js";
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
} from "./chartViewport.js";
import { chartWindow, clampPan, maxPan } from "./chartViewport.js";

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
  if (last.spikeLock != null && last.spikeSettled === false) return candles;
  const rel = Math.max(Math.abs(last.c) * 0.00006, 1e-8);
  if (Math.abs(price - last.c) < rel && price <= last.h + rel && price >= last.l - rel) return candles;
  let h = Math.max(last.h, price);
  let l = Math.min(last.l, price);
  let bar = { ...last, h, l, c: price };
  if (last.spikeLock != null || last.spikeWickHigh != null || last.spikeWickLow != null) {
    bar = mergeLastWithSpikePreserve(last, bar);
  }
  if (bar.h === last.h && bar.l === last.l && bar.c === last.c) return candles;
  const next = candles.slice(0, -1);
  next.push(bar);
  return next;
}

/**
 * Подклеить хвост kline-poll: новые бары + обновление последней.
 * Возвращает prev, если ничего не изменилось (меньше ре-рендеров).
 */
export function mergeLastWithSpikePreserve(prevLast, incomingLast) {
  if (!incomingLast) return incomingLast;
  const hasWick =
    prevLast?.spikeLock != null ||
    prevLast?.spikeWickHigh != null ||
    prevLast?.spikeWickLow != null;
  if (!hasWick) return incomingLast;
  const peak = Number(prevLast.spikePeakPrice);
  const ref = Number(incomingLast.c) > 0 ? Number(incomingLast.c) : Number(incomingLast.o);
  if (ref > 0 && peak > 0) {
    const pr = peak / ref;
    if (pr > 80 || pr < 0.0125) return incomingLast;
  }
  if (ref > 0 && prevLast.spikeWickHigh > 0) {
    const wr = prevLast.spikeWickHigh / ref;
    if (wr > 80 || wr < 0.0125) return incomingLast;
  }
  const h = Math.max(
    incomingLast.h,
    prevLast.spikeWickHigh ?? prevLast.h,
    Number.isFinite(peak) && peak > 0 ? peak : 0,
  );
  const trough = Number(prevLast.spikeTroughPrice);
  const l = Math.min(
    incomingLast.l,
    prevLast.spikeWickLow ?? prevLast.l,
    Number.isFinite(trough) && trough > 0 ? trough : Infinity,
  );
  if (
    h === incomingLast.h &&
    l === incomingLast.l &&
    prevLast.spikeLock === incomingLast.spikeLock &&
    prevLast.spikeWickHigh === incomingLast.spikeWickHigh
  ) {
    return incomingLast;
  }
  return {
    ...incomingLast,
    h,
    l,
    spikeLock: prevLast.spikeLock,
    spikeWickHigh: h,
    spikeWickLow: l,
    spikePeakPrice: prevLast.spikePeakPrice,
    spikeTroughPrice: prevLast.spikeTroughPrice,
    spikeSettled: prevLast.spikeSettled,
  };
}

/** Пролив админа: во время — close на тейк; после — close рынок, фитиль к тейку сохраняется. */
function spikeUntil(spike) {
  let u = Number(spike?.until);
  if (!Number.isFinite(u) || u <= 0) return 0;
  if (u < 1e11) u *= 1000;
  return u;
}

export function applySpikeToCandles(candles, spike, marketPrice) {
  if (!candles?.length || !spike) return candles;
  const to = Number(spike.to);
  if (!(to > 0)) return candles;
  const last = candles[candles.length - 1];
  const ref = Number(last.c) > 0 ? Number(last.c) : Number(last.o);
  if (ref > 0) {
    const ratio = to / ref;
    if (ratio > 80 || ratio < 0.0125) return candles;
  }
  const now = Date.now();
  const until = spikeUntil(spike);
  const active = until > 0 && now <= until;
  const from = Number(spike.fromPrice) > 0 ? Number(spike.fromPrice) : last.c;
  if (ref > 0 && from > 0) {
    const fr = from / ref;
    if (fr > 80 || fr < 0.0125) return candles;
  }
  const close = active ? to : marketPrice > 0 ? marketPrice : last.c;
  const wickHigh = Math.max(last.h, to, from, close, last.spikeWickHigh ?? 0);
  const wickLow = Math.min(last.l, to, from, close, last.spikeWickLow ?? Infinity);
  const lock = spike.startedAt ?? spike.until;
  if (last.c === close && last.h === wickHigh && last.l === wickLow && last.spikeLock === lock && Boolean(last.spikeSettled) === !active) {
    return candles;
  }
  const next = candles.slice(0, -1);
  next.push({
    ...last,
    c: close,
    h: wickHigh,
    l: wickLow,
    spikeLock: lock,
    spikeWickHigh: wickHigh,
    spikeWickLow: wickLow,
    spikePeakPrice: to > (last.spikePeakPrice ?? 0) ? to : last.spikePeakPrice ?? to,
    spikeTroughPrice: to < (last.spikeTroughPrice ?? Infinity) ? to : last.spikeTroughPrice ?? to,
    spikeSettled: !active,
  });
  return next;
}

/** Фитили из Postgres (GET /api/market/spikes → wicks) после reload / poll MEXC. */
export function applyPersistedWicksToCandles(candles, wicks, tfId) {
  if (!candles?.length || !wicks?.length) return candles;
  const tf = tfMs(tfId);
  let next = candles;
  const sorted = [...wicks].sort((a, b) => (a.startedAt || 0) - (b.startedAt || 0));
  for (const w of sorted) {
    const peak = Number(w.peak ?? w.to);
    if (!(peak > 0)) continue;
    const at = Number(w.startedAt);
    if (!Number.isFinite(at)) continue;
    let idx = next.findIndex((c) => c.t <= at && at < c.t + tf);
    if (idx < 0 && next.length) {
      const last = next[next.length - 1];
      if (last.t <= at) idx = next.length - 1;
    }
    if (idx < 0) continue;
    const bar = next[idx];
    const fromPx = Number(w.fromPrice);
    if (fromPx > 0 && bar.c > 0) {
      const fr = fromPx / bar.c;
      if (fr > 80 || fr < 0.0125) continue;
    }
    const pr = peak / (bar.c || bar.o || 1);
    if (pr > 80 || pr < 0.0125) continue;
    const spike = { to: peak, fromPrice: w.fromPrice, startedAt: at, until: at - 1 };
    const patched = applySpikeToCandles([bar], spike, bar.c)[0];
    next = [...next.slice(0, idx), patched, ...next.slice(idx + 1)];
  }
  return next;
}

export function mergeKlinePoll(prev, incoming) {
  if (!incoming?.length) return prev;
  if (!prev?.length) return incoming;
  const merged = mergeCandleSeries(prev, incoming);
  if (merged.length === prev.length) {
    let a = merged[merged.length - 1];
    const b = prev[prev.length - 1];
    if (a.t === b.t) a = mergeLastWithSpikePreserve(b, a);
    if (a.t === b.t && a.o === b.o && a.h === b.h && a.l === b.l && a.c === b.c && a.v === b.v && a.spikeLock === b.spikeLock)
      return prev;
    return [...prev.slice(0, -1), a];
  }
  if (merged.length > prev.length) {
    return merged;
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

/** Объединить серии по времени `t`; фитиль пролива на баре не затирается poll'ом MEXC. */
export function mergeCandleSeries(existing, incoming) {
  const map = new Map();
  for (const c of existing || []) map.set(c.t, c);
  for (const c of incoming || []) {
    const prev = map.get(c.t);
    map.set(c.t, prev ? mergeLastWithSpikePreserve(prev, c) : c);
  }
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
