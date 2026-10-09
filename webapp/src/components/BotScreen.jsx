import { useEffect, useState } from "react";
import { closeMini, formatDuration, loadSetups, openFromSetup } from "../lib/simSession";
import { signed } from "../lib/format";
import { BotIntro } from "./BotLegend";
import BotLegend from "./BotLegend";

const SEEN_KEY = "wu-bot-intro-seen";

export default function BotScreen({ balance = 0, onClose, onFinish }) {
  const [setups, setSetups] = useState([]);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState(null);
  const [left, setLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const [trades, setTrades] = useState([]);
  const [intro, setIntro] = useState(() => localStorage.getItem(SEEN_KEY) !== "1");
  const [more, setMore] = useState(false);
  const pnl = trades.reduce((sum, trade) => sum + trade.pnl, 0);

  useEffect(() => {
    loadSetups(balance).then(setSetups).catch((err) => setError(err.message));
  }, [balance]);

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      setLeft((value) => {
        if (value <= 1) {
          setRunning(false);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!running || !picked) return undefined;
    const timer = setTimeout(() => setTrades((list) => [closeMini(picked), ...list]), 8000 + Math.floor(Math.random() * 7000));
    return () => clearTimeout(timer);
  }, [running, picked, trades.length]);

  useEffect(() => {
    if (picked && !running && left === 0 && trades.length > 0) onFinish?.(pnl);
  }, [running, left, picked, trades.length, onFinish, pnl]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink text-slate-100">
      <header className="flex items-center gap-3 px-4 pb-3 pt-4">
        <button type="button" onClick={onClose} className="text-lg text-slate-300" aria-label="Назад">‹</button>
        <h1 className="flex-1 text-lg font-semibold">Бот</h1>
        <span className="rounded-full border border-line px-2.5 py-1 text-[11px] text-slate-300">
          {running ? `ещё ${formatDuration(left)}` : "источник: Binance"}
        </span>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
        <p className="rounded-2xl bg-amber-200/90 px-3.5 py-2.5 text-[12px] font-semibold text-amber-950">
          Демо: сделки смоделированы, реальной торговли нет. Цены берутся с Binance, результат каждой сделки случайный и на баланс не влияет.
        </p>
        {error && <p className="text-sm text-down">{error}</p>}
        {!picked && setups.map((setup) => (
          <button key={setup.id} type="button" onClick={() => { setPicked(openFromSetup(setup)); setLeft(setup.minutes * 60); setRunning(true); }} className="wu-card w-full px-4 py-3 text-left">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{setup.symbol}</span>
              <span className="text-[11px] text-accent-soft">{setup.kind} · {setup.leverage}x</span>
            </div>
            <p className="mt-1 text-[12px] text-slate-400">Сетап на {formatDuration(setup.minutes * 60)} · {setup.side} · маржа {setup.margin} USDT</p>
            <p className="mt-1 text-[11px] text-slate-500">цена {setup.price} · 24ч {setup.change.toFixed(2)}% · {setup.source}</p>
          </button>
        ))}
        {picked && (
          <section className="wu-card px-4 py-4 text-sm">
            <div className="flex items-center justify-between"><h2 className="font-semibold">{picked.symbol}</h2><span>{picked.side} · {picked.leverage}x</span></div>
            <p className="mt-2 text-slate-400">Маржа {picked.margin} USDT · {picked.source}</p>
            <p className="mt-1 text-[12px] text-slate-500">ТВХ {picked.entry} · ТП {picked.tp} · СЛ {picked.sl}</p>
            <button type="button" onClick={() => setRunning(false)} className="mt-3 w-full rounded-2xl border border-line py-2.5 text-sm">Остановить</button>
          </section>
        )}
        {trades.map((trade) => (
          <article key={trade.id} className="wu-card px-4 py-3 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{trade.symbol} · {trade.side} {trade.leverage}x</span>
              <span className={trade.pnl >= 0 ? "font-semibold text-up" : "font-semibold text-down"}>{signed(trade.pnl)} USDT</span>
            </div>
            <p className="mt-1 text-slate-400">{trade.reason} · маржа {trade.margin} USDT · {trade.source}</p>
            <p className="mt-1 text-slate-500">ТВХ {trade.entry} · ТП {trade.tp} · СЛ {trade.sl} · выход {trade.exit}</p>
          </article>
        ))}
      </div>
      {intro && <BotIntro onClose={() => { localStorage.setItem(SEEN_KEY, "1"); setIntro(false); }} onMore={() => setMore(true)} />}
      <BotLegend open={more} onClose={() => setMore(false)} />
    </div>
  );
}
