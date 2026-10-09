import { useEffect, useMemo, useState } from "react";
import { planDay, riskPlan, sessionStats } from "../lib/simSession";
import { signed } from "../lib/format";
import { BotIntro } from "./BotLegend";
import BotLegend from "./BotLegend";

const SEEN_KEY = "wu-bot-intro-seen";

function money(value) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value);
}

export default function BotScreen({ balance = 0, onClose, onFinish }) {
  const risk = useMemo(() => riskPlan(balance), [balance]);
  const [tab, setTab] = useState("stats");
  const [running, setRunning] = useState(false);
  const [shown, setShown] = useState(0);
  const [plan, setPlan] = useState(null);
  const [intro, setIntro] = useState(() => localStorage.getItem(SEEN_KEY) !== "1");
  const [more, setMore] = useState(false);
  const trades = plan ? plan.trades.slice(0, shown) : [];
  const stats = sessionStats(trades, balance);
  const done = plan && shown >= plan.trades.length;

  useEffect(() => {
    if (!running || done) return undefined;
    const timer = setTimeout(() => setShown((count) => count + 1), 700);
    return () => clearTimeout(timer);
  }, [running, shown, done]);

  useEffect(() => {
    if (done && running) onFinish?.(plan.target);
  }, [done, running, onFinish, plan]);

  const start = () => {
    setPlan(planDay(balance));
    setShown(0);
    setRunning(true);
    setTab("history");
  };

  const closeIntro = () => {
    localStorage.setItem(SEEN_KEY, "1");
    setIntro(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink text-slate-100">
      <header className="flex items-center gap-3 px-4 pb-3 pt-4">
        <button type="button" onClick={onClose} className="text-lg text-slate-300" aria-label="Назад">‹</button>
        <h1 className="flex-1 text-lg font-semibold">Бот</h1>
        <span className="rounded-full border border-line px-2.5 py-1 text-[11px] text-slate-300">{running && !done ? "Работает" : "Остановлен"}</span>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
        <button type="button" disabled={running && !done} onClick={start} className="w-full rounded-2xl bg-accent py-3.5 text-sm font-semibold text-white disabled:opacity-60">Запустить</button>
        <button type="button" onClick={() => setRunning(false)} className="w-full rounded-2xl border border-line py-3 text-sm text-slate-300">Остановить</button>

        <div className="grid grid-cols-2 rounded-2xl border border-line p-1 text-sm">
          {[["history", "История"], ["stats", "Статистика"]].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-xl py-2 ${tab === id ? "bg-card text-white" : "text-slate-500"}`}>{label}</button>
          ))}
        </div>

        <section className="wu-card px-4 py-4">
          <h2 className="text-sm font-semibold">Перед запуском</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-[11px] text-slate-500">риск на сделку</dt><dd>1,0%</dd></div>
            <div><dt className="text-[11px] text-slate-500">дневной лимит</dt><dd>6%</dd></div>
            <div><dt className="text-[11px] text-slate-500">размер позиции</dt><dd>{money(risk.position)} USDT</dd></div>
            <div><dt className="text-[11px] text-slate-500">стоп</dt><dd>0,8%</dd></div>
            <div><dt className="text-[11px] text-slate-500">позиций</dt><dd>0 из 3</dd></div>
            <div><dt className="text-[11px] text-slate-500">свободный остаток</dt><dd>{money(risk.free)} USDT</dd></div>
          </dl>
        </section>

        {tab === "stats" ? (
          <section className="wu-card px-4 py-4 text-sm">
            <h2 className="font-semibold">Статистика сессии</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <div><dt className="text-[11px] text-slate-500">winrate</dt><dd>{stats.winrate == null ? "—" : `${stats.winrate}%`}</dd></div>
              <div><dt className="text-[11px] text-slate-500">профит-фактор</dt><dd>{stats.factor ?? "—"}</dd></div>
              <div><dt className="text-[11px] text-slate-500">средняя сделка</dt><dd>{signed(stats.avgTrade)} USDT</dd></div>
              <div><dt className="text-[11px] text-slate-500">просадка</dt><dd>{String(stats.drawdownPct).replace(".", ",")}%</dd></div>
              <div><dt className="text-[11px] text-slate-500">сделок</dt><dd>{stats.count}</dd></div>
              <div><dt className="text-[11px] text-slate-500">итог</dt><dd>{signed(stats.pnl)} USDT</dd></div>
            </dl>
          </section>
        ) : (
          <section className="space-y-2">
            {trades.length === 0 && <p className="wu-card px-4 py-6 text-center text-sm text-slate-500">Нет закрытых сделок</p>}
            {trades.map((trade) => (
              <article key={trade.id} className="wu-card flex items-center justify-between px-4 py-3">
                <div>
                  <div className="text-sm font-semibold">{trade.symbol}</div>
                  <div className="text-[11px] text-slate-500">{trade.side} · {trade.leverage}x</div>
                </div>
                <div className={trade.pnl >= 0 ? "text-sm font-semibold text-up" : "text-sm font-semibold text-down"}>{signed(trade.pnl)} USDT</div>
              </article>
            ))}
          </section>
        )}
      </div>
      {intro && <BotIntro onClose={closeIntro} onMore={() => setMore(true)} />}
      <BotLegend open={more} onClose={() => setMore(false)} />
    </div>
  );
}
