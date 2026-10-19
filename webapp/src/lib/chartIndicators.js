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

/** Parabolic SAR (упрощённый классический алгоритм). */
export function parabolicSar(highs, lows, step = 0.02, maxStep = 0.2) {
  const n = highs.length;
  const out = new Array(n).fill(null);
  if (n < 2) return out;

  let bull = lows[1] + lows[0] > highs[1] + highs[0] ? false : true;
  let af = step;
  let ep = bull ? highs[0] : lows[0];
  let sar = bull ? lows[0] : highs[0];

  out[0] = sar;
  for (let i = 1; i < n; i++) {
    sar = sar + af * (ep - sar);
    if (bull) {
      if (lows[i] < sar) {
        bull = false;
        sar = ep;
        ep = lows[i];
        af = step;
      } else {
        if (highs[i] > ep) {
          ep = highs[i];
          af = Math.min(maxStep, af + step);
        }
        if (i >= 2) sar = Math.min(sar, lows[i - 1], lows[i - 2] ?? lows[i - 1]);
      }
    } else {
      if (highs[i] > sar) {
        bull = true;
        sar = ep;
        ep = highs[i];
        af = step;
      } else {
        if (lows[i] < ep) {
          ep = lows[i];
          af = Math.min(maxStep, af + step);
        }
        if (i >= 2) sar = Math.max(sar, highs[i - 1], highs[i - 2] ?? highs[i - 1]);
      }
    }
    out[i] = sar;
  }
  return out;
}

/** RSI (Wilder). */
export function rsi(values, period = 14) {
  const out = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let avgG = gain / period;
  let avgL = loss / period;
  out[period] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    avgG = (avgG * (period - 1) + g) / period;
    avgL = (avgL * (period - 1) + l) / period;
    out[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  }
  return out;
}

/** VWAP по свечам (typical price × volume). */
export function vwap(candles) {
  let cumVol = 0;
  let cumPv = 0;
  return candles.map((c) => {
    const tp = (c.h + c.l + c.c) / 3;
    const v = c.v || 0;
    cumVol += v;
    cumPv += tp * v;
    return cumVol > 0 ? cumPv / cumVol : null;
  });
}
