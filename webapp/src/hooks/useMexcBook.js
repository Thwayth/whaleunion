import { useCallback, useEffect, useMemo, useState } from "react";
import { depthMark } from "../lib/chartMath";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export function useMexcBook(pair, kind = "futures") {
  const [depth, setDepth] = useState(null);
  const [trades, setTrades] = useState([]);
  const [live, setLive] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);

  const load = useCallback(async () => {
    if (!pair?.base) return;
    const q = new URLSearchParams({
      kind,
      base: pair.base,
      contractBase: pair.contractBase || pair.base,
      limit: "15",
    });
    try {
      const [dRes, tRes] = await Promise.all([
        fetch(`${API_URL}/api/market/mexc/depth?${q}`),
        fetch(`${API_URL}/api/market/mexc/trades?${q}`),
      ]);
      if (dRes.ok) {
        const raw = await dRes.json();
        const strip = (rows) =>
          (rows || []).filter((l) => Number(l.price) > 0 && Number(l.size) > 0);
        setDepth({
          ...raw,
          asks: strip(raw.asks),
          bids: strip(raw.bids),
        });
        setLive(true);
      }
      if (tRes.ok) {
        const t = await tRes.json();
        setTrades(t.items || []);
      }
    } catch {
      setLive(false);
    }
  }, [pair?.base, pair?.contractBase, kind]);

  useEffect(() => {
    setLoadTimedOut(false);
    setDepth(null);
    setTrades([]);
    load();
    const id = setInterval(load, 1500);
    const to = setTimeout(() => setLoadTimedOut(true), 15_000);
    return () => {
      clearInterval(id);
      clearTimeout(to);
    };
  }, [load]);

  useEffect(() => {
    if (depth?.asks?.length || depth?.bids?.length) setLoadTimedOut(false);
  }, [depth]);

  const mark = useMemo(() => depthMark(depth), [depth]);

  return { depth, trades, live, mark, refresh: load, loadTimedOut };
}
