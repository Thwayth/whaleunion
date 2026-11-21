import { useEffect, useState } from "react";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const TTL_MS = 5 * 60_000;
const cache = new Map();

function load(row) {
  const key = `${row.kind || "futures"}:${row.base}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.promise;
  const q = new URLSearchParams({
    kind: row.kind || "futures",
    base: row.base,
    contractBase: row.contractBase || row.base,
    interval: "1h",
    limit: "24",
    mult: String(row.mult || 1),
  });
  const promise = fetch(`${API_URL}/api/market/mexc/kline?${q}`)
    .then((r) => (r.ok ? r.json() : { candles: [] }))
    .then((d) => (Array.isArray(d?.candles) ? d.candles.slice(-24).map((c) => Number(c.c)).filter((v) => v > 0) : []))
    .catch(() => []);
  cache.set(key, { at: Date.now(), promise });
  return promise;
}

/** Закрытия часовых свечей за сутки — для мини-графика в списке рынка. */
export function useSparkline(row) {
  const [points, setPoints] = useState([]);
  useEffect(() => {
    if (!row?.base) return undefined;
    let alive = true;
    load(row).then((p) => alive && setPoints(p));
    return () => {
      alive = false;
    };
  }, [row?.base, row?.kind]);
  return points;
}
