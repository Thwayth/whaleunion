import { useMemo } from "react";
import { demoOrderBook, fmtPrice } from "../../data/markets";

/** Компактный стакан для колонки справа от графика (этап 1 — синтетика от mark). */
export default function CompactOrderBook({ pair, levels = 7 }) {
  const book = useMemo(() => demoOrderBook(pair, levels), [pair, levels]);
  const maxSize = Math.max(...book.asks.map((a) => a.size), ...book.bids.map((b) => b.size), 1);

  const line = (l, side) => (
    <div key={`${side}-${l.price}`} className="relative flex justify-between py-px text-[9px] tabular-nums">
      <span
        className={`absolute inset-y-0 right-0 ${side === "ask" ? "bg-down/12" : "bg-up/12"}`}
        style={{ width: `${(l.size / maxSize) * 100}%` }}
      />
      <span className={`relative ${side === "ask" ? "text-down" : "text-up"}`}>{fmtPrice(l.price)}</span>
      <span className="relative text-slate-500">{l.size.toFixed(2)}</span>
    </div>
  );

  return (
    <div className="rounded-lg border border-line/40 bg-[#0B0E11]/80 p-1.5">
      <div className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-slate-500">Стакан</div>
      {book.asks.slice(-levels).map((l) => line(l, "ask"))}
      <div className="my-0.5 text-center text-[10px] font-bold tabular-nums text-white">{fmtPrice(pair.price)}</div>
      {book.bids.slice(0, levels).map((l) => line(l, "bid"))}
    </div>
  );
}
