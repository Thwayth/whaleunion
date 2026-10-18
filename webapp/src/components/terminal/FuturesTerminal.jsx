import { useCallback, useEffect, useMemo, useState } from "react";
import { initTelegram } from "../../lib/telegram";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";
import { useMexcBook } from "../../hooks/useMexcBook";
import { useChartPair } from "../../lib/chartPair";
import { money } from "../../lib/format";
import InstrumentBar from "./InstrumentBar";
import MarketCenter from "./MarketCenter";
import CompactOrderBook from "./CompactOrderBook";
import TradesTape from "./TradesTape";
import FuturesOrderPanel from "./FuturesOrderPanel";
import BottomDock from "./BottomDock";
import { usePaper } from "../../paper/PaperContext";
import { setLiveMark } from "../../lib/liveMarks";

function FuturesBalanceStrip() {
  const bal = Number(usePaper().holdings?.USDT) || 0;
  return (
    <div
      className="border-b px-3 py-1.5 text-center text-[10px] tabular-nums"
      style={{ ...terminalBorderStyle, borderBottomWidth: 1, color: TERMINAL.muted }}
    >
      Доступно для фьючерсов:{" "}
      <span className="font-semibold" style={{ color: TERMINAL.text }}>
        {money(bal)} USDT
      </span>
      <span className="mx-1.5" style={{ color: TERMINAL.borderSolid }}>
        ·
      </span>
      <span style={{ color: TERMINAL.dim }}>единый USDT-счёт (paper)</span>
      {bal < 0.01 ? (
        <span className="mt-0.5 block text-[9px] text-amber-400/90">Недостаточно USDT — пополните счёт в кошельке</span>
      ) : null}
    </div>
  );
}

/** Bybit Pro–раскладка (mobile-first): шапка → график → стакан+лента | ордер → dock позиций. */
export default function FuturesTerminal({ pair, positions, onOpenPicker, notify }) {
  const { depth, trades, live: bookLive, mark: bookMark } = useMexcBook(pair?.base ? pair : null, "futures");
  const { pairKey, snapshot } = useChartPair(pair, "futures");
  const openPositions = positions || [];
  const [lastPrice, setLastPrice] = useState(null);
  const [bookPick, setBookPick] = useState(null);

  const pairLive = useMemo(() => {
    if (!pair) return pair;
    const px = bookMark ?? lastPrice ?? pair.price;
    if (Math.abs(pair.price - px) / pair.price < 0.0000001) return pair;
    return { ...pair, price: px };
  }, [pair, lastPrice, bookMark]);

  const onLastPrice = useCallback((p) => {
    if (p > 0) setLastPrice(p);
  }, []);

  useEffect(() => {
    initTelegram();
  }, []);

  useEffect(() => {
    if (bookMark > 0) setLastPrice(bookMark);
  }, [bookMark]);

  useEffect(() => {
    const px = bookMark ?? lastPrice ?? pair?.price;
    if (pair?.base && px > 0) setLiveMark(pair.base, px);
  }, [pair?.base, bookMark, lastPrice, pair?.price]);

  const levels = useMemo(() => {
    const pos = openPositions.find((p) => p.symbol === pair.symbol || p.contractBase === pair.contractBase);
    if (!pos) return [];
    return [
      { price: Number(pos.entry), label: "Вход", color: "#60A5FA" },
      pos.tp ? { price: Number(pos.tp), label: "TP", color: "#22C55E" } : null,
      pos.sl ? { price: Number(pos.sl), label: "SL", color: "#EF4444" } : null,
    ].filter(Boolean);
  }, [openPositions, pair?.symbol, pair?.contractBase]);

  if (!pair?.base) return null;

  return (
    <div
      className="-mx-4 flex flex-col overscroll-contain"
      style={{ background: TERMINAL.bg, color: TERMINAL.text, touchAction: "pan-y" }}
    >
      <InstrumentBar
        pair={pair}
        isFutures
        onOpenPicker={onOpenPicker}
        lastPrice={lastPrice ?? bookMark ?? pair.price}
        markPrice={bookMark ?? pair.markPrice ?? pair.price}
      />
      <FuturesBalanceStrip />

      <section className="border-b" style={{ ...terminalBorderStyle, borderBottomWidth: 1 }}>
        <MarketCenter
          pair={pairLive}
          pairKey={pairKey}
          pairSnapshot={snapshot}
          isFutures
          levels={levels}
          onLastPrice={onLastPrice}
          liveMark={bookMark}
          depth={depth}
          depthLive={bookLive}
        />
      </section>

      <section
        className="grid min-h-[220px] grid-cols-12 gap-2 border-b px-2 py-2"
        style={{ ...terminalBorderStyle, borderBottomWidth: 1, background: TERMINAL.bg }}
      >
        <div className="col-span-5 flex min-w-0 flex-col gap-1.5">
          <CompactOrderBook
            pair={pairLive}
            depth={depth}
            live={bookLive}
            levels={12}
            onPickPrice={(pick) => {
              setBookPick({ ...pick, at: Date.now() });
              notify?.(`Limit ${pick.side === "long" ? "Long" : "Short"} @ ${pick.price}`);
            }}
          />
          <TradesTape pair={pairLive} trades={trades} live={bookLive} />
        </div>
        <div className="col-span-7 min-w-0">
          <FuturesOrderPanel pair={pairLive} notify={notify} bookPick={bookPick} />
        </div>
      </section>

      <BottomDock notify={notify} filterSymbol={null} />
    </div>
  );
}
