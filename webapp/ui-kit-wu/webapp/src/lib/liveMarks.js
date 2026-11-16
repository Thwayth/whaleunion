/** Единый кэш live-цен (unit price × contract mult уже в price поля pair). */

const byBase = new Map();

function normBase(base) {
  const b = String(base || "").toUpperCase();
  if (b.startsWith("1000") && b.length > 4) return b.slice(4);
  return b;
}

/** Цена контракта в USDT за 1 unit (как в терминале / MEXC). */
export function setLiveMark(base, price) {
  const b = normBase(base);
  const p = Number(price);
  if (!b || !(p > 0)) return;
  byBase.set(b, p);
}

export function liveUnitPrice(base) {
  const p = byBase.get(normBase(base));
  return p > 0 ? p : null;
}

export function syncLiveMarksFromMexcPayload(data) {
  if (!data) return;
  const pools = [
    ...(data.futures?.major || []),
    ...(data.futures?.meme || []),
    ...(data.spot?.major || []),
    ...(data.spot?.meme || []),
  ];
  for (const row of pools) {
    const base = row.base || row.contractBase;
    const px = Number(row.markPrice ?? row.price);
    if (base && px > 0) setLiveMark(base, px);
  }
}
