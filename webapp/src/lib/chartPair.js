import { useMemo } from "react";
import { marketPairKey } from "../hooks/useMexcKlines";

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
