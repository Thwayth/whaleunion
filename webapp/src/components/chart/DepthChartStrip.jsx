import { useMemo } from "react";
import { demoOrderBook, fmtPrice } from "../../data/markets";
import { TERMINAL } from "../terminal/terminalTheme";

/** Компактный depth-profile (как полоска у Binance). */
export default function DepthChartStrip({ pair, depth, height = 56 }) {
  const { bids, asks, mid } = useMemo(() => {
    if (depth?.asks?.length || depth?.bids?.length) {
      const asks = [...depth.asks].sort((a, b) => a.price - b.price).slice(0, 24);
      const bids = [...depth.bids].sort((a, b) => b.price - a.price).slice(0, 24);
      const mid =
        asks.length && bids.length
          ? (asks[0].price + bids[0].price) / 2
          : pair?.price ?? 0;
      return { asks, bids, mid };
    }
    const demo = demoOrderBook(pair, 16);
    return { asks: demo.asks, bids: demo.bids, mid: pair?.price ?? 0 };
  }, [depth, pair]);

  let cumB = 0;
  const bidCum = bids.map((b) => {
    cumB += b.size;
    return { ...b, cum: cumB };
  });
  let cumA = 0;
  const askCum = asks.map((a) => {
    cumA += a.size;
    return { ...a, cum: cumA };
  });
  const maxC = Math.max(cumB, cumA, 1);

  const w = 100;
  const h = height - 8;
  const midX = w / 2;

  const bidPath = bidCum
    .map((b, i) => {
      const x = midX - (b.cum / maxC) * (midX - 2);
      const y = 4 + (i / Math.max(1, bidCum.length - 1)) * h;
      return `${i ? "L" : "M"} ${x} ${y}`;
    })
    .join(" ");
  const askPath = askCum
    .map((a, i) => {
      const x = midX + (a.cum / maxC) * (midX - 2);
      const y = 4 + (i / Math.max(1, askCum.length - 1)) * h;
      return `${i ? "L" : "M"} ${x} ${y}`;
    })
    .join(" ");

  return (
    <div className="mx-3 mb-1 rounded-md border border-line/40 bg-card/60 px-2 py-1">
      <div className="mb-0.5 flex items-center justify-between text-[8px]" style={{ color: TERMINAL.muted }}>
        <span>Depth profile</span>
        <span className="tabular-nums" style={{ color: TERMINAL.text }}>
          {fmtPrice(mid)}
        </span>
      </div>
      <svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none">
        <path d={`${bidPath} L ${midX} ${h + 4} L ${midX} 4 Z`} fill={TERMINAL.upDim} />
        <path d={`${askPath} L ${midX} ${h + 4} L ${midX} 4 Z`} fill={TERMINAL.downDim} />
        <line x1={midX} x2={midX} y1={0} y2={height} stroke={TERMINAL.borderSolid} strokeWidth={0.5} />
      </svg>
    </div>
  );
}
