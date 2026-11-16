import { useCallback, useEffect, useState } from "react";
import { fetchActiveBotSession } from "../lib/botApi";
import { hydrateBotSession, resolveBotStatus, statusMeta } from "../lib/botStatusCore";
import { replaySession } from "../lib/simSession";

export function useBotStatus(balance, { pollMs = 12_000, actionError = "" } = {}) {
  const [session, setSession] = useState(() => hydrateBotSession());
  const [serverActive, setServerActive] = useState(null);
  const [now, setNow] = useState(Date.now());

  const refreshServer = useCallback(() => {
    fetchActiveBotSession()
      .then((row) => setServerActive(row || null))
      .catch(() => setServerActive(null));
  }, []);

  const syncSession = useCallback(() => {
    setSession((prev) => {
      const next = hydrateBotSession();
      return next === prev ? prev : next;
    });
  }, []);

  useEffect(() => {
    const tick = setInterval(() => {
      setNow(Date.now());
      setSession(hydrateBotSession());
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    refreshServer();
    const id = setInterval(refreshServer, pollMs);
    return () => clearInterval(id);
  }, [pollMs, refreshServer]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") {
        setSession(hydrateBotSession());
        refreshServer();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [refreshServer]);

  const resolved = resolveBotStatus({
    balance,
    session,
    serverActive,
    actionError,
    now,
  });
  const meta = statusMeta(resolved.key);
  const view = session ? replaySession(session, now) : { trades: [] };

  return {
    ...resolved,
    meta,
    session,
    serverActive,
    refreshServer,
    syncSession,
    view,
  };
}