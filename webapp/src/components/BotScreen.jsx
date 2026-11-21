import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyMargins,
  formatDuration,
  loadSetups,
  openFromSetup,
  replaySession,
  saveSession,
  clearSession,
} from "../lib/simSession";
import { fetchBotHistory } from "../lib/botApi";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { useBotStatus, useBotStatusControls, useBotStatusRetain } from "../context/BotStatusContext";
import { hydrateBotSession, resolveBotStatus, statusMeta } from "../lib/botStatusCore";
import BotStatus from "./kit/BotStatus";
import { humanError } from "../lib/humanError";
import { money, signed, signedMoney } from "../lib/format";
import { fmtPrice } from "../data/markets";
import { BotIntro } from "./BotLegend";
import BotLegend from "./BotLegend";
import { TERMINAL } from "./terminal/terminalTheme";
import { AssetIcon } from "../paper/ui";

const SETUP_TABS = [
  { id: "all", label: "Все" },
  { id: "fund", label: "Фундамент" },
  { id: "meme", label: "Мем" },
];
const isMemeSetup = (s) => /мем/i.test(String(s.kind || ""));

function KitSetupCard({ setup, isBest, disabled, onRun }) {
  const base = setup.symbol.replace(/USDT$/, "");
  const long = setup.side === "LONG";
  const ch = Number(setup.change) || 0;
  return (
    <article className={`card col gap12 setup-card${isBest ? " best" : ""}`} style={disabled ? { opacity: 0.6 } : undefined}>
      <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
        <span className="coin" style={{ width: 40, height: 40 }}>
          <AssetIcon symbol={base} size={40} />
        </span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row gap6" style={{ flexWrap: "wrap" }}>
            <span className="b t16">{base}/USDT</span>
            <span className={`chip ${long ? "up" : "dn"}`}>{long ? "LONG" : "SHORT"}</span>
            {isBest ? <span className="chip gold">★ лучший</span> : null}
          </div>
          <div className="lbl t13" style={{ marginTop: 2 }}>
            {setup.kind} · {setup.leverage}× · {Math.round(setup.minutes)} мин
          </div>
        </div>
        <div className="r" style={{ flex: "none" }}>
          <div className="b t16 num">{Number(setup.margin).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <div className="lbl t12">USDT маржа</div>
        </div>
      </div>
      <div className="g3 num" style={{ gap: 8 }}>
        <div>
          <div className="lbl t12">Вход около</div>
          <div className="b t15">{priceText(setup.price)}</div>
        </div>
        <div>
          <div className="lbl t12">24ч</div>
          <div className={`b t15 ${ch >= 0 ? "up" : "dn"}`}>
            {ch >= 0 ? "+" : ""}
            {ch.toFixed(2).replace(".", ",")}%
          </div>
        </div>
        <div>
          <div className="lbl t12">Профит до</div>
          <div className="b t15 up">15% маржи</div>
        </div>
      </div>
      <div className="between">
        <span className="chip up" style={{ padding: "6px 10px", fontSize: 12 }}>
          ✓ TP/SL внутри
        </span>
        <button type="button" className={`btn sm ${isBest ? "btn-pri" : "btn-sec"}`} disabled={disabled} onClick={() => onRun(setup)}>
          Запустить
        </button>
      </div>
    </article>
  );
}

const SEEN_KEY = "wu-bot-intro-seen";

function priceText(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return fmtPrice(n);
}

function bestOf(list) {
  return [...list].sort((a, b) => b.volume / (1 + Math.abs(b.change)) - a.volume / (1 + Math.abs(a.change)))[0];
}

function SideBadge({ side }) {
  const long = side === "LONG";
  return (
    <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${long ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>
      {long ? "Long" : "Short"}
    </span>
  );
}

function SetupSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="animate-pulse rounded-2xl border border-line/40 p-4" style={{ background: TERMINAL.panel }}>
          <div className="h-4 w-32 rounded bg-white/10" />
          <div className="mt-3 h-3 w-full rounded bg-white/5" />
          <div className="mt-2 h-3 w-2/3 rounded bg-white/5" />
        </div>
      ))}
    </div>
  );
}

