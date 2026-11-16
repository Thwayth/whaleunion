import { useCallback, useEffect, useState } from "react";
import { FUTURES_PAIRS, SPOT_PAIRS } from "../data/markets";
import { syncLiveMarksFromMexcPayload } from "../lib/liveMarks";
import { normalizeMarketPool } from "../lib/marketPool.js";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export function useMexcMarkets() {
  const [futures, setFutures] = useState(FUTURES_PAIRS);
  const [spot, setSpot] = useState(SPOT_PAIRS);
  const [source, setSource] = useState("local");
  const [updatedAt, setUpdatedAt] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/market/mexc`);
      if (!res.ok) return;
      const data = await res.json();
      syncLiveMarksFromMexcPayload(data);
      const fut = normalizeMarketPool(data.futures);
      const sp = normalizeMarketPool(data.spot);
      if (fut.major.length || fut.meme.length) setFutures(fut);
      if (sp.major.length || sp.meme.length) setSpot(sp);
      setSource(data.source || "MEXC");
      setUpdatedAt(data.serverTime || Date.now());
    } catch {
      /* остаёмся на локальном пуле */
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  return { futures, spot, source, updatedAt, refresh: load };
}
