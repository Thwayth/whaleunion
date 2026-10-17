import { memo, useEffect, useMemo, useRef, useState } from "react";
import { TIMEFRAMES, demoOrderBook, fmtPrice } from "../../data/markets";
import { tone } from "../../lib/format";
import { useMexcKlines } from "../../hooks/useMexcKlines";
import CandleChart from "../CandleChart";
import FeedStatusBadge from "./FeedStatusBadge";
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
      {live ? (
        <p className="mb-1 text-[10px] font-semibold text-up">Стакан MEXC · live</p>
      ) : (
        <p className="mb-1 text-[10px] text-amber-400">Стакан · демо (нет MEXC)</p>
      )}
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
        Свечи и last — MEXC REST (~4 с). Исполнение ордеров — paper ledger USDT.
      </p>
    </div>
  );
}

/** График изолирован от стакана и формы — только pairKey + snapshot + levels. */
export const MarketChartPanel = memo(function MarketChartPanel({
  pairKey,
  pairSnapshot,
  isFutures,
  levels,
  onLastPrice,
  liveMark,
}) {
  const [tf, setTf] = useState("15m");
  const kind = isFutures ? "futures" : "spot";
  const liveMarkRef = useRef(liveMark);
  liveMarkRef.current = liveMark;
  const { candles, status: feedStatus, lastClose, loadOlder, historyLoading, hasMoreHistory, showEmpty } = useMexcKlines(
    pairKey,
    tf,
    kind,
    pairSnapshot,
    liveMarkRef,
  );

  useEffect(() => {
    if (lastClose != null && onLastPrice) onLastPrice(lastClose);
  }, [lastClose, onLastPrice]);

  const seriesKey = `${pairKey}:${tf}`;

  return (
    <>
      <div className="flex items-center justify-end px-3 pt-1.5">
        <FeedStatusBadge status={feedStatus} />
      </div>
      <div className="flex gap-1 px-3 pt-1">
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
      {showEmpty ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-1 py-12 text-xs text-slate-500">
          <FeedStatusBadge status={feedStatus} />
          <span>{feedStatus === "loading" ? "Загрузка свечей…" : "Нет данных графика"}</span>
        </div>
      ) : (
        <CandleChart
          candles={candles}
          tfId={tf}
          levels={levels}
          height={260}
          seriesKey={seriesKey}
          loadOlder={loadOlder}
          historyLoading={historyLoading}
          hasMoreHistory={hasMoreHistory}
        />
      )}
    </>
  );
}, (a, b) =>
  a.pairKey === b.pairKey &&
  a.pairSnapshot === b.pairSnapshot &&
  a.levels === b.levels &&
  a.isFutures === b.isFutures &&
  a.onLastPrice === b.onLastPrice);

function MarketCenter({ pair, pairKey, pairSnapshot, isFutures, levels, depth, depthLive, onLastPrice, liveMark }) {
  const [centerTab, setCenterTab] = useState("chart");

  return (
    <section className="bg-[#0B0E11]">
      <div className="flex items-center justify-between gap-2 border-b border-line/30 px-3 py-2">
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
      <div className={centerTab === "chart" ? "" : "hidden"} aria-hidden={centerTab !== "chart"}>
        <MarketChartPanel
          pairKey={pairKey}
          pairSnapshot={pairSnapshot}
          isFutures={isFutures}
          levels={levels}
          onLastPrice={onLastPrice}
          liveMark={liveMark}
        />
      </div>
      {centerTab === "depth" && <DepthPanel pair={pair} depth={depth} live={depthLive} />}
      {centerTab === "info" && <InfoPanel pair={pair} isFutures={isFutures} />}
    </section>
  );
}

export default memo(MarketCenter);
