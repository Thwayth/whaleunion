import { useCallback, useEffect, useRef, useState } from "react";
import { fetchBalanceHistory } from "../lib/balanceHistoryApi";

const REFRESH_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;

const sessionCache = new Map();

/**
 * История баланса: кэш по периоду, stale-while-revalidate, таймаут 15 с.
 */
export function useBalanceHistory(period, enabled) {
  const [points, setPoints] = useState(() => sessionCache.get(period) || []);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);
  const periodRef = useRef(period);
  periodRef.current = period;

  const load = useCallback(
    (opts = { silent: false }) => {
      if (!enabled) return undefined;
      const p = periodRef.current;
      const cached = sessionCache.get(p);
      if (cached?.length && !opts.force) {
        setPoints(cached);
      }
      if (abortRef.current) abortRef.current.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      setFetching(true);
      setError(null);

      const timeout = setTimeout(() => {
        if (!ac.signal.aborted) {
          ac.abort();
          setError("timeout");
          setFetching(false);
        }
      }, FETCH_TIMEOUT_MS);

      fetchBalanceHistory(p, ac.signal)
        .then((data) => {
          if (ac.signal.aborted) return;
          const next = data.points || [];
          sessionCache.set(p, next);
          setPoints(next);
          setError(null);
        })
        .catch((e) => {
          if (ac.signal.aborted) return;
          if (e?.name === "AbortError") setError("timeout");
          else setError("load");
        })
        .finally(() => {
          clearTimeout(timeout);
          if (!ac.signal.aborted) setFetching(false);
        });

      return () => {
        clearTimeout(timeout);
        ac.abort();
      };
    },
    [enabled],
  );

  useEffect(() => {
    const cached = sessionCache.get(period);
    if (cached) setPoints(cached);
    else if (enabled) setPoints((prev) => (prev.length ? prev : []));
  }, [period, enabled]);

  useEffect(() => {
    if (!enabled) {
      setFetching(false);
      return undefined;
    }
    const cancel = load();
    const id = setInterval(() => load({ silent: true }), REFRESH_MS);
    return () => {
      clearInterval(id);
      cancel?.();
      if (abortRef.current) abortRef.current.abort();
    };
  }, [enabled, period, load]);

  const retry = useCallback(() => load({ force: true }), [load]);

  const showSkeleton = fetching && !points.length;

  return { points, loading: showSkeleton, fetching, error, retry };
}