import { useMexcBook } from "../../hooks/useMexcBook";
import { usePaper } from "../../paper/PaperContext";
import { money } from "../../lib/format";
import InstrumentBar from "./InstrumentBar";
import MarketCenter from "./MarketCenter";
import CompactOrderBook from "./CompactOrderBook";
import TradesTape from "./TradesTape";
import FuturesOrderPanel from "./FuturesOrderPanel";
import BottomDock from "./BottomDock";

/** Bybit Pro–раскладка (mobile-first): шапка → график → стакан+лента | ордер → dock позиций. */
export default function FuturesTerminal({ pair, positions, onOpenPicker, onPickPrice, chartPrice, notify }) {
  const { depth, trades, live: bookLive } = useMexcBook(pair, "futures");
  const paper = usePaper();
  const bal = Number(paper.holdings?.USDT) || 0;
  const openPositions = positions || [];

  const levels = (() => {
    const pos = openPositions.find((p) => p.symbol === pair.symbol || p.contractBase === pair.contractBase);
    if (!pos) return [];
    return [
      { price: Number(pos.entry), label: "Вход", color: "#60A5FA" },
      pos.tp ? { price: Number(pos.tp), label: "TP", color: "#22C55E" } : null,
      pos.sl ? { price: Number(pos.sl), label: "SL", color: "#EF4444" } : null,
    ].filter(Boolean);
  })();

  return (
    <div className="-mx-4 flex flex-col bg-[#0B0E11] text-slate-100">
      <InstrumentBar pair={pair} isFutures onOpenPicker={onOpenPicker} />

      <div className="border-b border-line/30 px-3 py-1.5 text-center text-[10px] tabular-nums text-slate-500">
        Баланс счёта: <span className="font-semibold text-slate-200">{money(bal)} USDT</span>
      </div>

      <section className="border-b border-line/40">
        <MarketCenter
          pair={pair}
          isFutures
          levels={levels}
          onPickPrice={onPickPrice}
          depth={depth}
          depthLive={bookLive}
        />
      </section>

      <section className="grid grid-cols-12 gap-2 border-b border-line/40 px-2 py-2">
        <div className="col-span-5 flex min-w-0 flex-col gap-1.5">
          <CompactOrderBook pair={pair} depth={depth} live={bookLive} levels={10} />
          <TradesTape pair={pair} trades={trades} live={bookLive} />
        </div>
        <div className="col-span-7 min-w-0">
          <FuturesOrderPanel pair={pair} notify={notify} chartPrice={chartPrice} />
        </div>
      </section>

      <BottomDock notify={notify} filterSymbol={null} />
    </div>
  );
}
