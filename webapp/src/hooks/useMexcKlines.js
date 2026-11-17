import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { demoCandles } from "../data/markets";
import {
  applyPersistedWicksToCandles,
  applySpikeToCandles,
  mergeKlinePoll,
  tickLastCandle,
  tfMs,
} from "../lib/chartMath";
import {
  getSpikeForBase,
  getSpikeForCandles,
  getPersistedWicksForBase,
  isSpikeActive,
  subscribeMarketSpikes,
  anySpikeActive,
  anyWickSpikePending,
} from "../lib/marketSpikes.js";
import { mergeDedupeCandles, findCandleGaps } from "../lib/candleSeriesPrep.js";
import { candlesPlausibleForPair, clampCandlesToPair, sanitizeCandles } from "../lib/chartCandleSanitize";
import { marketPairKey } from "../lib/chartPair";

export { marketPairKey };

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const POLL_MS = 3000;
const TICK_MS = 2500;
const TAIL_LIMIT = 5;
const PAGE = 500;
const HISTORY_PAGE = 500;
const STALE_MS = 20_000;

const SERIES_CACHE = new Map();

function seriesId(pairKey, tfId, kind) {
  return `${kind}:${pairKey}:${tfId}`;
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

function readCache(sid, pairSnapshot) {
  const row = SERIES_CACHE.get(sid);
  if (!row?.candles?.length) return row;
  const candles = clampCandlesToPair(row.candles, pairSnapshot);
  if (!candlesPlausibleForPair(candles, pairSnapshot)) {
    SERIES_CACHE.delete(sid);
    return null;
  }
  return candles === row.candles ? row : { ...row, candles };
}

function writeCache(sid, candles, status, lastAt) {
  if (candles?.length) {
    SERIES_CACHE.set(sid, { candles, status: status || "connected", lastAt: lastAt || Date.now() });
  }
}

function readMark(liveMark) {
  if (liveMark != null && typeof liveMark === "object" && "current" in liveMark) return liveMark.current;
  return liveMark;
}

function applyAllSpikeEffects(candles, pairSnapshot, tfId) {
  if (!candles?.length) return candles;
  const b = pairSnapshot?.base || pairSnapshot?.contractBase;
  let next = candles;
  const wSpike = getSpikeForCandles(b);
  if (wSpike) {
    const m = next[next.length - 1].c;
    next = applySpikeToCandles(next, wSpike, m);
  }
  next = applyPersistedWicksToCandles(next, getPersistedWicksForBase(b), tfId);
  next = clampCandlesToPair(next, pairSnapshot);
  return next;
}

function commitCandles(setCandles, sid, next, status, lastAt, bag) {
  setCandles((prev) => {
    if (next === prev) return prev;
    bag.candles = next;
    bag.hasData = next.length > 0;
    if (sid && next.length) writeCache(sid, next, status, lastAt);
    return next;
  });
}

/**
 * @param {string} pairKey
 * @param {object|null} liveMark — mid стакана или ref на него
 */
export function useMexcKlines(pairKey, tfId, kind, pairSnapshot, liveMark = null) {
  const sid = pairKey ? seriesId(pairKey, tfId, kind) : "";
  const pairRef = useRef(pairSnapshot);
  pairRef.current = pairSnapshot;

  const cached = sid ? readCache(sid, pairSnapshot) : null;
  const [boundSid, setBoundSid] = useState(sid);
  const [candles, setCandles] = useState(() => cached?.candles ?? []);
  const [status, setStatus] = useState(() => (cached?.candles?.length ? cached.status : "loading"));
  const [lastAt, setLastAt] = useState(() => cached?.lastAt ?? null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [hasMoreHistory, setHasMoreHistory] = useState(true);
  const [spikeTick, setSpikeTick] = useState(0);

  const bagRef = useRef({
    hasData: Boolean(cached?.candles?.length),
    seriesEpoch: 0,
    loadingOlder: false,
    candles: cached?.candles ?? [],
    historyLoaded: Boolean(cached?.candles?.length),
    lastPairKey: pairKey,
    boundSid: sid,
  });

  /** До paint: не отдаём свечи от прошлой пары (иначе Y-axis остаётся под BTC ~80k). */
  useLayoutEffect(() => {
    if (!pairKey || !sid) {
      bagRef.current.boundSid = "";
      setCandles([]);
      setStatus("loading");
      return;
    }
    if (bagRef.current.boundSid === sid) return;

    const bag = bagRef.current;
    bag.boundSid = sid;
    bag.lastPairKey = pairKey;
    bag.loadingOlder = false;

    const snap = pairRef.current;
    const fromCache = readCache(sid, snap);
    setBoundSid(sid);
    if (fromCache?.candles?.length) {
      bag.candles = fromCache.candles;
      bag.hasData = true;
      bag.historyLoaded = true;
      setCandles(fromCache.candles);
      setStatus(fromCache.status || "connected");
      setLastAt(fromCache.lastAt ?? null);
    } else {
      bag.candles = [];
      bag.hasData = false;
      bag.historyLoaded = false;
      setCandles([]);
      setStatus("loading");
      setLastAt(null);
    }
    setHasMoreHistory(Boolean(snap?.fromMexc));
  }, [sid, pairKey]);

  useEffect(() => {
    bagRef.current.candles = candles;
  }, [candles]);

  useEffect(() => {
    if (!sid) return;
    const base = () => pairRef.current?.base || pairRef.current?.contractBase;
    const tick = () => {
      try {
        const m = readMark(liveMark);
        const bag = bagRef.current;
        if (bag.boundSid !== sid || bag.lastPairKey !== pairKey) return;
        if (!bag.hasData || !bag.candles?.length) return;
        const b = base();
        const spike = getSpikeForCandles(b);
        const active = isSpikeActive(b);
        let mark = m;
        if (active && spike) mark = Number(spike.to);
        if (!(mark > 0) && !spike) return;
        let next = bag.candles;
        if (mark > 0 && !active) next = tickLastCandle(bag.candles, mark, tfId);
        next = applyAllSpikeEffects(next, pairRef.current, tfId);
        if (next === bag.candles) return;
        const t = Date.now();
        commitCandles(setCandles, sid, next, "connected", t, bag);
        setLastAt(t);
        setStatus("connected");
      } catch (e) {
        console.warn("[useMexcKlines] tick", e);
      }
    };
    tick();
    const unsub = subscribeMarketSpikes(() => {
      setSpikeTick((n) => n + 1);
      tick();
    });
    const intervalMs = anySpikeActive() || anyWickSpikePending() ? 50 : TICK_MS;
    const id = setInterval(tick, intervalMs);
    return () => {
      unsub();
      clearInterval(id);
    };
  }, [pairKey, tfId, sid, liveMark, spikeTick]);

  useEffect(() => {
    if (!pairKey || !sid) return;

    const bag = bagRef.current;
    bag.seriesEpoch += 1;
    const epoch = bag.seriesEpoch;
    bag.loadingOlder = false;

    if (bag.boundSid !== sid) {
      bag.boundSid = sid;
    }
    bag.lastPairKey = pairKey;

    const pull = async (fullHistory) => {
      const p = pairRef.current;
      if (!p?.base || epoch !== bagRef.current.seriesEpoch) return;
      const limit = fullHistory || !bagRef.current.historyLoaded ? PAGE : TAIL_LIMIT;
      try {
        const data = await fetchKlines(p, tfId, kind, { limit });
        if (epoch !== bagRef.current.seriesEpoch) return;
        const list = sanitizeCandles(Array.isArray(data?.candles) ? data.candles : []);
        const t = data.serverTime || Date.now();
        const snap = pairRef.current;
        if (list.length && !candlesPlausibleForPair(list, snap)) {
          console.warn("[useMexcKlines] kline price mismatch", snap?.base, list[list.length - 1]?.c, snap?.price);
        }
        if (list.length) {
          setCandles((prev) => {
            const b = bagRef.current;
            if (b.boundSid !== sid || b.lastPairKey !== pairKey) return prev;
            let next;
            const canMerge =
              prev.length &&
              !fullHistory &&
              b.historyLoaded &&
              candlesPlausibleForPair(prev, snap);
            if (!canMerge) {
              next = applyAllSpikeEffects(list, snap, tfId);
              b.historyLoaded = true;
            } else {
              next = mergeKlinePoll(prev, list);
            }
            next = applyAllSpikeEffects(next, snap, tfId);
            if (!candlesPlausibleForPair(next, snap)) {
              next = clampCandlesToPair(next, snap);
            }
            if (!candlesPlausibleForPair(next, snap)) {
              if (prev.length) return prev;
              if (list.length) return list;
              return [];
            }
            if (next === prev) return prev;
            b.candles = next;
            b.hasData = true;
            if (sid) writeCache(sid, next, "connected", t);
            return next;
          });
          setLastAt(t);
          setStatus("connected");
        } else if (!bagRef.current.hasData) {
          const demo = demoCandles(p, tfId);
          commitCandles(setCandles, sid, demo, "disconnected", Date.now(), bagRef.current);
          setHasMoreHistory(false);
        }
      } catch (e) {
        console.warn("[useMexcKlines] pull", e);
        if (epoch !== bagRef.current.seriesEpoch) return;
        if (!bagRef.current.hasData && pairRef.current) {
          try {
            const demo = demoCandles(pairRef.current, tfId);
            commitCandles(setCandles, sid, demo, "disconnected", Date.now(), bagRef.current);
          } catch {
            setStatus("disconnected");
          }
          setHasMoreHistory(false);
        } else {
          setStatus((s) => (s === "connected" ? "stale" : s));
        }
      }
    };

    pull(true);
    const id = setInterval(() => pull(false), POLL_MS);
    return () => clearInterval(id);
  }, [pairKey, tfId, kind, sid]);

  const loadOlder = useCallback(async () => {
    const bag = bagRef.current;
    const p = pairRef.current;
    if (!p?.base || !p.fromMexc || bag.loadingOlder || !hasMoreHistory) return 0;
    const prev = bag.candles;
    if (!prev?.length) return 0;
    bag.loadingOlder = true;
    setHistoryLoading(true);
    try {
      const endTime = Math.max(0, prev[0].t - tfMs(tfId));
      const data = await fetchKlines(p, tfId, kind, { endTime, limit: HISTORY_PAGE });
      const older = sanitizeCandles(Array.isArray(data?.candles) ? data.candles : []);
      if (!older.length) {
        setHasMoreHistory(false);
        return 0;
      }
      const merged = sanitizeCandles(mergeDedupeCandles(older, prev, tfId));
      const gaps = findCandleGaps(merged, tfId);
      if (gaps.length) console.warn(`[history] gaps after merge: ${gaps.length}`, gaps.slice(0, 3));
      const added = merged.length - prev.length;
      if (added <= 0) {
        setHasMoreHistory(false);
        return 0;
      }
      commitCandles(setCandles, sid, merged, status, lastAt, bag);
      const oldest = merged[0];
      console.warn(
        `[history] +${added} bars, oldest ${oldest ? new Date(oldest.t).toISOString().slice(0, 16).replace("T", " ") : "?"}, total=${merged.length}`,
      );
      return added;
    } catch (e) {
      console.warn("[useMexcKlines] loadOlder", e);
      return 0;
    } finally {
      bag.loadingOlder = false;
      setHistoryLoading(false);
    }
  }, [tfId, kind, hasMoreHistory, sid, status, lastAt]);

  useEffect(() => {
    const id = setInterval(() => {
      if (!lastAt || status === "loading") return;
      if (Date.now() - lastAt > STALE_MS) setStatus((s) => (s === "connected" ? "stale" : s));
    }, 3000);
    return () => clearInterval(id);
  }, [lastAt, status]);

  const boundOk = boundSid === sid && bagRef.current.boundSid === sid;
  const snap = pairRef.current;
  const scaled =
    boundOk && Array.isArray(candles) && candles.length ? clampCandlesToPair(candles, snap) : [];
  const plausible = candlesPlausibleForPair(scaled, snap);
  const safeCandles = boundOk && plausible ? scaled : [];
  const lastClose = safeCandles.length ? safeCandles[safeCandles.length - 1].c : null;
  const showEmpty = safeCandles.length === 0 && status === "loading";
  const loadingTf = status === "loading" && safeCandles.length > 0;

  return {
    candles: safeCandles,
    status,
    loadingTf,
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
  connected: "LIVE",
  stale: "Обновление…",
  disconnected: "Нет связи",
};
