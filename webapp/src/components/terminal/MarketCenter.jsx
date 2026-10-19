import { memo, useEffect, useMemo, useRef, useState } from "react";
import { TIMEFRAMES, demoOrderBook, fmtPrice } from "../../data/markets";
import { tone } from "../../lib/format";
import { useMexcKlines } from "../../hooks/useMexcKlines";
import CandleChart from "../CandleChart";
import ChartIndicatorToggles, { loadChartInd } from "../chart/ChartIndicatorToggles";
import DepthChartStrip from "../chart/DepthChartStrip";
import FeedStatusBadge from "./FeedStatusBadge";
import { Segmented } from "../ui";
import { TERMINAL, CHART_HEIGHT_VH, terminalBorderStyle } from "./terminalTheme";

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
        className="absolute inset-y-0"
        style={{
          width: `${(l.size / maxSize) * 100}%`,
          right: side === "ask" ? 0 : undefined,
          left: side === "bid" ? 0 : undefined,
          background: side === "ask" ? TERMINAL.downDim : TERMINAL.upDim,
        }}
      />
      <span className="relative" style={{ color: side === "ask" ? TERMINAL.down : TERMINAL.up }}>
        {fmtPrice(l.price)}
      </span>
      <span className="relative text-right text-slate-400">{l.size.toFixed(3)}</span>
    </div>
  );
  return (
    <div className="px-3 py-2">
      {live ? (
        <p className="mb-1 text-[10px] font-semibold text-up">Стакан · LIVE</p>
      ) : (
        <p className="mb-1 text-[10px] text-amber-400/90">Стакан · демо</p>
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

function OverviewPanel({ pair, isFutures }) {
  return (
    <div className="space-y-3 px-3 py-3 text-xs text-slate-400">
      <p className="text-sm font-semibold text-slate-200">Обзор · {pair.symbol || pair.contractBase}</p>
      <div className="grid grid-cols-2 gap-2 rounded-md border border-line/50 p-2" style={{ background: TERMINAL.panel }}>
        <div>
          <div className="text-[10px] text-slate-500">24h High</div>
          <div className="font-semibold text-slate-200">{fmtPrice(pair.high24 ?? pair.price)}</div>
        </div>
        <div>
          <div className="text-[10px] text-slate-500">24h Low</div>
          <div className="font-semibold text-slate-200">{fmtPrice(pair.low24 ?? pair.price)}</div>
        </div>
        <div>
          <div className="text-[10px] text-slate-500">Max leverage</div>
          <div className="font-semibold text-slate-200">{pair.maxLeverage}×</div>
        </div>
        <div>
          <div className="text-[10px] text-slate-500">Step</div>
          <div className="font-semibold text-slate-200">{pair.step}</div>
        </div>
      </div>
      {isFutures && (
        <p className="text-[11px] leading-relaxed text-slate-500">
          Funding {(Number(pair.fundingRate || 0) * 100).toFixed(4)}% / 8ч · расчёт в USDT.
        </p>
      )}
      <p className="text-[11px] text-slate-600">Индикаторы MA / BOLL / MACD — на вкладке «График».</p>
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
        Свечи и last обновляются в реальном времени. Ордера исполняются на вашем счёте USDT.
      </p>
    </div>
  );
}

export const MarketChartPanel = memo(function MarketChartPanel({
  pairKey,
  pairSnapshot,
  isFutures,
  levels,
  onLastPrice,
  liveMark,
  onOpenDepth,
  chartSplitDepth,
  pair,
  depth,
  depthLive,
}) {
  const [tf, setTf] = useState("15m");
  const [chartInd, setChartInd] = useState(loadChartInd);
  const kind = isFutures ? "futures" : "spot";
  const liveMarkRef = useRef(liveMark);
  liveMarkRef.current = liveMark;
  const chartH = useMemo(() => Math.max(280, Math.round((typeof window !== "undefined" ? window.innerHeight : 800) * (CHART_HEIGHT_VH / 100))), []);

  const { candles, status: feedStatus, lastClose, loadOlder, historyLoading, hasMoreHistory, showEmpty, loadingTf } =
    useMexcKlines(pairKey, tf, kind, pairSnapshot, liveMarkRef);

  useEffect(() => {
    if (lastClose != null && onLastPrice) onLastPrice(lastClose);
  }, [lastClose, onLastPrice]);

  useEffect(() => {
    if (liveMark > 0 && onLastPrice) onLastPrice(liveMark);
  }, [liveMark, onLastPrice]);

  const seriesKey = `${pairKey}:${tf}`;

  return (
    <>
      <div className="flex items-center justify-end px-3 pt-1.5">
        <FeedStatusBadge status={feedStatus} />
        {loadingTf ? (
          <span className="ml-2 text-[10px]" style={{ color: TERMINAL.muted }}>
            Обновление {tf}…
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-1 px-3 pt-1">
        {TIMEFRAMES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTf(t.id)}
            className="rounded-md px-2 py-0.5 text-[10px] font-semibold"
            style={{
              background: tf === t.id ? TERMINAL.chip : "transparent",
              color: tf === t.id ? TERMINAL.text : TERMINAL.muted,
            }}
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onOpenDepth?.()}
          className="ml-1 rounded-md px-2 py-0.5 text-[10px] font-semibold"
          style={{
            background: chartSplitDepth ? "rgba(59, 130, 246, 0.2)" : "transparent",
            color: chartSplitDepth ? TERMINAL.text : TERMINAL.muted,
            border: `1px solid ${chartSplitDepth ? TERMINAL.ma14 : "transparent"}`,
          }}
        >
          Depth
        </button>
      </div>
      <div className="px-3 pb-1.5 pt-0.5">
        <ChartIndicatorToggles ind={chartInd} onChange={setChartInd} />
      </div>
      {chartSplitDepth && pair ? (
        <>
          <DepthChartStrip pair={pair} depth={depth} />
          <div className="mx-3 mb-1 max-h-[100px] overflow-y-auto rounded-md border border-line/50 bg-card/80">
            <DepthPanel pair={pair} depth={depth} live={depthLive} />
          </div>
        </>
      ) : null}
      <div className="relative min-h-[280px]" style={{ minHeight: `${CHART_HEIGHT_VH}vh` }}>
        {showEmpty ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 py-12 text-xs text-slate-500">
            <FeedStatusBadge status={feedStatus} />
            <span>Загрузка свечей…</span>
          </div>
        ) : null}
        <div className={loadingTf ? "opacity-80 transition-opacity" : ""}>
          <CandleChart
            candles={candles}
            tfId={tf}
            levels={levels}
            height={chartH}
            seriesKey={seriesKey}
            resetKey={pairKey}
            loadOlder={loadOlder}
            historyLoading={historyLoading}
            hasMoreHistory={hasMoreHistory}
            livePrice={liveMark > 0 ? liveMark : lastClose > 0 ? lastClose : undefined}
            markPrice={liveMark > 0 ? liveMark : undefined}
            chartInd={chartInd}
            onChartIndChange={setChartInd}
            hideIndToggles
          />
        </div>
      </div>
    </>
  );
}, (a, b) =>
  a.pairKey === b.pairKey &&
  a.pairSnapshot === b.pairSnapshot &&
  a.levels === b.levels &&
  a.isFutures === b.isFutures &&
  a.onLastPrice === b.onLastPrice &&
  a.liveMark === b.liveMark &&
  a.onOpenDepth === b.onOpenDepth &&
  a.chartSplitDepth === b.chartSplitDepth &&
  a.pair === b.pair &&
  a.depth === b.depth &&
  a.depthLive === b.depthLive);

function MarketCenter({ pair, pairKey, pairSnapshot, isFutures, levels, depth, depthLive, onLastPrice, liveMark }) {
  const [centerTab, setCenterTab] = useState("chart");
  const [chartSplitDepth, setChartSplitDepth] = useState(false);

  return (
    <section style={{ background: TERMINAL.bg }}>
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2" style={{ ...terminalBorderStyle, borderBottomWidth: 1 }}>
        <Segmented
          size="sm"
          value={centerTab}
          onChange={setCenterTab}
          options={[
            { id: "chart", label: "График" },
            { id: "overview", label: "Обзор" },
            { id: "depth", label: "Глубина" },
            { id: "info", label: "Инфо" },
          ]}
        />
      </div>
      <div className={centerTab === "chart" ? "" : "hidden"} aria-hidden={centerTab !== "chart"}>
        <MarketChartPanel
          pair={pair}
          pairKey={pairKey}
          pairSnapshot={pairSnapshot}
          isFutures={isFutures}
          levels={levels}
          onLastPrice={onLastPrice}
          liveMark={liveMark}
          depth={depth}
          depthLive={depthLive}
          chartSplitDepth={chartSplitDepth}
          onOpenDepth={() => {
            setChartSplitDepth((v) => !v);
            setCenterTab("chart");
          }}
        />
      </div>
      {centerTab === "overview" && <OverviewPanel pair={pair} isFutures={isFutures} />}
      {centerTab === "depth" && <DepthPanel pair={pair} depth={depth} live={depthLive} />}
      {centerTab === "info" && <InfoPanel pair={pair} isFutures={isFutures} />}
    </section>
  );
}

export default memo(MarketCenter);
