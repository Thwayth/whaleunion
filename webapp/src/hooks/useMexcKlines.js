import { useCallback, useEffect, useRef, useState } from "react";
import { demoCandles } from "../data/markets";
import { mergeCandleSeries, mergeKlinePoll, tickLastCandle } from "../lib/chartMath";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const POLL_MS = 8000;
const TAIL_LIMIT = 5;
const PAGE = 120;
const STALE_MS = 20_000;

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
    limit: String(extra.limit ?? PAGE),
    mult: String(pair.mult || 1),
  });
  for (const [k, v] of Object.entries(extra)) {
    if (v != null && k !== "limit") q.set(k, String(v));
  }
  return q;
}

async function fetchKlines(pair, tfId, kind, extra = {}) {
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

function commitCandles(setCandles, sid, next, status, lastAt, refs) {
  setCandles((prev) => {
    if (next === prev) return prev;
    refs.candlesRef.current = next;
    refs.hasDataRef.current = next.length > 0;
    if (sid && next.length) writeCache(sid, next, status, lastAt);
    return next;
  });
}

/**
 * @param {string} pairKey
 * @param {number|null} liveMark — mid стакана, тик последней свечи 1–2 с
 */
function readMark(liveMark) {
  if (liveMark != null && typeof liveMark === "object" && "current" in liveMark) return liveMark.current;
  return liveMark;
}

export function useMexcKlines(pairKey, tfId, kind, pairSnapshot, liveMark = null) {
  const sid = pairKey ? seriesId(pairKey, tfId, kind) : "";
  const pairRef = useRef(pairSnapshot);
  pairRef.current = pairSnapshot;

  const cached = sid ? readCache(sid) : null;
  const [candles, setCandles] = useState(() => cached?.candles ?? []);
  const [status, setStatus] = useState(() => (cached?.candles?.length ? cached.status : "loading"));
  const [lastAt, setLastAt] = useState(() => cached?.lastAt ?? null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [hasMoreHistory, setHasMoreHistory] = useState(true);

  const refs = useRef({
    hasDataRef: Boolean(cached?.candles?.length),
    seriesEpochRef: 0,
    loadingOlderRef: false,
    candlesRef: cached?.candles ?? [],
    historyLoadedRef: Boolean(cached?.candles?.length),
  }).current;

  useEffect(() => {
    refs.candlesRef = candles;
  }, [candles, refs]);

  useEffect(() => {
    if (!sid) return;
    const tick = () => {
      const m = readMark(liveMark);
      if (!(m > 0) || !refs.hasDataRef.current) return;
      const next = tickLastCandle(refs.candlesRef, m, tfId);
      if (next === refs.candlesRef) return;
      const t = Date.now();
      commitCandles(setCandles, sid, next, "connected", t, refs);
      setLastAt(t);
      setStatus("connected");
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => clearInterval(id);
  }, [pairKey, tfId, sid, liveMark, refs]);

  useEffect(() => {
    if (!pairKey || !sid) return;

    refs.seriesEpochRef += 1;
    const epoch = refs.seriesEpochRef;
    refs.loadingOlderRef = false;

    const fromCache = readCache(sid);
    if (fromCache?.candles?.length) {
      setCandles(fromCache.candles);
      refs.candlesRef = fromCache.candles;
      refs.hasDataRef.current = true;
      refs.historyLoadedRef = true;
      setStatus(fromCache.status || "connected");
      setLastAt(fromCache.lastAt ?? null);
    } else {
      refs.hasDataRef.current = false;
      refs.historyLoadedRef = false;
      setCandles([]);
      refs.candlesRef = [];
      setStatus("loading");
    }
    setHasMoreHistory(Boolean(pairRef.current?.fromMexc));

    const pull = async (fullHistory) => {
      const p = pairRef.current;
      if (!p?.base || epoch !== refs.seriesEpochRef) return;
      const limit = fullHistory || !refs.historyLoadedRef ? PAGE : TAIL_LIMIT;
      try {
        const data = await fetchKlines(p, tfId, kind, { limit });
        if (epoch !== refs.seriesEpochRef) return;
        const list = data.candles || [];
        const t = data.serverTime || Date.now();
        if (list.length) {
          setCandles((prev) => {
            let next;
            if (!prev.length || fullHistory || !refs.historyLoadedRef) {
              next = list;
              refs.historyLoadedRef = true;
            } else {
              next = mergeKlinePoll(prev, list);
            }
            if (next === prev) return prev;
            refs.candlesRef = next;
            refs.hasDataRef.current = true;
            if (sid) writeCache(sid, next, "connected", t);
            return next;
          });
          setLastAt(t);
          setStatus("connected");
        } else if (!refs.hasDataRef.current) {
          const demo = demoCandles(p, tfId);
          commitCandles(setCandles, sid, demo, "disconnected", Date.now(), refs);
          setHasMoreHistory(false);
        }
      } catch {
        if (epoch !== refs.seriesEpochRef) return;
        if (!refs.hasDataRef.current && pairRef.current) {
          const demo = demoCandles(pairRef.current, tfId);
          commitCandles(setCandles, sid, demo, "disconnected", Date.now(), refs);
          setHasMoreHistory(false);
        } else {
          setStatus((s) => (s === "connected" ? "stale" : s));
        }
      }
    };

    pull(true);
    const id = setInterval(() => pull(false), POLL_MS);
    return () => clearInterval(id);
  }, [pairKey, tfId, kind, sid, refs]);

  const loadOlder = useCallback(async () => {
    const p = pairRef.current;
    if (!p?.base || !p.fromMexc || refs.loadingOlderRef || !hasMoreHistory) return 0;
    const prev = refs.candlesRef;
    if (!prev.length) return 0;
    refs.loadingOlderRef = true;
    setHistoryLoading(true);
    try {
      const endTime = prev[0].t;
      const data = await fetchKlines(p, tfId, kind, { endTime, limit: PAGE });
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
      commitCandles(setCandles, sid, merged, status, lastAt, refs);
      return added;
    } catch {
      return 0;
    } finally {
      refs.loadingOlderRef = false;
      setHistoryLoading(false);
    }
  }, [pairKey, tfId, kind, hasMoreHistory, sid, status, lastAt, refs]);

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