function SetupCard({ setup, isBest, disabled, onRun, kitUi = false }) {
  const cardCls = kitUi
    ? "card hl plain col gap8 w-full text-left"
    : "group w-full rounded-2xl border border-line/70 p-4 text-left transition active:scale-[0.99]";
  const cardStyle = kitUi
    ? { padding: 14, ...(disabled ? { opacity: 0.6 } : null), color: "var(--tx)" }
    : { background: TERMINAL.panel, ...(disabled ? { opacity: 0.6 } : null) };
  return (
    <button type="button" disabled={disabled} onClick={() => onRun(setup)} className={cardCls} style={cardStyle}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={kitUi ? "b t16" : "text-base font-semibold text-white"}>{setup.symbol.replace("USDT", "/USDT")}</span>
            <SideBadge side={setup.side} />
            {isBest ? <span className={kitUi ? "chip gold" : "text-[10px] font-semibold text-accent-soft"}>★ лучший</span> : null}
          </div>
          <p className={`mt-1 text-[11px] ${kitUi ? "mu" : "text-slate-500"}`}>
            {setup.kind} · {setup.leverage}× · {formatDuration(setup.minutes * 60)}
          </p>
        </div>
        <div className="text-right">
          <div className="text-sm font-semibold tabular-nums text-slate-100">{money(setup.margin)}</div>
          <div className="text-[10px] text-slate-500">маржа</div>
        </div>
      </div>
      <p className={`mt-3 text-[12px] leading-relaxed ${kitUi ? "t13" : "text-slate-400"}`} style={kitUi ? { color: "var(--tx)", opacity: disabled ? 0.6 : 1 } : undefined}>
        Вход около {priceText(setup.price)} · 24ч {setup.change >= 0 ? "+" : ""}
        {Number(setup.change).toFixed(2)}%
      </p>
      <p className={`mt-2 text-[11px] ${kitUi ? "mu" : "text-slate-600"}`}>TP/SL внутри сетапа · профит за сессию до 15% маржи</p>
    </button>
  );
}

