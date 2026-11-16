/** Агрегация уровней стакана по шагу цены. */
export function bucketPrice(price, step, side) {
  const s = step > 0 ? step : 1;
  return side === "bid" ? Math.floor(price / s) * s : Math.ceil(price / s) * s;
}

export function aggregateSide(levels, step, side) {
  const map = new Map();
  for (const l of levels || []) {
    const p = Number(l.price);
    const sz = Number(l.size);
    if (!(p > 0) || !(sz > 0)) continue;
    const b = bucketPrice(p, step, side);
    map.set(b, (map.get(b) || 0) + sz);
  }
  const rows = [...map.entries()].map(([price, size]) => ({ price, size }));
  if (side === "bid") rows.sort((a, b) => b.price - a.price);
  else rows.sort((a, b) => a.price - b.price);
  return rows;
}

export function bookImbalance(bids, asks) {
  const b = (bids || []).reduce((s, l) => s + (l.size || 0), 0);
  const a = (asks || []).reduce((s, l) => s + (l.size || 0), 0);
  const t = b + a || 1;
  return { buyPct: (b / t) * 100, sellPct: (a / t) * 100 };
}
