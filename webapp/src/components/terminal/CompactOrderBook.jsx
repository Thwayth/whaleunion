import { useMemo } from "react";
import { demoOrderBook, fmtPrice } from "../../data/markets";
import { depthMark } from "../../lib/chartMath";

/** Компактный стакан: live MEXC или fallback. */
export default function CompactOrderBook({ pair, levels = 7, depth, live }) {
  const book = useMemo(() => {
    if (depth?.asks?.length || depth?.bids?.length) {
      return {
        asks: [...depth.asks].sort((a, b) => a.price - b.price).slice(-levels),
        bids: [...depth.bids].sort((a, b) => b.price - a.price).slice(0, levels),
      };
    }
    return demoOrderBook(pair, levels);
  }, [depth, pair, levels]);

  const mid = depthMark(depth) ?? pair.price;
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
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Стакан</span>
        {live && <span className="text-[8px] font-semibold text-up">LIVE</span>}
      </div>
      {book.asks.slice(-levels).map((l) => line(l, "ask"))}
      <div className="my-0.5 text-center text-[10px] font-bold tabular-nums text-white">{fmtPrice(mid)}</div>
      {book.bids.slice(0, levels).map((l) => line(l, "bid"))}
    </div>
  );
}
