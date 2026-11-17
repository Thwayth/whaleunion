import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { fetchActiveBotSession } from "../lib/botApi";
import { fetchDedupe } from "../lib/fetchDedupe";
import { hydrateBotSession, resolveBotStatus, statusMeta } from "../lib/botStatusCore";
import { readBotStatusCache, writeBotStatusCache } from "../lib/botStatusCache";
import { replaySession } from "../lib/simSession";

const POLL_MS = 10_000;
const LOCAL_TICK_MS = 1000;

const Ctx = createContext(null);

function initialFromCache() {
  const c = readBotStatusCache();
  if (!c) return { serverActive: null, session: hydrateBotSession(), hydrated: false };
  return {
    serverActive: c.serverActive ?? null,
    session: c.session ? c.session : hydrateBotSession(),
    hydrated: false,
  };
}

export function BotStatusProvider({ children }) {
  const [retainCount, setRetainCount] = useState(0);
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");
  const init = useMemo(() => initialFromCache(), []);
  const [serverActive, setServerActive] = useState(init.serverActive);
  const [session, setSession] = useState(() => init.session ?? hydrateBotSession());
  const [statusReady, setStatusReady] = useState(() => Boolean(readBotStatusCache()));
  const [now, setNow] = useState(() => Date.now());
  const pollAbort = useRef(null);

  const shouldRun = retainCount > 0 && visible;

  const retain = useCallback(() => {
    setRetainCount((n) => n + 1);
    return () => setRetainCount((n) => Math.max(0, n - 1));
  }, []);

  const setSessionExplicit = useCallback((next) => {
    setSession(next);
    writeBotStatusCache({ serverActive, session: next });
  }, [serverActive]);

  const syncLocalSession = useCallback(() => {
    setSession((prev) => {
      const next = hydrateBotSession();
      return next === prev ? prev : next;
    });
  }, []);

  const refreshServer = useCallback(() => {
    if (pollAbort.current) pollAbort.current.abort();
    const ac = new AbortController();
    pollAbort.current = ac;
    return fetchDedupe("bot-session-active", () =>
      fetchActiveBotSession()
        .then((row) => {
          if (!ac.signal.aborted) {
            setServerActive(row || null);
            setStatusReady(true);
            writeBotStatusCache({
              serverActive: row || null,
              session: hydrateBotSession(),
            });
          }
          return row;
        })
        .catch(() => {
          if (!ac.signal.aborted) {
            setServerActive(null);
            setStatusReady(true);
          }
          return null;
        }),
    );
  }, []);

  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (!shouldRun) return undefined;
    refreshServer();
    const pollId = setInterval(refreshServer, POLL_MS);
    const tickId = setInterval(() => {
      setNow(Date.now());
      syncLocalSession();
    }, LOCAL_TICK_MS);
    return () => {
      clearInterval(pollId);
      clearInterval(tickId);
      if (pollAbort.current) pollAbort.current.abort();
    };
  }, [shouldRun, refreshServer, syncLocalSession]);

  const value = useMemo(
    () => ({
      retain,
      serverActive,
      session,
      now,
      statusReady,
      refreshServer,
      syncLocalSession,
      setSession: setSessionExplicit,
    }),
    [retain, serverActive, session, now, statusReady, refreshServer, syncLocalSession, setSessionExplicit],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBotStatusRetain() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useBotStatusRetain вне BotStatusProvider");
  const retain = ctx.retain;
  useEffect(() => retain(), [retain]);
}

export function useBotStatusControls() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useBotStatusControls вне BotStatusProvider");
  return {
    session: ctx.session,
    setSession: ctx.setSession,
    now: ctx.now,
    serverActive: ctx.serverActive,
    refreshServer: ctx.refreshServer,
    syncLocalSession: ctx.syncLocalSession,
  };
}

export function useBotStatus(balance, actionError = "") {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useBotStatus вне BotStatusProvider");
  const resolved = resolveBotStatus({
    balance,
    session: ctx.session,
    serverActive: ctx.serverActive,
    actionError,
    now: ctx.now,
  });
  const meta = statusMeta(resolved.key);
  const view = ctx.session ? replaySession(ctx.session, ctx.now) : { trades: [] };
  const freshCache = Boolean(readBotStatusCache());
  const statusLoading = !ctx.statusReady && !freshCache;
  return {
    ...resolved,
    meta,
    view,
    session: ctx.session,
    serverActive: ctx.serverActive,
    now: ctx.now,
    statusLoading,
    refreshServer: ctx.refreshServer,
    syncLocalSession: ctx.syncLocalSession,
  };
}