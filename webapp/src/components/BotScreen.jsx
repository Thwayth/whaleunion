import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyMargins,
  formatDuration,
  loadSetups,
  loadSession,
  openFromSetup,
  replaySession,
  saveSession,
  clearSession,
} from "../lib/simSession";
import { fetchActiveBotSession, fetchBotHistory } from "../lib/botApi";
import { humanError } from "../lib/humanError";
import { money, signed } from "../lib/format";
import { fmtPrice } from "../data/markets";
import { BotIntro } from "./BotLegend";
import BotLegend from "./BotLegend";
import { TERMINAL } from "./terminal/terminalTheme";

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

function SetupCard({ setup, isBest, disabled, onRun }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onRun(setup)}
      className="group w-full rounded-2xl border border-line/70 p-4 text-left transition active:scale-[0.99] disabled:opacity-50"
      style={{ background: TERMINAL.panel }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-semibold text-slate-900">{setup.symbol.replace("USDT", "/USDT")}</span>
            <SideBadge side={setup.side} />
            {isBest ? <span className="text-[10px] font-semibold text-accent-soft">лучший</span> : null}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {setup.kind} · {setup.leverage}× · {formatDuration(setup.minutes * 60)}
          </p>
        </div>
        <div className="text-right">
          <div className="text-sm font-semibold tabular-nums text-slate-100">{money(setup.margin)} USDT</div>
          <div className="text-[10px] text-slate-500">маржа</div>
        </div>
      </div>
      <p className="mt-3 text-[12px] leading-relaxed text-slate-400">
        Вход около {priceText(setup.price)} · 24ч {setup.change >= 0 ? "+" : ""}
        {Number(setup.change).toFixed(2)}%
      </p>
      <p className="mt-2 text-[11px] text-slate-600">TP/SL внутри сетапа · профит за сессию до 15% маржи</p>
    </button>
  );
}

function hydrateSession() {
  const s = loadSession();
  if (!s?.position) return null;
  if (!s.position.serverStarted) {
    clearSession();
    return null;
  }
  return s;
}

