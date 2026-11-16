import { useMemo } from "react";

/** Стабильный ключ серии свечей (не зависит от тика цены). */
export function marketPairKey(pair, kind = "futures") {
  if (!pair?.base) return "";
  const base = pair.contractBase || pair.base;
  const mult = pair.mult || 1;
  const sym = pair.key || base;
  return `${kind}:${sym}:${base}:${mult}`;
}

/** Поля пары, нужные только для kline API — не меняются при тике цены / funding. */
export function chartPairSnapshot(pair) {
  if (!pair) return null;
  return {
    key: pair.key,
    base: pair.base,
    contractBase: pair.contractBase || pair.base,
    mult: pair.mult || 1,
    fromMexc: pair.fromMexc,
  };
}

export function useChartPair(pair, kind = "futures") {
  const snapshot = useMemo(
    () => chartPairSnapshot(pair),
    [pair?.key, pair?.base, pair?.contractBase, pair?.mult, pair?.fromMexc],
  );
  const pairKey = useMemo(() => (snapshot ? marketPairKey(snapshot, kind) : ""), [snapshot, kind]);
  return { pairKey, snapshot };
}
