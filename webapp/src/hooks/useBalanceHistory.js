import { useCallback, useEffect, useRef, useState } from "react";
import { fetchBalanceHistory } from "../lib/balanceHistoryApi";

const REFRESH_MS = 5 * 60 * 1000;

/**
 * История баланса для главной: открытие, смена периода, раз в 5 мин.
 * @param {string} period
 * @param {boolean} enabled — только пока главная на экране
 */
export function useBalanceHistory(period, enabled) {
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef(null);
  const periodRef = useRef(period);
  periodRef.current = period;

  const load = useCallback(() => {
    if (!enabled) return undefined;
    if (abortRef.current) abortRef.current.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading(true);
    const p = periodRef.current;
    fetchBalanceHistory(p, ac.signal)
      .then((data) => {
        if (!ac.signal.aborted) setPoints(data.points || []);
      })
      .catch(() => {
        if (!ac.signal.aborted) setPoints([]);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setPoints([]);
      setLoading(false);
      return undefined;
    }
    const cancelImmediate = load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      clearInterval(id);
      cancelImmediate?.();
      if (abortRef.current) abortRef.current.abort();
    };
  }, [enabled, period, load]);

  return { points, loading };
}