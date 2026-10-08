import { useMemo, useState } from "react";
import { signed, tone, tradeTime } from "../lib/format";

const FILTERS = [
  { id: "all", label: "Все" },
  { id: "win", label: "Прибыль" },
  { id: "loss", label: "Убыток" },
];

/** Цена без лишних нулей: 61840.5 -> "61 840,5", 0.5321 -> "0,5321" */
const price = (v) => v.toLocaleString("ru-RU", { maximumFractionDigits: v < 1 ? 4 : 2 });

function TradeRow({ t, index }) {
  const long = t.side === "LONG";
  const base = t.symbol.replace("USDT", "");

  return (
    <li
      className="flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-white/[0.03] animate-fade-up"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      {/* Монограмма монеты */}
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-ink text-[11px] font-bold text-slate-300">
        {base.slice(0, 4)}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold text-white">{t.symbol}</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
              long ? "bg-up/10 text-up" : "bg-down/10 text-down"
            }`}
          >
            {long ? "LONG" : "SHORT"} {t.leverage}×
          </span>
        </div>
        <div className="mt-0.5 truncate text-[11px] text-slate-500">
          {price(t.entry)} → {price(t.exit)}
        </div>
      </div>

      <div className="shrink-0 text-right">
        <div className={`text-sm font-semibold ${tone(t.pnl)}`}>{signed(t.pnl)}</div>
        <div className="mt-0.5 text-[10px] text-slate-500">{tradeTime(t.closedAt)}</div>
      </div>
    </li>
  );
}

/** История последних закрытых сделок с фильтром. */
export default function TradeHistory({ trades, demo, badge = "Тестовые данные", emptyText = "Сделок нет" }) {
  const [filter, setFilter] = useState("all");

  const list = useMemo(() => {
    if (filter === "win") return trades.filter((t) => t.pnl > 0);
    if (filter === "loss") return trades.filter((t) => t.pnl < 0);
    return trades;
  }, [trades, filter]);

  return (
    <section className="wu-card p-4 animate-fade-up" style={{ animationDelay: "400ms" }}>
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-white">Последние сделки</h2>
        {demo && (
          <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
            {badge}
          </span>
        )}
      </div>

      {/* Сегментированный фильтр */}
      <div className="mt-3 grid grid-cols-3 rounded-xl bg-ink p-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`rounded-lg py-1.5 text-xs font-medium transition duration-200 ${
              filter === f.id ? "bg-card text-white shadow" : "text-slate-500 hover:text-slate-300"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {list.length ? (
        <ul key={filter} className="mt-2 divide-y divide-line/60">
          {list.map((t, i) => (
            <TradeRow key={t.id} t={t} index={i} />
          ))}
        </ul>
      ) : (
        <div className="py-10 text-center text-sm text-slate-500">{emptyText}</div>
      )}
    </section>
  );
}
