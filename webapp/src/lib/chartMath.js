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
  return { start, end, view: candles.slice(start, end) };
}
