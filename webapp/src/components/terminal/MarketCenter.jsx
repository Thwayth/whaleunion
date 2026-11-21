import { memo, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { TIMEFRAMES, TIMEFRAMES_EXTRA, TIMEFRAMES_MAIN, demoOrderBook, fmtPrice } from "../../data/markets";
import { loadChartTf, loadDrawings, saveChartTf, saveDrawings } from "../../lib/chartStorage";
import { fundingCountdownMs, fmtFundingTimer } from "../../lib/tradeUtils";
import { formatPercent } from "../../lib/format";
import { tone } from "../../lib/format";
import { useMexcKlines } from "../../hooks/useMexcKlines";
import { effectiveMarkPrice, subscribeMarketSpikes } from "../../lib/marketSpikes.js";
import CandleChart from "../CandleChart";
import ChartIndicatorToggles, { loadChartInd } from "../chart/ChartIndicatorToggles";
import DepthChartStrip from "../chart/DepthChartStrip";
import { Segmented } from "../ui";
import { BUILD_LABEL } from "../../lib/buildInfo.js";
import { pairPriceTick } from "../../lib/pairPriceTick.js";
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
      <p className="mb-1 text-[10px] font-semibold text-slate-400">Стакан</p>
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
  const [fundLeft, setFundLeft] = useState(() => fundingCountdownMs());
  useEffect(() => {
    const id = setInterval(() => setFundLeft(fundingCountdownMs()), 1000);
    return () => clearInterval(id);
  }, []);
  const fr = Number(pair.fundingRate ?? 0) * 100;
  return (
    <div className="space-y-3 px-3 py-3 text-xs text-slate-400">
      <p className="text-sm font-semibold text-slate-200">Обзор · {pair.symbol || pair.contractBase}</p>
      <div className="grid grid-cols-2 gap-2 rounded-md border border-line/50 p-2" style={{ background: TERMINAL.panel }}>
        <div>
          <div className="text-[10px] text-slate-500">24ч макс.</div>
          <div className="font-semibold text-slate-200">{fmtPrice(pair.high24 ?? pair.price)}</div>
        </div>
        <div>
          <div className="text-[10px] text-slate-500">24ч мин.</div>
          <div className="font-semibold text-slate-200">{fmtPrice(pair.low24 ?? pair.price)}</div>
        </div>
        <div>
          <div className="text-[10px] text-slate-500">Макс. плечо</div>
          <div className="font-semibold text-slate-200">{pair.maxLeverage}×</div>
        </div>
        <div>
          <div className="text-[10px] text-slate-500">Step</div>
          <div className="font-semibold text-slate-200">{pair.step}</div>
        </div>
      </div>
      {isFutures && (
        <div className="rounded-md border border-line/40 p-2 text-[11px]" style={{ background: TERMINAL.panel }}>
          <div>
            Funding {formatPercent(fr)} / 8ч · {fmtFundingTimer(fundLeft)}
          </div>
          <div className="mt-1 text-slate-500">Mark {fmtPrice(pair.markPrice ?? pair.price)} · Index ≈ {fmtPrice(pair.price)}</div>
        </div>
      )}
      <p className="text-[10px] text-slate-600">Открытый интерес / L/S ratio — нужен API (GET /market/open-interest, GET /market/long-short-ratio).</p>
    </div>
  );
}

function InfoPanel({ pair, isFutures }) {
  const fr = Number(pair.fundingRate ?? 0) * 100;
  return (
    <div className="space-y-2 px-3 py-3 text-xs text-slate-400">
      <p>
        <span className="text-slate-500">Контракт:</span> {pair.symbol}
      </p>
      {isFutures ? (
        <p>
          <span className="text-slate-500">Макс. плечо:</span> {pair.maxLeverage}×
        </p>
      ) : null}
      <p>
        <span className="text-slate-500">Шаг кол-ва:</span> {pair.step}
      </p>
      {isFutures && (
        <p>
          <span className="text-slate-500">Funding:</span>{" "}
          <span className={fr >= 0 ? "text-up" : "text-down"}>{formatPercent(fr)}</span> / 8ч
        </p>
      )}
      <p className="text-[11px] leading-relaxed text-slate-500">
        Графики:{" "}
        <a href="https://www.tradingview.com" className="text-accent-soft underline" target="_blank" rel="noreferrer">
          TradingView Lightweight Charts™
        </a>
        , © TradingView
      </p>
      <p className="text-[11px] font-medium tabular-nums text-slate-400">Версия · {BUILD_LABEL}</p>
    </div>
  );
}

