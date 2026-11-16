/** Ступени риска (клиент; сервер должен проверять то же). Notional USDT → max lev + MMR. */

export const LEVERAGE_BRACKETS = [
  { maxNotional: 50_000, maxLev: 125, mmr: 0.004 },
  { maxNotional: 600_000, maxLev: 100, mmr: 0.005 },
  { maxNotional: 3_000_000, maxLev: 50, mmr: 0.01 },
  { maxNotional: 12_000_000, maxLev: 20, mmr: 0.025 },
  { maxNotional: Infinity, maxLev: 10, mmr: 0.05 },
];

export function bracketForNotional(notionalUsdt) {
  const n = Number(notionalUsdt) || 0;
  for (const b of LEVERAGE_BRACKETS) {
    if (n <= b.maxNotional) return b;
  }
  return LEVERAGE_BRACKETS[LEVERAGE_BRACKETS.length - 1];
}

export function maxLeverageForNotional(notionalUsdt) {
  return bracketForNotional(notionalUsdt).maxLev;
}

export function mmrForNotional(notionalUsdt) {
  return bracketForNotional(notionalUsdt).mmr;
}

/** Изолированная ликвидация (упрощённо): учёт MMR и комиссии закрытия. */
export function estimateLiquidation({ side, entry, leverage, notional, closeFeeRate = 0.0004 }) {
  if (!(entry > 0) || !(leverage > 0) || !(notional > 0)) return NaN;
  const mmr = mmrForNotional(notional);
  const im = 1 / leverage;
  const feePad = (closeFeeRate * notional) / (notional / entry);
  const feeFrac = feePad / entry;
  if (side === "long") {
    return entry * (1 - im + mmr + feeFrac);
  }
  return entry * (1 + im - mmr - feeFrac);
}

export const LEV_SNAP = [1, 5, 10, 25, 50, 75, 100, 125];

export function snapLeverage(v, cap) {
  const n = Math.round(Number(v) || 1);
  const c = Math.max(1, Math.min(cap, n));
  let best = 1;
  let bestD = Infinity;
  for (const s of LEV_SNAP) {
    if (s > cap) continue;
    const d = Math.abs(s - c);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return Math.abs(c - best) <= 2 ? best : c;
}
