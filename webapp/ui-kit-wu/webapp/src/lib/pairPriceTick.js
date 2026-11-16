import { priceTick as heuristicPriceTick } from "../data/markets.js";

/** Единый шаг цены (USDT) для форматирования и графика — не путать с pair.step (qty). */
export function pairPriceTick(pair) {
  const t = Number(pair?.priceTick);
  if (t > 0) return t;
  const px = Number(pair?.price);
  if (px > 0) return heuristicPriceTick(px);
  return 0.01;
}

let _lastLoggedKey = "";
/** Диагностика tickSize на устройстве (Safari → Web Inspector). */
export function logPairPriceTick(pair) {
  if (!pair?.base) return;
  const key = `${pair.kind}:${pair.symbol || pair.base}`;
  if (key === _lastLoggedKey) return;
  _lastLoggedKey = key;
  const resolved = pairPriceTick(pair);
  console.info("[WhaleUnion] tickSize", {
    symbol: pair.symbol,
    contract: `${pair.contractBase}_USDT`,
    priceTick: pair.priceTick,
    stepQty: pair.step,
    resolved,
    fromMexc: pair.fromMexc,
  });
}