export default function BotScreen({ balance = 0, onClose, onStart, onFinish, onDeposit, kitUi = false }) {
  useBotStatusRetain();
  const [setups, setSetups] = useState([]);
  const [setupTemplates, setSetupTemplates] = useState([]);
  const [actionError, setActionError] = useState("");
  const [loadState, setLoadState] = useState("loading");
  const loadGen = useRef(0);
  const { session, setSession, refreshServer: refreshServerCtx, syncLocalSession } = useBotStatusControls();
  const [history, setHistory] = useState([]);
  const [setupTab, setSetupTab] = useState("all");
  const [intro, setIntro] = useState(() => localStorage.getItem(SEEN_KEY) !== "1");
  const [finishedId, setFinishedId] = useState(null);
  const [more, setMore] = useState(false);
  const [starting, setStarting] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const startLock = useRef(false);
  const balRef = useRef(Number(balance) || 0);
  const hasTemplates = useRef(false);

  const bal = Number(balance) || 0;
  const botCtx = useBotStatus(bal, actionError);
  const now = botCtx.now;
  const serverActive = botCtx.serverActive;
  const refreshServer = botCtx.refreshServer || refreshServerCtx;
  const view = replaySession(session, now);
  const picked = session?.position || null;
  const running = view.running;
  const trades = view.trades;
  const pnl = trades.reduce((sum, trade) => sum + trade.pnl, 0);
  const best = setups.length ? bestOf(setups) : null;

  balRef.current = bal;

  const loadHistoryQuery = useCallback(() => fetchBotHistory().catch(() => []), []);
  const { data: historyCache } = useCachedQuery("bot:history", loadHistoryQuery);
  useEffect(() => {
    if (historyCache) setHistory(historyCache);
  }, [historyCache]);
  const loadHistory = useCallback(() => {
    fetchBotHistory().then(setHistory).catch(() => {});
  }, []);

  const loadSetupsOnce = useCallback((manual = false) => {
    const gen = ++loadGen.current;
    if (manual || !hasTemplates.current) setLoadState((s) => (s === "ready" ? s : "loading"));
    if (manual) setActionError("");

    loadSetups(balRef.current)
      .then((list) => {
        if (gen !== loadGen.current) return;
        if (!list.length) {
          setSetupTemplates([]);
          setSetups([]);
          setLoadState("empty");
          return;
        }
        hasTemplates.current = true;
        setSetupTemplates(list);
        setSetups(applyMargins(list, balRef.current));
        setLoadState("ready");
      })
      .catch(() => {
        if (gen !== loadGen.current) return;
        if (!hasTemplates.current) setLoadState("empty");
      });
  }, []);

  useEffect(() => {
    loadSetupsOnce(false);
    loadHistory();
    refreshServer();
  }, []);

  useEffect(() => {
    if (!actionError) return undefined;
    const t = setTimeout(() => setActionError(""), 9000);
    return () => clearTimeout(t);
  }, [actionError]);

  useEffect(() => {
    if (!setupTemplates.length) return;
    setSetups(applyMargins(setupTemplates, bal));
  }, [bal, setupTemplates]);

  useEffect(() => {
    if (!picked?.serverStarted || running || !trades.length || finishedId === picked.openedAt) return;
    setFinishedId(picked.openedAt);
    const meta = {
      symbol: picked.symbol,
      side: picked.side,
      leverage: picked.leverage,
      trades: trades.length,
    };
    (async () => {
      try {
        await onFinish?.(picked.sessionId || String(picked.openedAt), pnl, picked.margin, meta);
        loadHistory();
        refreshServer();
      } catch (e) {
        if (e?.status !== 409) {
          setActionError(humanError(e, "Не удалось завершить сессию"));
        }
      } finally {
        clearSession();
        setSession(null);
      }
    })();
  }, [picked, running, trades.length, finishedId, onFinish, pnl, loadHistory]);

  const start = async (setup) => {
    if (starting || running || startLock.current) return;
    const need = Number(setup.margin) || 0;
    if (bal < need) {
      setActionError(`Недостаточно USDT: нужно ${money(need)}, доступно ${money(bal)}`);
      return;
    }
    startLock.current = true;
    setStarting(true);
    setActionError("");
    const marginLocked = Number(setup.margin) || 0;
    const sessionIdLocked = setup.id;
    const position = openFromSetup(setup);
    position.sessionId = sessionIdLocked;
    position.margin = marginLocked;
    position.endsAt = position.openedAt + setup.minutes * 60 * 1000;
    try {
      await onStart?.(marginLocked, sessionIdLocked);
      position.serverStarted = true;
      refreshServer();
      syncLocalSession();
      setActionError("");
      loadHistory();
    } catch (e) {
      if (e.code === "active_session" || (e.status === 409 && e.code !== "WU402")) {
        setActionError(e.message || "Уже есть активная сессия");
        refreshServer();
      } else if (e.network) {
        setActionError("Сервер не ответил. Подождите 2–3 секунды и нажмите снова.");
      } else {
        setActionError(e.message || humanError(e, "Не удалось запустить сетап"));
      }
      startLock.current = false;
      setStarting(false);
      return;
    }
    const next = { position };
    saveSession(next);
    setSession(next);
    syncLocalSession();
    startLock.current = false;
    setStarting(false);
  };

  const stop = () => {
    if (!session?.position) return;
    const next = { ...session, stoppedAt: Date.now() };
    saveSession(next);
    setSession(next);
    syncLocalSession();
  };

  const wins = history.filter((h) => Number(h.pnl) > 0).length;
  const totalHistPnl = history.reduce((s, h) => s + Number(h.pnl || 0), 0);
  const setupsReady = loadState === "ready" && setups.length > 0;
  const botResolved = resolveBotStatus({
    balance: bal,
    session,
    serverActive,
    actionError,
    now,
  });
  const botMeta = statusMeta(botResolved.key);

  return (
    <div
      className={
        kitUi
          ? "screen -mx-0 col gap12 no-nav"
          : "fixed inset-0 z-50 flex flex-col text-slate-100"
      }
      style={kitUi ? undefined : { background: TERMINAL.bg }}
    >
      <header
        className={
          kitUi
            ? "col gap10 sticky top-0 z-[2] pb-2"
            : "border-b border-line/40 px-4 pb-3 pt-4"
        }
        style={kitUi ? { background: "var(--bg)" } : undefined}
      >
        {kitUi ? (
          <div className="topbar">
            <button type="button" onClick={onClose} className="ib" aria-label="Назад">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
            <h1 className="title">Торговый бот</h1>
            <button type="button" onClick={() => loadSetupsOnce(true)} className="ib" aria-label="Обновить сетапы">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4" />
              </svg>
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <button type="button" onClick={onClose} className="text-2xl leading-none text-slate-400" aria-label="Назад">
                ‹
              </button>
              <h1 className="flex-1 text-lg font-semibold tracking-tight">Торговый бот</h1>
              <button type="button" onClick={() => loadSetupsOnce(true)} className="text-[11px] font-semibold text-[var(--ac)]">
                Обновить
              </button>
            </div>
            <section className="mt-3 rounded-2xl border px-4 py-3" style={{ borderColor: TERMINAL.border, background: TERMINAL.panel }}>
              <BotStatus
                variant="bar"
                statusKey={botResolved.key}
                meta={botMeta}
                running={botResolved.running}
                left={botResolved.left}
                balance={bal}
              />
            </section>
          </>
        )}
      </header>

      <div className={kitUi ? "col gap14 pb-10" : "col gap12 px-4 py-4 pb-10"}>
        {picked && running && (
          <section className={kitUi ? "card hl col gap8" : "rounded-2xl border border-accent/30 bg-accent/5 p-4"}>
            <div className="flex items-center justify-between">
              <span className="font-semibold">{picked.symbol}</span>
              <SideBadge side={picked.side} />
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Маржа {picked.margin} USDT · {picked.leverage}× · осталось {formatDuration(view.left)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-300">PnL сессии: {signedMoney(pnl)}</p>
            <button type="button" onClick={stop} className="mt-3 w-full rounded-xl border border-line py-2.5 text-sm font-medium text-slate-200">
              Остановить сетап
            </button>
          </section>
        )}

        {kitUi ? (
          <section className="card hl col gap12" style={{ padding: 18 }}>
            <BotStatus
              variant="bar"
              statusKey={botResolved.key}
              meta={botMeta}
              running={botResolved.running}
              left={botResolved.left}
              balance={bal}
            />
            {serverActive && !running ? (
              <div className="bot-wait">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                <p>
                  На счёте зарезервирована маржа сессии ({serverActive.margin} USDT). Дождитесь завершения или запустите новый сетап после таймера.
                </p>
              </div>
            ) : null}
            <button
              type="button"
              disabled={!best || running || starting || !setupsReady || botResolved.key === "waiting"}
              onClick={() => start(best)}
              className="btn btn-pri btn-block lg shimmer"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
              </svg>
              {starting ? "Запуск…" : "Авто-выбор лучшего сетапа"}
            </button>
          </section>
        ) : (
          <>
            {serverActive && !running && (
              <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
                На счёте зарезервирована маржа сессии ({serverActive.margin} USDT). Дождитесь завершения или запустите новый сетап после таймера.
              </p>
            )}
            <button
              type="button"
              disabled={!best || running || starting || !setupsReady || botResolved.key === "waiting"}
              onClick={() => start(best)}
              className="w-full rounded-2xl bg-accent py-4 text-base font-semibold text-white shadow-lg shadow-accent/20 disabled:opacity-50"
            >
              {starting ? "Запуск…" : "Авто-выбор лучшего сетапа"}
            </button>
          </>
        )}

        {actionError ? (
          <p className="rounded-xl border border-down/30 bg-down/10 px-3 py-2 text-sm text-down">{actionError}</p>
        ) : null}

        {loadState === "loading" && !setups.length ? <SetupSkeleton /> : null}

        {loadState === "empty" && !setups.length ? (
          <div className="rounded-2xl border border-line/60 px-4 py-6 text-center" style={{ background: TERMINAL.panel }}>
            <p className="text-sm text-slate-400">Сетапов пока нет — нажмите «Обновить» или пополните счёт (от 5 USDT).</p>
          </div>
        ) : null}

        {setups.length > 0 && kitUi ? (
          <>
            <div className="sec-title">
              <h2>Сетапы</h2>
              <span className="lbl t13">обновлено сейчас</span>
            </div>
            <div className="seg sm" role="tablist">
              {SETUP_TABS.map((t) => (
                <button key={t.id} type="button" role="tab" className={setupTab === t.id ? "on" : ""} onClick={() => setSetupTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="col gap10">
              {setups
                .filter((s) => setupTab === "all" || (setupTab === "meme" ? isMemeSetup(s) : !isMemeSetup(s)))
                .map((setup) => (
                  <KitSetupCard
                    key={setup.id}
                    setup={setup}
                    isBest={best?.id === setup.id}
                    disabled={running || starting || botResolved.key === "waiting"}
                    onRun={start}
                  />
                ))}
            </div>
          </>
        ) : null}

        {setups.length > 0 && !kitUi && (
          <>
            <h2 className="px-1 text-sm font-semibold text-slate-200">Сетапы</h2>
            <div className="space-y-3">
              {setups.map((setup) => (
                <SetupCard
                  key={setup.id}
                  setup={setup}
                  isBest={best?.id === setup.id}
                  disabled={running || starting || botResolved.key === "waiting"}
                  onRun={start}
                  kitUi={kitUi}
                />
              ))}
            </div>
          </>
        )}

        {bal < 5 && onDeposit ? (
          <button type="button" onClick={onDeposit} className="w-full rounded-xl border border-line py-3 text-sm font-semibold text-slate-200">
            Пополнить счёт USDT
          </button>
        ) : null}

        <section className={kitUi ? "card col gap12" : "rounded-2xl border border-line/50 px-4 py-4"} style={kitUi ? { padding: 14 } : { background: TERMINAL.panel }}>
          <button type="button" onClick={() => setHistoryOpen((v) => !v)} className={`between w-full plain ${kitUi ? "b t15" : "text-sm font-semibold text-slate-200"}`}>
            <span className={kitUi ? "h t20" : undefined}>История и статистика</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mu" style={{ transform: historyOpen ? "rotate(180deg)" : "none", transition: "transform .2s ease" }} aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
          {historyOpen ? (
            <div className="col gap10">
              <div className={kitUi ? "g2" : "grid grid-cols-2 gap-2 text-[11px] text-slate-400"}>
                {kitUi ? (
                  <>
                    <div className="col gap4">
                      <span className="lbl t13">Сессий</span>
                      <span className="num b t16">{history.length}</span>
                    </div>
                    <div className="col gap4">
                      <span className="lbl t13">Успешных</span>
                      <span className="num b t16 up">{wins}</span>
                    </div>
                    <div className="col gap4">
                      <span className="lbl t13">Сделок в текущей</span>
                      <span className="num b t16">{trades.length}</span>
                    </div>
                    <div className="col gap4">
                      <span className="lbl t13">Итог текущей</span>
                      <span className="num b t16">{signedMoney(pnl)}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <span>Сессий: {history.length}</span>
                    <span>Успешных: {wins}</span>
                    <span>Сделок в текущей: {trades.length}</span>
                    <span>Итог текущей: {signedMoney(pnl)}</span>
                  </>
                )}
              </div>
              {kitUi ? (
                <div className="between bot-sum">
                  <span className="lbl t14">Сумма по истории</span>
                  <span className={`num b t16 ${totalHistPnl >= 0 ? "up" : "dn"}`}>{signedMoney(totalHistPnl)}</span>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Сумма по истории: <span>{signedMoney(totalHistPnl)}</span>
                </p>
              )}
              <div className="max-h-64 col gap8 overflow-y-auto">
                {trades.map((trade) => (
                  <article key={trade.id} className={kitUi ? "card tight col gap4" : "rounded-xl border border-line/40 bg-black/20 px-3 py-2 text-[12px]"}>
                    <div className="between gap8">
                      <span className={kitUi ? "b t13" : "font-semibold"}>
                        {trade.symbol} · {trade.side}
                      </span>
                      <span className={trade.pnl >= 0 ? "up num b" : "dn num b"}>{signedMoney(trade.pnl)}</span>
                    </div>
                    <p className={kitUi ? "lbl t11" : "mt-1 text-slate-500"}>{trade.reason}</p>
                  </article>
                ))}
                {kitUi
                  ? history.map((s) => {
                      const base = String(s.symbol || "").replace(/USDT$/i, "");
                      const long = String(s.side || "").toLowerCase() === "long";
                      return (
                        <article key={s.id} className="row" style={{ gap: 12, padding: "6px 0" }}>
                          <span className="coin" style={{ width: 36, height: 36 }}>
                            <AssetIcon symbol={base} size={36} />
                          </span>
                          <div className="grow" style={{ minWidth: 0 }}>
                            <div className="row gap6">
                              <span className="b t15">{base}USDT</span>
                              <span className={`chip ${long ? "up" : "dn"}`}>
                                {long ? "LONG" : "SHORT"} {s.leverage}×
                              </span>
                            </div>
                            <div className="lbl t12 num">{new Date(s.closedAt).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
                          </div>
                          <span className={`num b t15 ${Number(s.pnl) >= 0 ? "up" : "dn"}`}>{signedMoney(s.pnl)}</span>
                        </article>
                      );
                    })
                  : null}
                {!kitUi && history.map((s) => (
                  <article key={s.id} className="rounded-xl border border-line/40 bg-black/20 px-3 py-2 text-[12px]">
                    <div className="between gap8">
                      <span className={kitUi ? "b t13" : "font-semibold"}>
                        {s.symbol} · {s.side} {s.leverage}×
                      </span>
                      <span className={Number(s.pnl) >= 0 ? "up num b" : "dn num b"}>{signedMoney(s.pnl)}</span>
                    </div>
                    <p className={kitUi ? "lbl t11" : "mt-1 text-slate-500"}>{new Date(s.closedAt).toLocaleString("ru-RU")}</p>
                  </article>
                ))}
                {!history.length && !trades.length ? <p className={`text-center ${kitUi ? "lbl" : "text-slate-500"}`}>Пока пусто</p> : null}
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {intro && (
        <BotIntro
          onClose={() => {
            localStorage.setItem(SEEN_KEY, "1");
            setIntro(false);
          }}
          onMore={() => setMore(true)}
        />
      )}
      <BotLegend open={more} onClose={() => setMore(false)} />
    </div>
  );
}
