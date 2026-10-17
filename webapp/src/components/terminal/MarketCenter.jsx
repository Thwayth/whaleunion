import { useMemo, useState } from "react";
import { TIMEFRAMES, demoCandles, demoOrderBook, fmtPrice } from "../../data/markets";
import { pct, tone } from "../../lib/format";
import CandleChart from "../CandleChart";
import { Segmented } from "../ui";

function DepthPanel({ pair, depth, live }) {
  const book = useMemo(() => {
    if (depth?.asks?.length || depth?.bids?.length) {
      return {
        asks: [...depth.asks].sort((a, b) => b.price - a.price),
        bids: [...depth.bids].sort((a, b) => b.price - a.price),
      };
    }
    return demoOrderBook(pair, 12);
  }, [depth, pair]);
  const maxSize = Math.max(...book.asks.map((a) => a.size), ...book.bids.map((b) => b.size), 1);
  const Row = ({ l, side }) => (
    <div className="relative grid grid-cols-2 gap-2 py-[2px] text-[10px] tabular-nums">
      <span
        className={`absolute inset-y-0 ${side === "ask" ? "right-0 bg-down/10" : "left-0 bg-up/10"}`}
        style={{ width: `${(l.size / maxSize) * 100}%` }}
      />
      <span className={`relative ${side === "ask" ? "text-down" : "text-up"}`}>{fmtPrice(l.price)}</span>
      <span className="relative text-right text-slate-400">{l.size.toFixed(3)}</span>
    </div>
  );
  return (
    <div className="px-3 py-2">
      {live && <p className="mb-1 text-[10px] font-semibold text-up">Стакан MEXC · live</p>}
      <div className="grid grid-cols-2 gap-4 text-[10px] uppercase text-slate-600">
        <span>Цена</span>
        <span className="text-right">Объём</span>
      </div>
      {book.asks.map((l, i) => (
        <Row key={`a${i}`} l={l} side="ask" />
      ))}
      <div className={`my-1 text-center text-sm font-bold tabular-nums ${tone(pair.change)}`}>{fmtPrice(pair.price)}</div>
      {book.bids.map((l, i) => (
        <Row key={`b${i}`} l={l} side="bid" />
      ))}
    </div>
  );
}

function InfoPanel({ pair, isFutures }) {
  return (
    <div className="space-y-2 px-3 py-3 text-xs text-slate-400">
      <p>
        <span className="text-slate-500">Контракт:</span> {pair.symbol}
      </p>
      <p>
        <span className="text-slate-500">Макс. плечо:</span> {pair.maxLeverage}×
      </p>
      <p>
        <span className="text-slate-500">Шаг кол-ва:</span> {pair.step}
      </p>
      {isFutures && (
        <p>
          <span className="text-slate-500">Funding:</span> {(Number(pair.fundingRate || 0) * 100).toFixed(4)}% / 8ч
        </p>
      )}
      <p className="text-[11px] leading-relaxed text-slate-500">
        Котировки и пул инструментов — MEXC. Исполнение ордеров на вашем USDT-счёте (ledger).
      </p>
    </div>
  );
}

export default function MarketCenter({ pair, isFutures, levels, onPickPrice, depth, depthLive }) {
  const [centerTab, setCenterTab] = useState("chart");
  const [tf, setTf] = useState("15m");
  const candles = useMemo(() => demoCandles(pair, tf), [pair, tf]);

  return (
    <section className="bg-[#0B0E11]">
      <div className="border-b border-line/30 px-3 py-2">
        <Segmented
          size="sm"
          value={centerTab}
          onChange={setCenterTab}
          options={[
            { id: "chart", label: "График" },
            { id: "depth", label: "Глубина" },
            { id: "info", label: "Инфо" },
          ]}
        />
      </div>
      {centerTab === "chart" && (
        <>
          <div className="flex gap-1 px-3 pt-2">
            {TIMEFRAMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTf(t.id)}
                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                  tf === t.id ? "bg-accent/20 text-accent-soft" : "text-slate-500"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <CandleChart candles={candles} tfId={tf} levels={levels} onPickPrice={onPickPrice} height={260} />
        </>
      )}
      {centerTab === "depth" && <DepthPanel pair={pair} depth={depth} live={depthLive} />}
      {centerTab === "info" && <InfoPanel pair={pair} isFutures={isFutures} />}
    </section>
  );
}
