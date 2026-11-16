import { formatPrice } from "./numberFormat.js";

/** ±10% от mark (price band для лимитных ордеров). */
export function priceBand(mark, pct = 0.1) {
  const m = Number(mark);
  if (!(m > 0)) return { min: 0, max: Infinity };
  return { min: m * (1 - pct), max: m * (1 + pct) };
}

export function snapToStep(price, step) {
  const p = Number(price);
  const s = Number(step);
  if (!(p > 0) || !(s > 0)) return p;
  return Math.round(p / s) * s;
}

export function formatLimitPriceInput(price, tick) {
  const snapped = snapToStep(price, tick);
  return formatPrice(snapped, tick);
}

export function limitPriceBandError(limit, mark, step) {
  const lp = Number(limit);
  const { min, max } = priceBand(mark);
  if (!(lp > 0)) return "Укажите цену";
  if (lp < min || lp > max) {
    return `Цена должна быть в пределах ${formatPrice(snapToStep(min, step), step)} – ${formatPrice(snapToStep(max, step), step)}`;
  }
  return null;
}

export function limitWouldTakeLiquidity(side, limitPrice, mark) {
  const lp = Number(limitPrice);
  const m = Number(mark);
  if (!(lp > 0) || !(m > 0)) return false;
  if (side === "long") return lp >= m;
  return lp <= m;
}
