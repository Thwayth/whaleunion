import { memo, useMemo, useState } from "react";
import { demoOrderBook, fmtPrice } from "../../data/markets";
import { depthMark } from "../../lib/chartMath";
import { aggregateSide, bookImbalance } from "../../lib/orderBookAgg";
import { haptic } from "../../lib/telegram";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";

const STEPS = [0.1, 1, 10, 50];

function CompactOrderBook({ pair, levels = 12, depth, live, onPickPrice }) {
  const [step, setStep] = useState(1);

  const { asks, bids, mid, imb } = useMemo(() => {
    if (depth?.asks?.length || depth?.bids?.length) {
      const rawAsks = [...depth.asks].sort((a, b) => a.price - b.price);
      const rawBids = [...depth.bids].sort((a, b) => b.price - a.price);
      const asksAgg = aggregateSide(rawAsks, step, "ask").slice(0, levels);
      const bidsAgg = aggregateSide(rawBids, step, "bid").slice(0, levels);
      return {
        asks: asksAgg,
        bids: bidsAgg,
        mid: depthMark(depth) ?? pair.price,
        imb: bookImbalance(rawBids, rawAsks),
      };
    }
    const demo = demoOrderBook(pair, levels);
    return { asks: demo.asks, bids: demo.bids, mid: pair.price, imb: { buyPct: 50, sellPct: 50 } };
  }, [depth, pair, levels, step]);

  const maxSize = Math.max(...asks.map((a) => a.size), ...bids.map((b) => b.size), 1);

  const pick = (l, side) => {
    if (!onPickPrice) return;
    haptic("light");
    onPickPrice({ price: l.price, side: side === "bid" ? "long" : "short" });
  };

  const line = (l, side) => {
    const inner = (
      <>
        <span
          className="absolute inset-y-0 right-0"
          style={{
            width: `${(l.size / maxSize) * 100}%`,
            background: side === "ask" ? TERMINAL.downDim : TERMINAL.upDim,
          }}
        />
        <span className="relative" style={{ color: side === "ask" ? TERMINAL.down : TERMINAL.up }}>
          {fmtPrice(l.price)}
        </span>
        <span className="relative" style={{ color: TERMINAL.muted }}>
          {l.size.toFixed(2)}
        </span>
      </>
    );
    if (!onPickPrice) {
      return (
        <div key={`${side}-${l.price}`} className="relative flex justify-between py-[1px] text-[9px] tabular-nums">
          {inner}
        </div>
      );
    }
    return (
      <button
        key={`${side}-${l.price}`}
        type="button"
        onClick={() => pick(l, side)}
        className="relative flex w-full justify-between rounded py-[1px] text-left text-[9px] tabular-nums active:bg-white/5"
        style={{ touchAction: "manipulation" }}
      >
        {inner}
      </button>
    );
  };

  return (
    <div className="rounded-md border border-line/50 bg-card p-1.5" style={terminalBorderStyle}>
      <div className="mb-1 flex items-center justify-between gap-1">
        <span className="text-[9px] font-semibold uppercase tracking-wide" style={{ color: TERMINAL.muted }}>
          Стакан
        </span>
        <span className="flex items-center gap-1.5">
          {onPickPrice && <span className="text-[8px] text-slate-600">тап → limit</span>}
          {live && <span className="text-[8px] font-semibold text-up">LIVE</span>}
        </span>
      </div>
      <div className="mb-1 flex h-1 overflow-hidden rounded-full" style={{ background: TERMINAL.chip }}>
        <span className="bg-up/80 transition-all duration-300" style={{ width: `${imb.buyPct}%` }} />
        <span className="bg-down/80 transition-all duration-300" style={{ width: `${imb.sellPct}%` }} />
      </div>
      <div className="mb-1 flex justify-between text-[8px] tabular-nums" style={{ color: TERMINAL.muted }}>
        <span>B {imb.buyPct.toFixed(0)}%</span>
        <span>S {imb.sellPct.toFixed(0)}%</span>
      </div>
      <div className="mb-1 flex gap-0.5">
        {STEPS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(s)}
            className="flex-1 rounded py-0.5 text-[8px] font-semibold"
            style={{
              background: step === s ? TERMINAL.chip : "transparent",
              color: step === s ? TERMINAL.text : TERMINAL.muted,
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {asks.slice().reverse().map((l) => line(l, "ask"))}
      <div className="my-0.5 text-center text-[10px] font-bold tabular-nums" style={{ color: TERMINAL.text }}>
        {fmtPrice(mid)}
      </div>
      {bids.map((l) => line(l, "bid"))}
    </div>
  );
}

export default memo(
  CompactOrderBook,
  (a, b) => a.depth === b.depth && a.pair?.key === b.pair?.key && a.live === b.live && a.onPickPrice === b.onPickPrice,
);
