import { useEffect, useRef, useState } from "react";
import { formatDuration, loadSetups, loadSession, openFromSetup, replaySession, saveSession, clearSession, saveHistoryEntry } from "../lib/simSession";
import { fetchActiveBotSession, fetchBotHistory } from "../lib/botApi";
import { usePaper } from "../paper/PaperContext";
import { openTradePng } from "../lib/tradePng";
import { signed } from "../lib/format";
import { BotIntro } from "./BotLegend";
import BotLegend from "./BotLegend";

const SEEN_KEY = "wu-bot-intro-seen";

function priceText(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(3);
  return n.toPrecision(4);
}

function bestOf(list) {
  return [...list].sort((a, b) => b.volume / (1 + Math.abs(b.change)) - a.volume / (1 + Math.abs(a.change)))[0];
}

export default function BotScreen({ balance = 0, onClose, onStart, onFinish, onDeposit }) {
  const [setups, setSetups] = useState([]);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("setups");
  const [session, setSession] = useState(() => loadSession());
  const [history, setHistory] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [intro, setIntro] = useState(() => localStorage.getItem(SEEN_KEY) !== "1");
  const [serverActive, setServerActive] = useState(null);
  const [finishedId, setFinishedId] = useState(null);
  const [more, setMore] = useState(false);
  const [starting, setStarting] = useState(false);
  const startLock = useRef(false);
  const paper = usePaper();

  const view = replaySession(session, now);
  const picked = session?.position || null;
  const running = view.running;
  const trades = view.trades;
  const pnl = trades.reduce((sum, trade) => sum + trade.pnl, 0);
  const best = setups.length ? bestOf(setups) : null;
  const bal = Number(balance) || 0;

  const refresh = () => {
    setError("");
    loadSetups(balance).then(setSetups).catch((err) => setError(err.message));
  };

  useEffect(() => {
    refresh();
    fetchBotHistory().then((items) => setHistory(items)).catch(() => setHistory([]));
    fetchActiveBotSession().then(setServerActive).catch(() => setServerActive(null));
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const onShow = () => setNow(Date.now());
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);

  useEffect(() => {
    refresh();
  }, [balance]);

  useEffect(() => {
    if (!picked || running || !trades.length || finishedId === picked.openedAt) return;
    setFinishedId(picked.openedAt);
    const entry = {
      id: picked.openedAt,
      symbol: picked.symbol,
      side: picked.side,
      leverage: picked.leverage,
      margin: picked.margin,
      pnl,
      trades: trades.length,
      closedAt: Date.now(),
    };
    saveHistoryEntry(entry);
    (async () => {
      try {
        await onFinish?.(picked.sessionId || picked.openedAt, pnl, picked.margin, {
          symbol: picked.symbol,
          side: picked.side,
          leverage: picked.leverage,
          trades: trades.length,
        });
        setHistory(await fetchBotHistory());
        setServerActive(null);
      } catch {
        /* ошибка уже показана на главной */
      }
    })();
    clearSession();
  }, [picked, running, trades.length, finishedId, onFinish, pnl]);

  const start = async (setup) => {
    if (starting || running || startLock.current) return;
    const need = Number(setup.margin) || 0;
    if (bal < need) {
      setError(`Недостаточно средств: нужно ${need.toFixed(2)} USDT, доступно ${bal.toFixed(2)} USDT`);
      return;
    }
    if (serverActive && serverActive.sessionId !== setup.id && !running) {
      setError(
        `Уже активна сессия бота (маржа ${serverActive.margin} USDT). Дождитесь завершения или откройте вкладку «История».`,
      );
      return;
    }
    startLock.current = true;
    setStarting(true);
    setError("");
    const position = openFromSetup(setup);
    position.sessionId = setup.id;
    position.endsAt = position.openedAt + setup.minutes * 60 * 1000;
    try {
      await onStart?.(setup.margin, setup.id);
      setServerActive({ sessionId: setup.id, margin: String(setup.margin) });
    } catch (e) {
      if (e.code === "active_session" || e.status === 409) {
        setError(e.message || "Уже есть активная сессия бота");
        fetchActiveBotSession().then(setServerActive).catch(() => {});
      } else if (e.status === 409 || e.message?.includes("Недостаточно")) {
        setError(e.message);
      } else {
        setError(e.message || "Не удалось запустить сетап");
      }
      startLock.current = false;
      setStarting(false);
      return;
    }
    const next = { position };
    saveSession(next);
    setSession(next);
    setNow(Date.now());
    setTab("history");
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

  const past = history;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink text-slate-100">
      <header className="flex items-center gap-3 px-4 pb-3 pt-4">
        <button type="button" onClick={onClose} className="text-lg text-slate-300" aria-label="Назад">‹</button>
        <h1 className="flex-1 text-lg font-semibold">Торговый бот</h1>
        <span className="rounded-full border border-line px-2.5 py-1 text-[11px] text-slate-300">{running ? `ещё ${formatDuration(view.left)}` : "остановлен"}</span>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
        <div className="grid grid-cols-3 rounded-2xl border border-line p-1 text-xs">
          {[["setups", "Сетапы"], ["history", "История"], ["stats", "Статистика"]].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-xl py-2 ${tab === id ? "bg-card text-white" : "text-slate-500"}`}>{label}</button>
          ))}
        </div>

        <p className="text-center text-[11px] text-slate-500">
          Доступно: <span className="font-semibold text-slate-300">{bal.toFixed(2)} USDT</span>
        </p>
        {serverActive && !running && (
          <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
            На счёте зарезервирована маржа сессии бота ({serverActive.margin} USDT). Если сетап не отображается в истории — обновите экран или дождитесь окончания таймера.
          </p>
        )}
          {tab === "setups" && (
          <>
            <button type="button" disabled={!best || running || starting} onClick={() => start(best)} className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white disabled:opacity-60">{starting ? "Запуск…" : "Авто-выбор лучшего сетапа"}</button>
            {error && <p className="text-sm text-down">{error}</p>}
            {!setups.length && !error && <p className="wu-card px-4 py-6 text-center text-sm text-slate-500">Сетапы загружаются</p>}
            {setups.map((setup) => (
              <button key={setup.id} type="button" disabled={running || starting} onClick={() => start(setup)} className="wu-card w-full px-4 py-3 text-left disabled:opacity-60">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{setup.symbol}{best?.id === setup.id ? " · лучший" : ""}</span>
                  <span className="text-[11px] text-accent-soft">{setup.kind} · {setup.leverage}x</span>
                </div>
                <p className="mt-1 text-[12px] text-slate-400">Сетап на {formatDuration(setup.minutes * 60)} · {setup.side} · маржа {setup.margin} USDT</p>
                <p className="mt-1 text-[11px] text-slate-500">цена {priceText(setup.price)} · 24ч {setup.change.toFixed(2)}% · {setup.source}</p>
              </button>
            ))}
            <button type="button" onClick={refresh} className="w-full text-center text-xs text-slate-500">Обновить сетапы</button>
          </>
        )}

        {tab === "history" && (
          <>
            {picked && (
              <section className="wu-card px-4 py-4 text-sm">
                <div className="flex items-center justify-between"><h2 className="font-semibold">{picked.symbol}</h2><span>{picked.side} · {picked.leverage}x</span></div>
                <p className="mt-2 text-slate-400">Маржа {picked.margin} USDT из баланса {balance} USDT · {picked.source}</p>
                <p className="mt-1 text-[12px] text-slate-500">ТВХ {priceText(picked.entry)} · ТП {priceText(picked.tp)} · СЛ {priceText(picked.sl)}</p>
                <p className="mt-1 text-[12px] text-slate-500">{running ? "Сессия идёт, даже если закрыть приложение" : "Сессия завершена"}</p>
                {running && <button type="button" onClick={stop} className="mt-3 w-full rounded-2xl border border-line py-2.5 text-sm">Остановить</button>}
              </section>
            )}
            {trades.length === 0 && past.length === 0 && <p className="wu-card px-4 py-6 text-center text-sm text-slate-500">Закрытий пока нет</p>}
            {trades.map((trade) => (
              <article key={trade.id} className="wu-card px-4 py-3 text-[12px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{trade.symbol} · {trade.side} {trade.leverage}x</span>
                  <span className={trade.pnl >= 0 ? "font-semibold text-up" : "font-semibold text-down"}>{signed(trade.pnl)} USDT</span>
                </div>
                <p className="mt-1 text-slate-400">{trade.reason} · маржа {trade.margin} USDT · {trade.source}</p>
                <p className="mt-1 text-slate-500">ТВХ {trade.entry} · ТП {trade.tp} · СЛ {trade.sl} · выход {trade.exit}</p>
                <button
                  type="button"
                  onClick={() => openTradePng({
                    id: trade.id,
                    symbol: trade.symbol,
                    side: trade.side,
                    leverage: trade.leverage,
                    entry: trade.entry,
                    exit: trade.exit,
                    pnl: trade.pnl,
                    margin: trade.margin,
                    pct: trade.margin ? (trade.pnl / trade.margin) * 100 : 0,
                    time: new Date(trade.closedAt || Date.now()).toISOString().slice(0, 16).replace("T", " "),
                  })}
                  className="mt-2 text-[11px] font-semibold text-accent-soft"
                >
                  PNG
                </button>
              </article>
            ))}
            {past.length > 0 && (
              <>
                <p className="px-1 pt-2 text-[11px] uppercase tracking-wide text-slate-500">Прошлые сессии</p>
                {past.map((s) => (
                  <article key={s.id} className="wu-card px-4 py-3 text-[12px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{s.symbol} · {s.side} {s.leverage}x</span>
                      <span className={s.pnl >= 0 ? "font-semibold text-up" : "font-semibold text-down"}>{signed(s.pnl)} USDT</span>
                    </div>
                    <p className="mt-1 text-slate-400">маржа {s.margin} USDT · сделок {s.trades}</p>
                    <p className="mt-1 text-slate-500">{new Date(s.closedAt).toLocaleString("ru-RU")}</p>
                  </article>
                ))}
              </>
            )}
          </>
        )}

        {tab === "stats" && (
          <section className="wu-card px-4 py-4 text-sm">
            <h2 className="font-semibold">Статистика</h2>
            <p className="mt-3 text-slate-400">Сделок сейчас {trades.length}</p>
            <p className="mt-1 text-slate-400">Прошлых сессий {past.length}</p>
            <p className="mt-1">Итог сессии {signed(pnl)} USDT</p>
          </section>
        )}
      </div>
      {intro && <BotIntro onClose={() => { localStorage.setItem(SEEN_KEY, "1"); setIntro(false); }} onMore={() => setMore(true)} />}
      <BotLegend open={more} onClose={() => setMore(false)} />
    </div>
  );
}
