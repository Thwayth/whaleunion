import { useMemo, useState } from "react";
import { signed, tone, tradeTime } from "../lib/format";
import { AssetIcon } from "../paper/ui";

const FILTERS = [
  { id: "all", label: "Все" },
  { id: "win", label: "Прибыль" },
  { id: "loss", label: "Убыток" },
];

const price = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("ru-RU", { maximumFractionDigits: n < 1 ? 4 : 2 });
};

function TradeRow({ t, index }) {
  const symbol = String(t.symbol || t.asset || "—");
  const long = String(t.side || "").toUpperCase() === "LONG";
  const base = symbol.replace("USDT", "");
  return (
    <li className="flex items-center gap-3 rounded-xl px-2 py-3" style={{ animationDelay: `${index * 40}ms` }}>
      <AssetIcon symbol={base} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold text-white">{symbol}</span>
          <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${long ? "bg-up/10 text-up" : "bg-down/10 text-down"}`}>{long ? "LONG" : "SHORT"} {t.leverage || ""}×</span>
        </div>
        <div className="mt-0.5 truncate text-[11px] text-slate-500">{price(t.entry)} → {price(t.exit)}</div>
      </div>
      <div className="shrink-0 text-right">
        <div className={`text-sm font-semibold ${tone(Number(t.pnl) || 0)}`}>{signed(Number(t.pnl) || 0)}</div>
        <div className="mt-0.5 text-[10px] text-slate-500">{t.closedAt ? tradeTime(t.closedAt) : ""}</div>
      </div>
    </li>
  );
}

const PAGE = 15;

/**
 * Список закрытых сделок.
 * - pageSize: сколько показывать сразу;
 * - onShowAll: если задан — вместо «Показать ещё» рисуем кнопку «Посмотреть все сделки» (переход на полный экран).
 */
export default function TradeHistory({ trades = [], emptyText = "Сделок нет", title = "Последние сделки", pageSize = PAGE, onShowAll }) {
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState(pageSize);
  const safe = Array.isArray(trades) ? trades : [];
  const list = useMemo(() => {
    if (filter === "win") return safe.filter((t) => Number(t.pnl) > 0);
    if (filter === "loss") return safe.filter((t) => Number(t.pnl) < 0);
    return safe;
  }, [safe, filter]);
  const visible = list.slice(0, shown);
  const pick = (id) => {
    setFilter(id);
    setShown(pageSize);
  };
  return (
    <section className="wu-card p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold text-white">{title}</h2>
        {safe.length > 0 && <span className="text-[11px] text-slate-500">{safe.length} сделок</span>}
      </div>
      <div className="mt-3 grid grid-cols-3 rounded-xl bg-ink p-1">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" onClick={() => pick(f.id)} className={`rounded-lg py-1.5 text-xs font-medium ${filter === f.id ? "bg-card text-white shadow" : "text-slate-500"}`}>{f.label}</button>
        ))}
      </div>
      {visible.length ? (
        <ul className="mt-2 divide-y divide-line/60">{visible.map((t, i) => <TradeRow key={t.id || i} t={t} index={Math.min(i, 20)} />)}</ul>
      ) : (
        <div className="py-10 text-center text-sm text-slate-500">{emptyText}</div>
      )}
      {list.length > shown && (onShowAll ? (
        <button
          type="button"
          onClick={onShowAll}
          className="mt-2 w-full rounded-xl bg-ink py-2.5 text-xs font-semibold text-accent-soft"
        >
          Посмотреть все сделки ({list.length})
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShown((n) => n + pageSize)}
          className="mt-2 w-full rounded-xl bg-ink py-2.5 text-xs font-medium text-slate-300"
        >
          Показать ещё ({list.length - shown})
        </button>
      ))}
    </section>
  );
}
