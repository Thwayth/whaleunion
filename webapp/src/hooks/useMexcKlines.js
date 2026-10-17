import { useCallback, useEffect, useRef, useState } from "react";
import { demoCandles } from "../data/markets";
import { mergeCandleSeries } from "../lib/chartMath";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const POLL_MS = 4000;
const STALE_MS = 12_000;
const PAGE = 120;

function klineQuery(pair, tfId, kind, extra = {}) {
  const q = new URLSearchParams({
    kind,
    base: pair.base,
    contractBase: pair.contractBase || pair.base,
    interval: tfId,
    limit: String(PAGE),
    mult: String(pair.mult || 1),
  });
  for (const [k, v] of Object.entries(extra)) {
    if (v != null) q.set(k, String(v));
  }
  return q;
}

async function fetchKlines(pair, tfId, kind, extra) {
  const res = await fetch(`${API_URL}/api/market/mexc/kline?${klineQuery(pair, tfId, kind, extra)}`);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

export function useMexcKlines(pair, tfId, kind = "futures") {
  const [candles, setCandles] = useState([]);
  const [status, setStatus] = useState("loading");
  const [lastAt, setLastAt] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [hasMoreHistory, setHasMoreHistory] = useState(true);
  const genRef = useRef(0);
  const hasDataRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const candlesRef = useRef([]);

  useEffect(() => {
    candlesRef.current = candles;
  }, [candles]);

  const applyLive = useCallback((list, serverTime) => {
    if (!list.length) return;
    setCandles((prev) => {
      const merged = prev.length ? mergeCandleSeries(prev, list) : list;
      candlesRef.current = merged;
      return merged;
    });
    hasDataRef.current = true;
    setLastAt(serverTime || Date.now());
    setStatus("connected");
  }, []);

  const load = useCallback(async () => {
    if (!pair?.base) return;
    const gen = ++genRef.current;
    try {
      const data = await fetchKlines(pair, tfId, kind);
      if (gen !== genRef.current) return;
      const list = data.candles || [];
      if (list.length) {
        applyLive(list, data.serverTime);
      } else if (!hasDataRef.current) {
        setCandles(demoCandles(pair, tfId));
        setHasMoreHistory(false);
        setStatus("disconnected");
      }
    } catch {
      if (gen !== genRef.current) return;
      if (!hasDataRef.current && pair) {
        setCandles(demoCandles(pair, tfId));
        setHasMoreHistory(false);
      }
      setStatus(hasDataRef.current ? "stale" : "disconnected");
    }
  }, [pair, tfId, kind, applyLive]);

  const loadOlder = useCallback(async () => {
    if (!pair?.base || !pair.fromMexc || loadingOlderRef.current || !hasMoreHistory) return 0;
    const prev = candlesRef.current;
    if (!prev.length) return 0;
    loadingOlderRef.current = true;
    setHistoryLoading(true);
    try {
      const endTime = prev[0].t;
      const data = await fetchKlines(pair, tfId, kind, { endTime });
      const older = data.candles || [];
      if (!older.length) {
        setHasMoreHistory(false);
        return 0;
      }
      const merged = mergeCandleSeries(older, prev);
      const added = merged.length - prev.length;
      if (added <= 0) {
        setHasMoreHistory(false);
        return 0;
      }
      setCandles(merged);
      candlesRef.current = merged;
      return added;
    } catch {
      return 0;
    } finally {
      loadingOlderRef.current = false;
      setHistoryLoading(false);
    }
  }, [pair, tfId, kind, hasMoreHistory]);

  useEffect(() => {
    genRef.current += 1;
    hasDataRef.current = false;
    loadingOlderRef.current = false;
    setCandles([]);
    setHasMoreHistory(Boolean(pair?.fromMexc));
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

  return {
    candles,
    status,
    lastAt,
    lastClose,
    refresh: load,
    loadOlder,
    historyLoading,
    hasMoreHistory: hasMoreHistory && Boolean(pair?.fromMexc),
    pollMs: POLL_MS,
  };
}

export const FEED_STATUS_LABEL = {
  loading: "Загрузка…",
  connected: "Live · MEXC",
  stale: "Данные устарели",
  disconnected: "Нет связи с MEXC",
};
