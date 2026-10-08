import { useMemo, useState } from "react";
import { TIMEFRAMES, demoCandles, demoOrderBook, fmtPrice } from "../data/markets";
import { pct, tone } from "../lib/format";
import { haptic } from "../lib/telegram";
import CandleChart from "./CandleChart";
import { IconChevron } from "./Icons";
import { DemoBadge, Segmented } from "./ui";

/** Компактный стакан: продажи сверху, покупки снизу, полосы глубины. */
function OrderBook({ pair }) {
  const book = useMemo(() => demoOrderBook(pair), [pair]);
  const maxSize = Math.max(...book.asks.map((a) => a.size), ...book.bids.map((b) => b.size));
  const sizeFmt = (s) => s.toLocaleString("ru-RU", { maximumFractionDigits: 3 });

  const Level = ({ l, side }) => (
    <div className="relative flex items-center justify-between px-2 py-[3px] text-[11px]">
      <span
        className={`absolute inset-y-0 right-0 rounded-sm ${side === "ask" ? "bg-down/10" : "bg-up/10"}`}
        style={{ width: `${(l.size / maxSize) * 100}%` }}
      />
      <span className={`relative font-medium ${side === "ask" ? "text-down" : "text-up"}`}>{fmtPrice(l.price)}</span>
      <span className="relative text-slate-400">{sizeFmt(l.size)}</span>
    </div>
  );

  return (
    <div className="mt-4">
      <div className="flex justify-between px-2 pb-1 text-[10px] uppercase tracking-wider text-slate-600">
        <span>Цена, USDT</span>
        <span>Объём, {pair.contractBase}</span>
      </div>
      {book.asks.map((l, i) => (
        <Level key={`a${i}`} l={l} side="ask" />
      ))}
      <div className={`my-1 px-2 py-1.5 text-center text-sm font-bold ${tone(pair.change)}`}>{fmtPrice(pair.price)}</div>
      {book.bids.map((l, i) => (
        <Level key={`b${i}`} l={l} side="bid" />
      ))}
    </div>
  );
}

/** Рыночная карточка: пара, цена, график свечей или стакан. */
export default function MarketCard({ pair, onOpenPicker, exchange }) {
  const [tf, setTf] = useState("1h");
  const [view, setView] = useState("chart");
  const candles = useMemo(() => demoCandles(pair, tf), [pair, tf]);

  return (
    <section className="wu-card p-4 animate-fade-up">
      <div className="flex items-start justify-between gap-3">
        {/* Выбор пары */}
        <button
          type="button"
          onClick={() => {
            haptic("light");
            onOpenPicker();
          }}
          className="group -m-1.5 min-w-0 rounded-xl p-1.5 text-left transition hover:bg-white/[0.03] active:scale-[0.98]"
        >
          <div className="flex items-center gap-1.5">
            <span className="text-[17px] font-semibold text-white">
              {pair.contractBase}/USDT
            </span>
            <IconChevron size={16} className="rotate-90 text-slate-500 transition group-hover:text-accent-soft" />
          </div>
          <div className="text-[11px] text-slate-500">
            {pair.kind === "futures" ? "Бессрочный контракт" : "Спот"} · {pair.name}
          </div>
        </button>

        <div className="shrink-0 text-right">
          <div className="text-[19px] font-bold leading-tight tracking-tight text-white">{fmtPrice(pair.price)}</div>
          <div className={`text-xs font-semibold ${tone(pair.change)}`}>{pct(pair.change)} · 24 ч</div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <div className="flex-1">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { id: "chart", label: "График" },
              { id: "book", label: "Стакан" },
            ]}
          />
        </div>
        <DemoBadge>Демо-цены</DemoBadge>
      </div>

      {view === "chart" ? (
        <>
          <div className="mt-3 flex gap-1">
            {TIMEFRAMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTf(t.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  tf === t.id ? "bg-accent/15 text-accent-soft" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="mt-1">
            <CandleChart candles={candles} tfId={tf} />
          </div>
        </>
      ) : (
        <OrderBook pair={pair} />
      )}

      <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
        {exchange
          ? `После проверки ключа график и стакан будут браться с ${exchange.name}. Сейчас показаны демо-данные.`
          : "Демо-данные для примера интерфейса. После подключения биржи график и стакан будут браться с неё."}
      </p>
    </section>
  );
}
