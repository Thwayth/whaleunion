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

/** Индексы видимого окна [start, end) для zoom/pan. */
export function chartWindow(candles, zoom, pan) {
  const n = candles.length;
  const count = Math.max(20, Math.round(n / zoom));
  const end = Math.max(count, n - pan);
  const start = Math.max(0, end - count);
  return { start, end, count, view: candles.slice(start, end) };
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
  const { start, count } = chartWindow(candles, zoom, pan);
  if (start !== 0) return false;
  const maxPan = Math.max(0, n - count);
  return pan >= maxPan - slack;
}