export default function BotScreen({ balance = 0, onClose, onStart, onFinish, onDeposit }) {
  const [setups, setSetups] = useState([]);
  const [setupTemplates, setSetupTemplates] = useState([]);
  const [actionError, setActionError] = useState("");
  const [loadState, setLoadState] = useState("loading");
  const loadGen = useRef(0);
  const [session, setSession] = useState(() => hydrateSession());
  const [history, setHistory] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [intro, setIntro] = useState(() => localStorage.getItem(SEEN_KEY) !== "1");
  const [serverActive, setServerActive] = useState(null);
  const [finishedId, setFinishedId] = useState(null);
  const [more, setMore] = useState(false);
  const [starting, setStarting] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const startLock = useRef(false);
  const balRef = useRef(Number(balance) || 0);
  const hasTemplates = useRef(false);

  const view = replaySession(session, now);
  const picked = session?.position || null;
  const running = view.running;
  const trades = view.trades;
  const pnl = trades.reduce((sum, trade) => sum + trade.pnl, 0);
  const best = setups.length ? bestOf(setups) : null;
  const bal = Number(balance) || 0;

  balRef.current = bal;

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
    fetchActiveBotSession().then(setServerActive).catch(() => {});
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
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
        setServerActive(null);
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
      setActionError(`Недостаточно USDT: нужно ${need.toFixed(2)}, доступно ${bal.toFixed(2)}`);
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
      setServerActive({ sessionId: setup.id, margin: String(setup.margin) });
      setActionError("");
      loadHistory();
    } catch (e) {
      if (e.code === "active_session" || (e.status === 409 && e.code !== "WU402")) {
        setActionError(e.message || "Уже есть активная сессия");
        fetchActiveBotSession().then(setServerActive).catch(() => {});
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
    setNow(Date.now());
    startLock.current = false;
    setStarting(false);
  };

  const stop = () => {
    if (!session?.position) return;
    const next = { ...session, stoppedAt: Date.now() };
    saveSession(next);
    setSession(next);
    setNow(Date.now());
  };

  const wins = history.filter((h) => Number(h.pnl) > 0).length;
  const totalHistPnl = history.reduce((s, h) => s + Number(h.pnl || 0), 0);
  const setupsReady = loadState === "ready" && setups.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col text-slate-100" style={{ background: TERMINAL.bg }}>
      <header className="border-b border-line/40 px-4 pb-3 pt-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onClose} className="text-2xl leading-none text-slate-400" aria-label="Назад">
            ‹
          </button>
          <h1 className="flex-1 text-lg font-semibold tracking-tight">Торговый бот</h1>
          <button type="button" onClick={() => loadSetupsOnce(true)} className="text-[11px] font-semibold text-accent-soft">
            Обновить
          </button>
        </div>
        <div
          className="mt-3 flex items-center justify-between rounded-2xl border px-4 py-3"
          style={{ borderColor: TERMINAL.border, background: TERMINAL.panel }}
        >
          <div>
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Статус</p>
            <p className="text-sm font-semibold text-slate-900">{running ? `В работе · ${formatDuration(view.left)}` : "Остановлен"}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Доступно</p>
            <p className="text-sm font-semibold tabular-nums text-accent-soft">{money(bal)} USDT</p>
          </div>
        </div>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 pb-10">
        {picked && running && (
          <section className="rounded-2xl border border-accent/30 bg-accent/5 p-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{picked.symbol}</span>
              <SideBadge side={picked.side} />
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Маржа {picked.margin} USDT · {picked.leverage}× · осталось {formatDuration(view.left)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-600">PnL сессии: {signed(pnl)} USDT</p>
            <button type="button" onClick={stop} className="mt-3 w-full rounded-xl border border-line py-2.5 text-sm font-medium text-slate-700">
              Остановить сетап
            </button>
          </section>
        )}

        {serverActive && !running && (
          <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
            На счёте зарезервирована маржа сессии ({serverActive.margin} USDT). Дождитесь завершения или запустите новый сетап после таймера.
          </p>
        )}

        <button
          type="button"
          disabled={!best || running || starting || !setupsReady}
          onClick={() => start(best)}
          className="w-full rounded-2xl bg-accent py-4 text-base font-semibold text-slate-900 shadow-lg shadow-accent/20 disabled:opacity-50"
        >
          {starting ? "Запуск…" : "Авто-выбор лучшего сетапа"}
        </button>

        {actionError ? (
          <p className="rounded-xl border border-down/30 bg-down/10 px-3 py-2 text-sm text-down">{actionError}</p>
        ) : null}

        {loadState === "loading" && !setups.length ? <SetupSkeleton /> : null}

        {loadState === "empty" && !setups.length ? (
          <div className="rounded-2xl border border-line/60 px-4 py-6 text-center" style={{ background: TERMINAL.panel }}>
            <p className="text-sm text-slate-400">Сетапов пока нет — нажмите «Обновить» или пополните счёт (от 5 USDT).</p>
          </div>
        ) : null}

        {setups.length > 0 && (
          <>
            <h2 className="px-1 text-sm font-semibold text-slate-800">Сетапы</h2>
            <div className="space-y-3">
              {setups.map((setup) => (
                <SetupCard key={setup.id} setup={setup} isBest={best?.id === setup.id} disabled={running || starting} onRun={start} />
              ))}
            </div>
          </>
        )}

        {bal < 5 && onDeposit ? (
          <button type="button" onClick={onDeposit} className="w-full rounded-xl border border-line py-3 text-sm font-semibold text-slate-800">
            Пополнить счёт USDT
          </button>
        ) : null}

        <section className="rounded-2xl border border-line/50 px-4 py-4" style={{ background: TERMINAL.panel }}>
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="flex w-full items-center justify-between text-sm font-semibold text-slate-800"
          >
            История и статистика
            <span className="text-slate-500">{historyOpen ? "▲" : "▼"}</span>
          </button>
          {historyOpen && (
            <div className="mt-3 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                <span>Сессий: {history.length}</span>
                <span>Успешных: {wins}</span>
                <span>Сделок в текущей: {trades.length}</span>
                <span>Итог текущей: {signed(pnl)} USDT</span>
              </div>
              <p className="text-[11px] text-slate-500">Сумма по истории: {signed(totalHistPnl)} USDT</p>
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {trades.map((trade) => (
                  <article key={trade.id} className="rounded-xl border border-line/40 bg-black/20 px-3 py-2 text-[12px]">
                    <div className="flex justify-between">
                      <span className="font-semibold">
                        {trade.symbol} · {trade.side}
                      </span>
                      <span className={trade.pnl >= 0 ? "text-up" : "text-down"}>{signed(trade.pnl)} USDT</span>
                    </div>
                    <p className="mt-1 text-slate-500">{trade.reason}</p>
                  </article>
                ))}
                {history.map((s) => (
                  <article key={s.id} className="rounded-xl border border-line/40 bg-black/20 px-3 py-2 text-[12px]">
                    <div className="flex justify-between">
                      <span className="font-semibold">
                        {s.symbol} · {s.side} {s.leverage}×
                      </span>
                      <span className={Number(s.pnl) >= 0 ? "text-up" : "text-down"}>{signed(s.pnl)} USDT</span>
                    </div>
                    <p className="mt-1 text-slate-500">{new Date(s.closedAt).toLocaleString("ru-RU")}</p>
                  </article>
                ))}
                {!history.length && !trades.length && <p className="text-center text-slate-500">Пока пусто</p>}
              </div>
            </div>
          )}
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
