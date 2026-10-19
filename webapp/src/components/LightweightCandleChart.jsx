/**
 * График на lightweight-charts v5.2 — жесты и масштаб только силами библиотеки.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  CrosshairMode,
  ColorType,
  LineStyle,
  CandlestickSeries,
  LineSeries,
} from "lightweight-charts";
import { fmtPrice } from "../data/markets";
import { sma, tfMs } from "../lib/chartMath";
import { toLwcCandles, toLwcLine } from "../lib/chartLwcData";
import { haptic } from "../lib/telegram";
import { TERMINAL } from "./terminal/terminalTheme";

const UP = TERMINAL.up;
const DOWN = TERMINAL.down;

const CHART_OPTS = {
  autoSize: true,
  layout: {
    background: { type: ColorType.Solid, color: TERMINAL.chartBg },
    textColor: TERMINAL.muted,
    fontSize: 11,
  },
  grid: {
    vertLines: { color: "rgba(51,65,85,0.35)" },
    horzLines: { color: "rgba(51,65,85,0.35)" },
  },
  handleScroll: {
    mouseWheel: true,
    pressedMouseMove: true,
    horzTouchDrag: true,
    vertTouchDrag: true,
  },
  handleScale: {
    axisPressedMouseMove: { time: true, price: true },
    axisDoubleClickReset: { time: true, price: true },
    mouseWheel: true,
    pinch: true,
  },
  kineticScroll: { touch: true, mouse: false },
  rightPriceScale: {
    autoScale: true,
    scaleMargins: { top: 0.15, bottom: 0.2 },
    borderVisible: true,
  },
  timeScale: {
    rightOffset: 8,
    barSpacing: 7,
    minBarSpacing: 1,
    fixLeftEdge: false,
    fixRightEdge: false,
    lockVisibleTimeRangeOnResize: true,
    shiftVisibleRangeOnNewBar: true,
  },
  crosshair: { mode: CrosshairMode.Normal },
};

function timeLabelFromSec(timeSec, tfId) {
  if (!timeSec) return "—";
  const d = new Date(timeSec * 1000);
  const ms = tfMs(tfId);
  if (ms >= 86400000) return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function chartChip(active) {
  return {
    background: active ? TERMINAL.chip : TERMINAL.panel,
    color: active ? TERMINAL.text : TERMINAL.muted,
    border: `1px solid ${TERMINAL.borderSolid}`,
  };
}

function applyLiveDefaults(chart) {
  if (!chart) return;
  chart.priceScale("right").applyOptions({ autoScale: true });
  chart.timeScale().applyOptions({ barSpacing: 7, rightOffset: 8 });
  chart.timeScale().scrollToRealTime();
}

function LightweightCandleChart({
  candles,
  tfId,
  height = 360,
  resetKey,
  seriesKey,
  loadOlder,
  historyLoading = false,
  hasMoreHistory = true,
  chartType = "candle",
  levels = [],
  userLines = [],
  drawHLineMode = false,
  onAddUserLine,
  chartInd,
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const mainSeriesRef = useRef(null);
  const overlayRefs = useRef([]);
  const priceLineRefs = useRef([]);
  const loadOlderRef = useRef(loadOlder);
  const hasMoreRef = useRef(hasMoreHistory);
  const historyBusyRef = useRef(false);
  const lastDataLenRef = useRef(0);
  const lastTailTimeRef = useRef(null);
  const clickHandlerRef = useRef(null);

  const [autoScale, setAutoScale] = useState(true);
  const [showNow, setShowNow] = useState(false);
  const [legend, setLegend] = useState(null);

  loadOlderRef.current = loadOlder;
  hasMoreRef.current = hasMoreHistory;

  const ind = chartInd ?? {};
  const lwcBars = useMemo(() => toLwcCandles(candles, chartType), [candles, chartType]);
  const closes = useMemo(() => (Array.isArray(candles) ? candles.map((c) => c.c) : []), [candles]);

  const syncOverlays = useCallback(
    (chart, bars) => {
      for (const s of overlayRefs.current) {
        try {
          chart.removeSeries(s);
        } catch {
          /* ignore */
        }
      }
      overlayRefs.current = [];
      if (!bars.length) return;

      const times = bars.map((b) => b.time);
      const addLine = (values, color, width = 1.2) => {
        const line = chart.addSeries(LineSeries, {
          color,
          lineWidth: width,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        const data = [];
        for (let i = 0; i < values.length; i++) {
          const v = values[i];
          if (v == null || !Number.isFinite(v)) continue;
          data.push({ time: times[i], value: v });
        }
        if (data.length) line.setData(data);
        overlayRefs.current.push(line);
      };

      if (ind.ma7) addLine(sma(closes, 7), TERMINAL.ma7);
      if (ind.ma14) addLine(sma(closes, 14), TERMINAL.ma14);
      if (ind.ma28) addLine(sma(closes, 28), "#F97316");
    },
    [closes, ind.ma7, ind.ma14, ind.ma28],
  );

  const syncPriceLines = useCallback((series) => {
    if (!series) return;
    for (const pl of priceLineRefs.current) {
      try {
        series.removePriceLine(pl);
      } catch {
        /* ignore */
      }
    }
    priceLineRefs.current = [];
    for (const l of levels) {
      if (!(l?.price > 0)) continue;
      priceLineRefs.current.push(
        series.createPriceLine({
          price: l.price,
          color: l.color || "#64748B",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: l.label || "",
        }),
      );
    }
    for (const p of userLines) {
      const price = typeof p === "number" ? p : p?.price;
      if (!(price > 0)) continue;
      priceLineRefs.current.push(
        series.createPriceLine({
          price,
          color: "#94A3B8",
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
        }),
      );
    }
  }, [levels, userLines]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, { ...CHART_OPTS, height: Math.max(240, height) });
    chartRef.current = chart;
    el.style.touchAction = "none";

    const isLine = chartType === "line";
    const main = isLine
      ? chart.addSeries(LineSeries, {
          color: UP,
          lineWidth: 2,
          priceLineVisible: true,
          lastValueVisible: true,
        })
      : chart.addSeries(CandlestickSeries, {
          upColor: UP,
          downColor: DOWN,
          borderVisible: false,
          wickUpColor: UP,
          wickDownColor: DOWN,
          priceLineVisible: true,
          lastValueVisible: true,
        });
    mainSeriesRef.current = main;

    const onRange = (range) => {
      if (!range || !mainSeriesRef.current) return;
      const data = mainSeriesRef.current.data();
      const last = data.length - 1;
      if (last < 0) return;

      const visible = range.to - range.from;
      const maxTo = last + Math.max(8, visible * 0.3);
      if (range.to > maxTo) {
        chart.timeScale().setVisibleLogicalRange({ from: maxTo - visible, to: maxTo });
        return;
      }

      const barsAfter = Math.max(0, last - Math.floor(range.to));
      setShowNow(barsAfter > 0);

      try {
        setAutoScale(Boolean(chart.priceScale("right").options().autoScale));
      } catch {
        /* ignore */
      }

      if (range.from < 35 && hasMoreRef.current && loadOlderRef.current && !historyBusyRef.current) {
        historyBusyRef.current = true;
        Promise.resolve(loadOlderRef.current())
          .catch(() => {})
          .finally(() => {
            historyBusyRef.current = false;
          });
      }
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange);

    chart.subscribeCrosshairMove((param) => {
      if (!param?.time || !param.seriesData.size) {
        setLegend(null);
        return;
      }
      const bar = param.seriesData.get(main);
      if (!bar) {
        setLegend(null);
        return;
      }
      if ("value" in bar) {
        setLegend({ t: param.time, o: bar.value, h: bar.value, l: bar.value, c: bar.value });
      } else {
        setLegend({ t: param.time, o: bar.open, h: bar.high, l: bar.low, c: bar.close });
      }
    });

    return () => {
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      overlayRefs.current = [];
    };
  }, [resetKey, seriesKey, chartType, height]);

  useEffect(() => {
    const chart = chartRef.current;
    const main = mainSeriesRef.current;
    if (!chart || !main || !lwcBars.length) return;

    const tailTime = lwcBars[lwcBars.length - 1]?.time;
    const prevLen = lastDataLenRef.current;
    const sameLen = lwcBars.length === prevLen;
    const tailTick = sameLen && tailTime === lastTailTimeRef.current;
    const historyPrepend = lwcBars.length > prevLen && prevLen > 0 && tailTime === lastTailTimeRef.current;
    const rangeBefore = historyPrepend ? chart.timeScale().getVisibleLogicalRange() : null;

    if (chartType === "line") {
      const lineData = toLwcLine(candles, chartType);
      if (tailTick && lineData.length) main.update(lineData[lineData.length - 1]);
      else {
        main.setData(lineData);
        if (historyPrepend && rangeBefore) {
          const added = lwcBars.length - prevLen;
          chart.timeScale().setVisibleLogicalRange({ from: rangeBefore.from + added, to: rangeBefore.to + added });
        } else applyLiveDefaults(chart);
      }
    } else if (tailTick) {
      main.update(lwcBars[lwcBars.length - 1]);
    } else {
      main.setData(lwcBars);
      if (historyPrepend && rangeBefore) {
        const added = lwcBars.length - prevLen;
        chart.timeScale().setVisibleLogicalRange({ from: rangeBefore.from + added, to: rangeBefore.to + added });
      } else applyLiveDefaults(chart);
    }

    lastDataLenRef.current = lwcBars.length;
    lastTailTimeRef.current = tailTime;

    syncOverlays(chart, lwcBars);
    syncPriceLines(main);
    try {
      setAutoScale(Boolean(chart.priceScale("right").options().autoScale));
    } catch {
      /* ignore */
    }
  }, [lwcBars, candles, chartType, syncOverlays, syncPriceLines]);

  useEffect(() => {
    syncPriceLines(mainSeriesRef.current);
  }, [levels, userLines, syncPriceLines]);

  useEffect(() => {
    const chart = chartRef.current;
    const main = mainSeriesRef.current;
    if (!chart || !main) return;

    if (clickHandlerRef.current) {
      chart.unsubscribeClick(clickHandlerRef.current);
      clickHandlerRef.current = null;
    }
    if (!drawHLineMode || !onAddUserLine) return;

    const handler = (param) => {
      if (!param?.point) return;
      const price = main.coordinateToPrice(param.point.y);
      if (price > 0) {
        haptic("light");
        onAddUserLine(price);
      }
    };
    clickHandlerRef.current = handler;
    chart.subscribeClick(handler);
    return () => {
      if (clickHandlerRef.current) chart.unsubscribeClick(clickHandlerRef.current);
    };
  }, [drawHLineMode, onAddUserLine]);

  const enableAutoScale = () => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.priceScale("right").applyOptions({ autoScale: true });
    setAutoScale(true);
    haptic("light");
  };

  const goLive = () => {
    applyLiveDefaults(chartRef.current);
    setAutoScale(true);
    haptic("light");
  };

  const lastBar = lwcBars.length ? lwcBars[lwcBars.length - 1] : null;
  const shown =
    legend ??
    (lastBar ? { t: lastBar.time, o: lastBar.open, h: lastBar.high, l: lastBar.low, c: lastBar.close } : null);

  return (
    <div className="relative select-none" style={{ background: TERMINAL.chartBg, touchAction: "none" }}>
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 px-2 py-1"
        style={{ color: TERMINAL.muted, background: "linear-gradient(to bottom, rgba(11,17,32,0.92) 70%, transparent)" }}
      >
        <div className="flex min-h-[22px] w-full flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-medium tabular-nums">
          {shown ? (
            <>
              <span>{timeLabelFromSec(typeof shown.t === "number" ? shown.t : shown.t, tfId)}</span>
              <span>{fmtPrice(shown.o)}</span>
              <span>{fmtPrice(shown.h)}</span>
              <span>{fmtPrice(shown.l)}</span>
              <span style={{ color: TERMINAL.text }}>{fmtPrice(shown.c)}</span>
            </>
          ) : (
            <span style={{ color: TERMINAL.dim }}>Свечной график</span>
          )}
        </div>
      </div>

      {historyLoading ? (
        <div className="pointer-events-none absolute left-2 top-8 z-20 flex items-center gap-1 rounded bg-black/50 px-2 py-0.5 text-[9px] text-slate-300">
          <span className="inline-block h-3 w-3 animate-spin rounded-full border border-slate-500 border-t-accent" />
          История…
        </div>
      ) : null}

      <div ref={containerRef} className="mt-6 w-full" style={{ height: Math.max(240, height), touchAction: "none" }} />

      <button
        type="button"
        aria-label="Автомасштаб цены"
        className="absolute bottom-10 z-20 rounded-md border px-1.5 py-0.5 text-[11px] font-bold shadow-sm"
        style={{
          right: 6,
          borderColor: autoScale ? TERMINAL.ma14 : TERMINAL.borderSolid,
          background: autoScale ? "rgba(59, 130, 246, 0.35)" : TERMINAL.chip,
          color: autoScale ? TERMINAL.text : TERMINAL.muted,
          touchAction: "manipulation",
        }}
        onClick={enableAutoScale}
      >
        A
      </button>

      <div className="flex flex-wrap justify-end gap-1 px-1 pb-1" style={{ touchAction: "manipulation" }}>
        {showNow ? (
          <button
            type="button"
            className="rounded px-2.5 py-1 text-[11px] font-semibold"
            style={{ ...chartChip(true), touchAction: "manipulation" }}
            onClick={goLive}
          >
            Сейчас
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default memo(LightweightCandleChart);