export const MarketChartPanel = memo(function MarketChartPanel({
  pairKey,
  pairSnapshot,
  isFutures,
  levels,
  onLevelDragEnd,
  onLastPrice,
  liveMark,
  onOpenDepth,
  chartSplitDepth,
  pair,
  depth,
  depthLive,
  desktop = false,
  kitUi = false,
}) {
  const [tf, setTf] = useState("15m");
  const tfUserPickedRef = useRef(false);
  const [tfExtraOpen, setTfExtraOpen] = useState(false);
  const [chartType, setChartType] = useState("candle");
  const [drawHLineMode, setDrawHLineMode] = useState(false);
  const [userLines, setUserLines] = useState([]);
  const [fullscreen, setFullscreen] = useState(false);
  const [chartInd, setChartInd] = useState(loadChartInd);
  const [, setSpikeRev] = useState(0);
  const wrapRef = useRef(null);
  const [measuredH, setMeasuredH] = useState(0);
  useEffect(() => subscribeMarketSpikes(() => setSpikeRev((n) => n + 1)), []);
  const kind = isFutures ? "futures" : "spot";
  const liveMarkRef = useRef(liveMark);
  liveMarkRef.current = liveMark;
  const chartH = useMemo(() => {
    if (desktop && measuredH > 120) return measuredH;
    const vh = desktop ? 62 : CHART_HEIGHT_VH;
    return Math.max(280, Math.round((typeof window !== "undefined" ? window.innerHeight : 800) * (vh / 100)));
  }, [desktop, measuredH]);

  useEffect(() => {
    if (!desktop || !wrapRef.current) return undefined;
    const el = wrapRef.current;
    const measure = () => setMeasuredH(Math.max(200, Math.floor(el.clientHeight)));
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [desktop]);

  const { candles, status: feedStatus, lastClose, loadOlder, historyLoading, hasMoreHistory, showEmpty, loadingTf } =
    useMexcKlines(pairKey, tf, kind, pairSnapshot, liveMarkRef);
  const [chartLoadTimedOut, setChartLoadTimedOut] = useState(false);

  useEffect(() => {
    if (!showEmpty) {
      setChartLoadTimedOut(false);
      return undefined;
    }
    const t = setTimeout(() => setChartLoadTimedOut(true), 15_000);
    return () => clearTimeout(t);
  }, [showEmpty, pairKey, tf]);

  useEffect(() => {
    if (lastClose != null && onLastPrice) onLastPrice(lastClose);
  }, [lastClose, onLastPrice]);

  useEffect(() => {
    if (liveMark > 0 && onLastPrice) onLastPrice(liveMark);
  }, [liveMark, onLastPrice]);

  const seriesKey = `${pairKey}:${tf}`;
  const markBase = pairSnapshot?.base || pair?.base || "";
  const chartMark = effectiveMarkPrice(markBase, liveMark > 0 ? liveMark : lastClose > 0 ? lastClose : 0);

  useEffect(() => {
    let cancelled = false;
    loadChartTf().then((saved) => {
      if (cancelled || tfUserPickedRef.current) return;
      if (saved && TIMEFRAMES.some((t) => t.id === saved)) setTf(saved);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const pickTf = useCallback((id) => {
    tfUserPickedRef.current = true;
    setTf(id);
    saveChartTf(id);
  }, []);

  useEffect(() => {
    loadDrawings(seriesKey).then(setUserLines);
  }, [seriesKey]);

  const addUserLine = useCallback(
    (price) => {
      setUserLines((prev) => {
        const next = [...prev, price];
        saveDrawings(seriesKey, next);
        return next;
      });
    },
    [seriesKey],
  );

  const toggleFullscreen = () => {
    const tg = window.Telegram?.WebApp;
    if (tg?.requestFullscreen) {
      try {
        tg.requestFullscreen();
      } catch {
        setFullscreen((v) => !v);
      }
    } else setFullscreen((v) => !v);
  };

  return (
    <div className={desktop ? "flex min-h-0 flex-1 flex-col" : "mc-chart"}>
      {loadingTf ? (
        <div className="flex justify-end px-3 pt-1.5">
          <span className="text-[10px]" style={{ color: TERMINAL.muted }}>
            Обновление {tf}…
          </span>
        </div>
      ) : null}
      <div className={kitUi ? "tf px-3 pt-1" : "flex flex-nowrap items-center gap-1 overflow-x-auto px-3 pt-1 scrollbar-none"}>
        {TIMEFRAMES.filter((t) => TIMEFRAMES_MAIN.includes(t.id)).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => pickTf(t.id)}
            className={kitUi ? (tf === t.id ? "on" : "") : "rounded-md px-2 py-0.5 text-[10px] font-semibold"}
            style={
              kitUi
                ? undefined
                : {
                    background: tf === t.id ? TERMINAL.chip : "transparent",
                    color: tf === t.id ? TERMINAL.text : TERMINAL.muted,
                  }
            }
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          className="rounded-md px-2 py-0.5 text-[10px] font-semibold"
          style={{ color: TERMINAL.muted }}
          onClick={() => setTfExtraOpen((v) => !v)}
        >
          {kitUi ? "Ещё ⌄" : "Ещё ▾"}
        </button>
        {tfExtraOpen
          ? TIMEFRAMES.filter((t) => TIMEFRAMES_EXTRA.includes(t.id)).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  pickTf(t.id);
                  setTfExtraOpen(false);
                }}
                className="rounded-md px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  background: tf === t.id ? TERMINAL.chip : "transparent",
                  color: tf === t.id ? TERMINAL.text : TERMINAL.muted,
                }}
              >
                {t.label}
              </button>
            ))
          : null}
        {kitUi ? null : (
          <button
            type="button"
            className="ml-auto rounded px-2 py-0.5 text-[10px]"
            style={{ color: TERMINAL.muted }}
            onClick={() => setChartType((c) => (c === "candle" ? "line" : c === "line" ? "heikin" : "candle"))}
          >
            {chartType === "candle" ? "Свечи" : chartType === "line" ? "Линия" : "Heikin"}
          </button>
        )}
        <button type="button" className="mc-fs ml-auto shrink-0 rounded px-2 py-0.5 text-[10px]" style={{ color: TERMINAL.muted }} onClick={toggleFullscreen} aria-label="Полный экран">
          {kitUi ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            </svg>
          ) : (
            "⛶"
          )}
        </button>
      </div>
      <div
        className="mc-ind relative px-3 pb-1.5 pt-0.5"
        style={{
          maskImage: "linear-gradient(to right, black calc(100% - 32px), transparent 100%)",
          WebkitMaskImage: "linear-gradient(to right, black calc(100% - 32px), transparent 100%)",
        }}
      >
        {kitUi ? (
          <div className="mc-ind-row">
            <button
              type="button"
              className="chip t11 line mc-type"
              onClick={() => setChartType((c) => (c === "candle" ? "line" : c === "line" ? "heikin" : "candle"))}
            >
              {chartType === "candle" ? "Свечи" : chartType === "line" ? "Линия" : "Heikin"} ⌄
            </button>
            <ChartIndicatorToggles ind={chartInd} onChange={setChartInd} compact kitUi={kitUi} />
          </div>
        ) : (
          <ChartIndicatorToggles ind={chartInd} onChange={setChartInd} compact kitUi={kitUi} />
        )}
      </div>
      {chartSplitDepth && pair ? (
        <>
          <DepthChartStrip pair={pair} depth={depth} />
          <div className="mx-3 mb-1 max-h-[100px] overflow-y-auto rounded-md border border-line/50 bg-card/80">
            <DepthPanel pair={pair} depth={depth} live={depthLive} />
          </div>
        </>
      ) : null}
      <div
        ref={wrapRef}
        className={`relative min-h-[280px] ${desktop ? "min-h-0 flex-1" : ""} ${fullscreen ? "fixed inset-0 z-[90] bg-[var(--bg)] pt-2" : ""}`}
        style={{ minHeight: fullscreen || desktop ? undefined : `${CHART_HEIGHT_VH}vh`, height: desktop && !fullscreen ? "100%" : undefined }}
      >
        {showEmpty ? (
          <div
            className={`absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 py-12 text-xs ${kitUi ? "" : "text-slate-500"}`}
            style={{ pointerEvents: chartLoadTimedOut ? "auto" : "none" }}
          >
            {chartLoadTimedOut ? (
              <>
                <span className={kitUi ? "lbl t12" : ""}>Не удалось загрузить · Повторить</span>
                <button
                  type="button"
                  className={kitUi ? "btn btn-sec sm" : "rounded-md bg-ink px-3 py-1.5 text-[11px] font-semibold text-slate-200"}
                  onClick={() => window.location.reload()}
                >
                  Повторить
                </button>
              </>
            ) : (
              <span>{kitUi ? "Загрузка…" : "Загрузка свечей…"}</span>
            )}
          </div>
        ) : null}
        <div className={`${desktop ? "h-full min-h-0" : ""} ${loadingTf ? "opacity-80 transition-opacity" : ""}`}>
          <CandleChart
            key={`${pairKey}:${pairPriceTick(pair)}:${tf}`}
            candles={candles}
            tfId={tf}
            tickSize={pairPriceTick(pair)}
            loading={showEmpty}
            levels={levels}
            onLevelDragEnd={onLevelDragEnd}
            chartType={chartType}
            userLines={userLines}
            drawHLineMode={drawHLineMode}
            onAddUserLine={addUserLine}
            onToggleDraw={() => setDrawHLineMode((v) => !v)}
            height={fullscreen ? Math.max(400, Math.round(window.innerHeight * 0.75)) : chartH}
            seriesKey={seriesKey}
            resetKey={pairKey}
            loadOlder={loadOlder}
            historyLoading={historyLoading}
            hasMoreHistory={hasMoreHistory}
            livePrice={chartMark > 0 ? chartMark : lastClose > 0 ? lastClose : undefined}
            markPrice={chartMark > 0 ? chartMark : undefined}
            chartInd={chartInd}
            onChartIndChange={setChartInd}
            hideIndToggles
            kitUi={kitUi}
          />
        </div>
      </div>
    </div>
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
  a.depthLive === b.depthLive &&
  a.desktop === b.desktop);

