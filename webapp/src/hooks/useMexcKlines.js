import { useCallback, useEffect, useRef, useState } from "react";
import { demoCandles } from "../data/markets";
import { mergeCandleSeries } from "../lib/chartMath";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const POLL_MS = 4000;
const STALE_MS = 12_000;
const PAGE = 120;

/** Кэш серий между ре-маунтами и фоновыми обновлениями UI. */
const SERIES_CACHE = new Map();

function seriesId(pairKey, tfId, kind) {
  return `${kind}:${pairKey}:${tfId}`;
}

export function marketPairKey(pair, kind = "futures") {
  if (!pair?.base) return "";
  const base = pair.contractBase || pair.base;
  const mult = pair.mult || 1;
  const sym = pair.key || base;
  return `${kind}:${sym}:${base}:${mult}`;
}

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

function readCache(sid) {
  return SERIES_CACHE.get(sid) || null;
}

function writeCache(sid, candles, status, lastAt) {
  if (candles?.length) {
    SERIES_CACHE.set(sid, { candles, status: status || "connected", lastAt: lastAt || Date.now() });
  }
}

/**
 * Свечи MEXC. Сброс только при смене pairKey или tfId.
 * @param {string} pairKey — стабильный ключ (marketPairKey), не объект pair
 * @param {object} pairSnapshot — актуальные поля для API (base, contractBase, mult, fromMexc); обновляется через ref
 */
export function useMexcKlines(pairKey, tfId, kind, pairSnapshot) {
  const sid = pairKey ? seriesId(pairKey, tfId, kind) : "";
  const pairRef = useRef(pairSnapshot);
  pairRef.current = pairSnapshot;

  const cached = sid ? readCache(sid) : null;
  const [candles, setCandles] = useState(() => cached?.candles ?? []);
  const [status, setStatus] = useState(() => (cached?.candles?.length ? cached.status : "loading"));
  const [lastAt, setLastAt] = useState(() => cached?.lastAt ?? null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [hasMoreHistory, setHasMoreHistory] = useState(true);

  const hasDataRef = useRef(Boolean(cached?.candles?.length));
  const seriesEpochRef = useRef(0);
  const loadingOlderRef = useRef(false);
  const candlesRef = useRef(cached?.candles ?? []);

  useEffect(() => {
    candlesRef.current = candles;
    if (sid && candles.length) writeCache(sid, candles, status, lastAt);
  }, [candles, sid, status, lastAt]);

  const applyLive = useCallback(
    (list, serverTime, epoch) => {
      if (!list.length || epoch !== seriesEpochRef.current) return;
      const t = serverTime || Date.now();
      setCandles((prev) => {
        const merged = prev.length ? mergeCandleSeries(prev, list) : list;
        candlesRef.current = merged;
        hasDataRef.current = merged.length > 0;
        if (sid && merged.length) writeCache(sid, merged, "connected", t);
        return merged;
      });
      setLastAt(t);
      setStatus("connected");
    },
    [sid],
  );

  useEffect(() => {
    if (!pairKey || !sid) return;

    seriesEpochRef.current += 1;
    const epoch = seriesEpochRef.current;
    loadingOlderRef.current = false;

    const fromCache = readCache(sid);
    if (fromCache?.candles?.length) {
      setCandles(fromCache.candles);
      candlesRef.current = fromCache.candles;
      hasDataRef.current = true;
      setStatus(fromCache.status || "connected");
      setLastAt(fromCache.lastAt ?? null);
    } else {
      hasDataRef.current = false;
      setCandles([]);
      candlesRef.current = [];
      setStatus("loading");
    }
    setHasMoreHistory(Boolean(pairRef.current?.fromMexc));

    const poll = async () => {
      const p = pairRef.current;
      if (!p?.base || epoch !== seriesEpochRef.current) return;
      try {
        const data = await fetchKlines(p, tfId, kind);
        if (epoch !== seriesEpochRef.current) return;
        const list = data.candles || [];
        if (list.length) {
          applyLive(list, data.serverTime, epoch);
        } else if (!hasDataRef.current) {
          const demo = demoCandles(p, tfId);
          setCandles(demo);
          candlesRef.current = demo;
          hasDataRef.current = demo.length > 0;
          setHasMoreHistory(false);
          setStatus("disconnected");
          if (demo.length) writeCache(sid, demo, "disconnected", Date.now());
        }
      } catch {
        if (epoch !== seriesEpochRef.current) return;
        if (!hasDataRef.current && pairRef.current) {
          const demo = demoCandles(pairRef.current, tfId);
          setCandles(demo);
          candlesRef.current = demo;
          hasDataRef.current = demo.length > 0;
          setHasMoreHistory(false);
          if (demo.length) writeCache(sid, demo, "disconnected", Date.now());
        }
        setStatus(hasDataRef.current ? "stale" : "disconnected");
      }
    };

    poll();
    const id = setInterval(poll, POLL_MS);
    return () => clearInterval(id);
  }, [pairKey, tfId, kind, sid, applyLive]);

  const loadOlder = useCallback(async () => {
    const p = pairRef.current;
    if (!p?.base || !p.fromMexc || loadingOlderRef.current || !hasMoreHistory) return 0;
    const prev = candlesRef.current;
    if (!prev.length) return 0;
    loadingOlderRef.current = true;
    setHistoryLoading(true);
    try {
      const endTime = prev[0].t;
      const data = await fetchKlines(p, tfId, kind, { endTime });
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
      hasDataRef.current = true;
      if (sid) writeCache(sid, merged, status, lastAt);
      return added;
    } catch {
      return 0;
    } finally {
      loadingOlderRef.current = false;
      setHistoryLoading(false);
    }
  }, [pairKey, tfId, kind, hasMoreHistory, sid, status, lastAt]);

  useEffect(() => {
    const id = setInterval(() => {
      if (!lastAt || status === "loading") return;
      if (Date.now() - lastAt > STALE_MS) setStatus((s) => (s === "connected" ? "stale" : s));
    }, 3000);
    return () => clearInterval(id);
  }, [lastAt, status]);

  const lastClose = candles.length ? candles[candles.length - 1].c : null;
  const showEmpty = candles.length === 0 && status === "loading";

  return {
    candles,
    status,
    lastAt,
    lastClose,
    loadOlder,
    historyLoading,
    hasMoreHistory: hasMoreHistory && Boolean(pairRef.current?.fromMexc),
    pollMs: POLL_MS,
    showEmpty,
  };
}

export const FEED_STATUS_LABEL = {
  loading: "Загрузка…",
  connected: "Live · MEXC",
  stale: "Данные устарели",
  disconnected: "Нет связи с MEXC",
};
