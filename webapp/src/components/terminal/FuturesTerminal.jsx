import { useMexcBook } from "../../hooks/useMexcBook";
import InstrumentBar from "./InstrumentBar";
import MarketCenter from "./MarketCenter";
import CompactOrderBook from "./CompactOrderBook";
import TradesTape from "./TradesTape";
import FuturesOrderPanel from "./FuturesOrderPanel";
import BottomDock from "./BottomDock";

export default function FuturesTerminal({ pair, positions, onOpenPicker, onPickPrice, chartPrice, notify }) {
  const { depth, trades, live: bookLive } = useMexcBook(pair, "futures");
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
    <div className="-mx-4 flex flex-col bg-[#0B0E11]">
      <InstrumentBar pair={pair} isFutures onOpenPicker={onOpenPicker} />
      <MarketCenter pair={pair} isFutures levels={levels} onPickPrice={onPickPrice} depth={depth} depthLive={bookLive} />
      <div className="grid grid-cols-12 gap-2 border-t border-line/40 px-2 py-2">
        <div className="col-span-5 min-w-0">
          <CompactOrderBook pair={pair} depth={depth} live={bookLive} />
          <TradesTape pair={pair} trades={trades} live={bookLive} />
        </div>
        <div className="col-span-7 min-w-0">
          <FuturesOrderPanel pair={pair} notify={notify} chartPrice={chartPrice} />
        </div>
      </div>
      <BottomDock notify={notify} filterSymbol={null} />
    </div>
  );
}
