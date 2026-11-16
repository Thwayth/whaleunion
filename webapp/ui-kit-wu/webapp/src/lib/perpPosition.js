/** Открытая позиция по паре терминала (symbol / contractBase). */
export function findOpenPosition(positions, pair) {
  if (!pair || !positions?.length) return null;
  const sym = pair.symbol;
  const cb = pair.contractBase;
  return (
    positions.find(
      (p) =>
        p.symbol === sym ||
        p.contractBase === cb ||
        p.instrument === `${cb}-USDT-PERP`,
    ) ?? null
  );
}

export function positionQty(p) {
  if (!p) return 0;
  if (p.qty > 0) return p.qty;
  if (p.entry > 0 && p.margin > 0 && p.leverage > 0) return (p.margin * p.leverage) / p.entry;
  return 0;
}

/** Сторона ордера, уменьшающая позицию (reduce-only). */
export function closingSideForPosition(pos) {
  if (!pos) return null;
  return pos.side === "long" ? "short" : "long";
}
