import { useCallback, useEffect, useRef, useState } from "react";

const globalCache = new Map();

export function peekCachedQuery(key) {
  return globalCache.get(key)?.data ?? null;
}

export function invalidateCachedQuery(key) {
  globalCache.delete(key);
}

/**
 * Stale-while-revalidate: при повторном входе сразу прошлые данные, обновление в фоне.
 * `loading` — true только при самом первом открытии без кэша.
 */
export function useCachedQuery(key, fetcher, { enabled = true, deps = [] } = {}) {
  const hadCache = useRef(globalCache.has(key));
  const [data, setData] = useState(() => globalCache.get(key)?.data ?? null);
  const [error, setError] = useState(null);
  const [fetching, setFetching] = useState(false);

  const run = useCallback(async () => {
    if (!enabled) return;
    setFetching(true);
    try {
      const fresh = await fetcher();
      globalCache.set(key, { data: fresh, at: Date.now() });
      setData(fresh);
      setError(null);
    } catch (e) {
      if (!globalCache.has(key)) setError(e);
    } finally {
      setFetching(false);
    }
  }, [key, enabled, fetcher]);

  useEffect(() => {
    if (!enabled) return undefined;
    const cached = globalCache.get(key);
    if (cached?.data != null) setData(cached.data);
    run();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps from caller
  }, [key, enabled, run, ...deps]);

  const loading = !hadCache.current && data == null && (fetching || !error);
  const refresh = useCallback(() => run(), [run]);

  return { data, error, loading, fetching, refresh, hasCache: hadCache.current || globalCache.has(key) };
}