function MarketCenter({
  pair,
  pairKey,
  pairSnapshot,
  isFutures,
  levels,
  onLevelDragEnd,
  depth,
  depthLive,
  onLastPrice,
  liveMark,
  desktop = false,
  kitUi = false,
}) {
  const [centerTab, setCenterTab] = useState("chart");
  const [chartSplitDepth, setChartSplitDepth] = useState(false);
  const centerTabs = [
    { id: "chart", label: "График" },
    { id: "overview", label: "Обзор" },
    { id: "depth", label: "Глубина" },
    { id: "info", label: "Инфо" },
  ];

  return (
    <section className={desktop ? "flex h-full min-h-0 flex-col" : undefined} style={{ background: TERMINAL.bg }}>
      <div
        className={`mc-head flex shrink-0 items-stretch gap-2 border-b ${kitUi ? "px-0" : "px-3 py-2"}`}
        style={{ ...terminalBorderStyle, borderBottomWidth: 1 }}
      >
        {kitUi ? (
          <div className="term-tabs sm w-full">
            {centerTabs.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-haptic="select"
                className={centerTab === opt.id ? "on" : ""}
                onClick={() => setCenterTab(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : (
          <Segmented
            size="sm"
            value={centerTab}
            onChange={setCenterTab}
            options={centerTabs}
          />
        )}
      </div>
      <div
        className={`${centerTab === "chart" ? "" : "hidden"} ${desktop ? "flex min-h-0 flex-1 flex-col" : ""}`}
        aria-hidden={centerTab !== "chart"}
      >
        <MarketChartPanel
          pair={pair}
          pairKey={pairKey}
          pairSnapshot={pairSnapshot}
          isFutures={isFutures}
          levels={levels}
          onLevelDragEnd={onLevelDragEnd}
          onLastPrice={onLastPrice}
          liveMark={liveMark}
          depth={depth}
          depthLive={depthLive}
          chartSplitDepth={chartSplitDepth}
          desktop={desktop}
          kitUi={kitUi}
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
