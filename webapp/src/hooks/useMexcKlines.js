import { useCallback, useEffect, useRef, useState } from "react";
import { demoCandles } from "../data/markets";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const POLL_MS = 4000;
const STALE_MS = 12_000;

export function useMexcKlines(pair, tfId, kind = "futures") {
  const [candles, setCandles] = useState([]);
  const [status, setStatus] = useState("loading");
  const [lastAt, setLastAt] = useState(null);
  const genRef = useRef(0);
  const hasDataRef = useRef(false);

  const load = useCallback(async () => {
    if (!pair?.base) return;
    const gen = ++genRef.current;
    const q = new URLSearchParams({
      kind,
      base: pair.base,
      contractBase: pair.contractBase || pair.base,
      interval: tfId,
      limit: "120",
      mult: String(pair.mult || 1),
    });
    try {
      const res = await fetch(`${API_URL}/api/market/mexc/kline?${q}`);
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      if (gen !== genRef.current) return;
      const list = data.candles || [];
      if (list.length) {
        setCandles(list);
        hasDataRef.current = true;
        setLastAt(data.serverTime || Date.now());
        setStatus("connected");
      } else if (!hasDataRef.current) {
        setCandles(demoCandles(pair, tfId));
        setStatus("disconnected");
      }
    } catch {
      if (gen !== genRef.current) return;
      if (!hasDataRef.current && pair) {
        setCandles(demoCandles(pair, tfId));
      }
      setStatus(hasDataRef.current ? "stale" : "disconnected");
    }
  }, [pair, tfId, kind]);

  useEffect(() => {
    genRef.current += 1;
    hasDataRef.current = false;
    setCandles([]);
    setStatus("loading");
    load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => {
      if (!lastAt || status === "loading") return;
      if (Date.now() - lastAt > STALE_MS) setStatus((s) => (s === "connected" ? "stale" : s));
    }, 3000);
    return () => clearInterval(id);
  }, [lastAt, status]);

  const lastClose = candles.length ? candles[candles.length - 1].c : null;

  return { candles, status, lastAt, lastClose, refresh: load, pollMs: POLL_MS };
}

export const FEED_STATUS_LABEL = {
  loading: "Загрузка…",
  connected: "Live · MEXC",
  stale: "Данные устарели",
  disconnected: "Нет связи с MEXC",
};
