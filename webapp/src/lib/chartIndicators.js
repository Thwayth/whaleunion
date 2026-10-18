function sma(values, period) {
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

/** EMA по closes; null пока мало данных. */
export function ema(values, period) {
  const out = new Array(values.length).fill(null);
  if (period < 1 || !values.length) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!(v > 0 || v < 0)) continue;
    if (i < period - 1) {
      sum += v;
      continue;
    }
    if (i === period - 1) {
      sum += v;
      out[i] = sum / period;
      continue;
    }
    const prev = out[i - 1];
    out[i] = v * k + prev * (1 - k);
  }
  return out;
}

/** Bollinger Bands (20, 2). */
export function bollinger(values, period = 20, mult = 2) {
  const mid = sma(values, period);
  const upper = [];
  const lower = [];
  for (let i = 0; i < values.length; i++) {
    if (mid[i] == null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    let v = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = values[j] - mid[i];
      v += d * d;
    }
    const sd = Math.sqrt(v / period);
    upper.push(mid[i] + mult * sd);
    lower.push(mid[i] - mult * sd);
  }
  return { mid, upper, lower };
}

/** MACD (12, 26, 9) + histogram. */
export function macd(values, fast = 12, slow = 26, signalPeriod = 9) {
  const emaFast = ema(values, fast);
  const emaSlow = ema(values, slow);
  const line = values.map((_, i) =>
    emaFast[i] != null && emaSlow[i] != null ? emaFast[i] - emaSlow[i] : null,
  );
  const signal = ema(
    line.map((v) => (v == null ? 0 : v)),
    signalPeriod,
  );
  const hist = line.map((v, i) => (v != null && signal[i] != null ? v - signal[i] : null));
  // mask signal/hist where line was null
  for (let i = 0; i < line.length; i++) {
    if (line[i] == null) {
      signal[i] = null;
      hist[i] = null;
    }
  }
  return { line, signal, hist };
}

export function sliceSeries(arr, start, len) {
  return arr.slice(start, start + len);
}
