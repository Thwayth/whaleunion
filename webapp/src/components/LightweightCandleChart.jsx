/**
 * lightweight-charts v5.2 — жесты только библиотеки.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  CrosshairMode,
  ColorType,
  LineStyle,
  CandlestickSeries,
  LineSeries,
  HistogramSeries,
  PriceLineSource,
  TickMarkType,
} from "lightweight-charts";
import { decimalsForTick } from "../lib/numberFormat.js";
import { fmtPrice } from "../data/markets";
import { tfMs } from "../lib/chartMath";
import { dedupeCandlesByTf } from "../lib/candleSeriesPrep.js";
import { formatCompact, formatPrice } from "../lib/format";
import { toLwcCandles, toLwcLine, toLwcVolume } from "../lib/chartLwcData";
import { computeLwcIndicators } from "../lib/lwcIndicators";
import { haptic } from "../lib/telegram";
import { invalidateTerminalTheme, TERMINAL } from "./terminal/terminalTheme";

const UP = TERMINAL.up;
const DOWN = TERMINAL.down;

function minMoveFromStep(step) {
  const s = Number(step);
  if (!(s > 0)) return 0.1;
  return s;
}

function priceFormatOpts(tickSize) {
  const minMove = minMoveFromStep(tickSize);
  const precision = decimalsForTick(tickSize);
  return { type: "price", precision, minMove };
}

const MONTH_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

function timeSecFromLwc(time) {
  if (typeof time === "number") return time;
  if (time && typeof time === "object" && "year" in time) {
    return Math.floor(Date.UTC(time.year, time.month - 1, time.day) / 1000);
  }
  return 0;
}

function tickMarkLabel(timeSec, tickMarkType) {
  const d = new Date(timeSec * 1000);
  const day = d.getDate();
  const mon = MONTH_SHORT[d.getMonth()] ?? "";
  const monthCap = mon ? mon.charAt(0).toUpperCase() + mon.slice(1) : "";
  switch (tickMarkType) {
    case TickMarkType.Year:
      return String(d.getFullYear());
    case TickMarkType.Month:
      return monthCap;
    case TickMarkType.DayOfMonth:
      return `${day} ${mon}`;
    case TickMarkType.TimeWithSeconds:
      return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    case TickMarkType.Time:
    default:
      return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  }
}

function makeTickMarkFormatter() {
  return (time, tickMarkType) => tickMarkLabel(timeSecFromLwc(time), tickMarkType);
}

function timeLabelFromSec(timeSec, tfId) {
  if (!timeSec) return "—";
  const ms = tfMs(tfId);
  if (ms >= 86400000) return tickMarkLabel(timeSec, TickMarkType.DayOfMonth);
  return tickMarkLabel(timeSec, TickMarkType.Time);
}

function chartChip(active) {
  return {
    background: active ? TERMINAL.chip : TERMINAL.panel,
    color: active ? TERMINAL.text : TERMINAL.muted,
    border: `1px solid ${TERMINAL.borderSolid}`,
  };
}

const CHART_RIGHT_OFFSET = 4;

function applyLiveDefaults(chart) {
  if (!chart) return;
  try {
    chart.priceScale("right").applyOptions({ autoScale: true });
    chart.timeScale().applyOptions({
      barSpacing: 7,
      rightOffset: CHART_RIGHT_OFFSET,
      timeVisible: true,
      secondsVisible: false,
    });
    chart.timeScale().scrollToRealTime();
  } catch {
    /* chart уже уничтожен */
  }
}

function paneStretchForPx(chartHeight, px = 65) {
  const h = Math.max(240, chartHeight);
  return Math.max(0.08, Math.min(0.35, px / h));
}

function macdValueRange(indPack) {
  let minV = 0;
  let maxV = 0;
  const pull = (arr) => {
    for (const p of arr ?? []) {
      const v = Number(p?.value);
      if (!Number.isFinite(v)) continue;
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
  };
  pull(indPack.macdLine);
  pull(indPack.macdSig);
  pull(indPack.macdHist);
  if (maxV === minV) {
    const pad = Math.max(1e-4, Math.abs(maxV) * 0.2 || 1e-3);
    return { minValue: minV - pad, maxValue: maxV + pad };
  }
  const pad = (maxV - minV) * 0.12;
  return { minValue: minV - pad, maxValue: maxV + pad };
}

function macdPriceFormat(indPack) {
  const { minValue, maxValue } = macdValueRange(indPack);
  const span = Math.max(Math.abs(maxValue), Math.abs(minValue), 1e-8);
  const precision = span >= 1 ? 2 : span >= 0.01 ? 4 : 6;
  const minMove = span >= 1 ? 0.01 : span >= 0.01 ? 0.0001 : 0.000001;
  return { type: "price", precision, minMove };
}

function applyMainSeriesPriceLabelOff(series) {
  if (!series) return;
  series.applyOptions({
    lastValueVisible: false,
    priceLineVisible: false,
    priceLineSource: PriceLineSource.LastBar,
  });
}

function overlayLineOpts(color, width = 1.2) {
  return {
    color,
    lineWidth: width,
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false,
    autoscaleInfoProvider: () => null,
  };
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
  onLevelDragEnd,
  chartInd,
  tickSize,
  loading = false,
  kitUi = false,
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const mainSeriesRef = useRef(null);
  const mainKindRef = useRef("candle");
  const volSeriesRef = useRef(null);
  const overlayRefs = useRef([]);
  const paneRefs = useRef({ macd: null, rsi: null });
  const paneSeriesRef = useRef({ macd: [], rsi: [] });
  const priceLineRefs = useRef([]);
  const levelLinesRef = useRef([]);
  const dragStateRef = useRef(null);
  const onLevelDragEndRef = useRef(onLevelDragEnd);
  onLevelDragEndRef.current = onLevelDragEnd;
  const lastBarPriceLineRef = useRef(null);
  const crosshairHandlerRef = useRef(null);
  const rangeHandlerRef = useRef(null);
  const loadOlderRef = useRef(loadOlder);
  const hasMoreRef = useRef(hasMoreHistory);
  const historyBusyRef = useRef(false);
  const lastDataLenRef = useRef(0);
  const lastTailTimeRef = useRef(null);
  const lastPushedTfRef = useRef(tfId);
  const clickHandlerRef = useRef(null);
  const tfIdRef = useRef(tfId);
  tfIdRef.current = tfId;
  const indRef = useRef(chartInd);
  const indPackRef = useRef(null);

  const [autoScale, setAutoScale] = useState(true);
  const [showNow, setShowNow] = useState(false);
  const [legend, setLegend] = useState(null);

  loadOlderRef.current = loadOlder;
  hasMoreRef.current = hasMoreHistory;

  const deduped = useMemo(() => dedupeCandlesByTf(candles, tfId), [candles, tfId]);
  const lwcBars = useMemo(() => toLwcCandles(candles, chartType, tfId), [candles, chartType, tfId]);
  const indPack = useMemo(() => {
    const baseBars = toLwcCandles(candles, "candle", tfId);
    return computeLwcIndicators(deduped, baseBars);
  }, [deduped, candles, tfId]);

  indRef.current = chartInd ?? {};
  indPackRef.current = indPack;

  const clearOverlays = useCallback((chart) => {
    for (const s of overlayRefs.current) {
      try {
        chart.removeSeries(s);
      } catch {
        /* ignore */
      }
    }
    overlayRefs.current = [];
    if (volSeriesRef.current) {
      try {
        chart.removeSeries(volSeriesRef.current);
      } catch {
        /* ignore */
      }
      volSeriesRef.current = null;
    }
    for (const key of ["macd", "rsi"]) {
      paneSeriesRef.current[key] = [];
      paneRefs.current[key] = null;
    }
    while (chart.panes().length > 1) {
      try {
        chart.removePane(chart.panes().length - 1);
      } catch {
        break;
      }
    }
  }, []);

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
    levelLinesRef.current = [];
    for (const l of levels) {
      if (!(l?.price > 0)) continue;
      const pl = series.createPriceLine({
        price: l.price,
        color: l.color || "#64748B",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: l.label || "",
      });
      priceLineRefs.current.push(pl);
      if (l.draggable) {
        levelLinesRef.current.push({ priceLine: pl, level: l });
      }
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
          axisLabelVisible: false,
        }),
      );
    }
  }, [levels, userLines]);

  const syncLastBarPriceLine = useCallback((series) => {
    if (!series) return;
    const data = series.data?.() ?? [];
    if (!data.length) return;
    const pt = data[data.length - 1];
    const price = Number(pt?.close ?? pt?.value);
    if (!(price > 0)) return;
    const prev = data.length > 1 ? data[data.length - 2] : pt;
    const prevC = Number(prev?.close ?? prev?.value ?? price);
    const up = price >= prevC;
    if (lastBarPriceLineRef.current) {
      lastBarPriceLineRef.current.applyOptions({ price, color: up ? UP : DOWN });
      return;
    }
    lastBarPriceLineRef.current = series.createPriceLine({
      price,
      color: up ? UP : DOWN,
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: "",
    });
  }, []);

  const syncIndicators = useCallback(
    (chart) => {
      clearOverlays(chart);
      const ind = indRef.current;
      const pf = priceFormatOpts(tickSize);

      const addLine = (data, color, w) => {
        if (!data?.length) return;
        const s = chart.addSeries(LineSeries, { ...overlayLineOpts(color, w), priceFormat: pf }, 0);
        s.setData(data);
        overlayRefs.current.push(s);
      };

      if (ind.ma7) addLine(indPack.ma7, TERMINAL.ma7);
      if (ind.ma14) addLine(indPack.ma14, TERMINAL.ma14);
      if (ind.ma28) addLine(indPack.ma28, "#F97316");
      if (ind.ema12) addLine(indPack.ema12, "#A78BFA");
      if (ind.vwap) addLine(indPack.vwap, "#E879F9");
      if (ind.boll) {
        addLine(indPack.bollUp, "#64748B", 1);
        addLine(indPack.bollMid, "#94A3B8", 1);
        addLine(indPack.bollLo, "#64748B", 1);
      }

      if (ind.volMa) {
        const volData = toLwcVolume(deduped, tfId);
        if (volData.length) {
          volSeriesRef.current = chart.addSeries(
            HistogramSeries,
            {
              priceFormat: { type: "volume" },
              priceScaleId: "volume",
              lastValueVisible: false,
              priceLineVisible: false,
            },
            0,
          );
          volSeriesRef.current.setData(volData);
          chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
        }
      }

      const indOn = ind;
      const bottomInset = (indOn.macd ? 0.12 : 0) + (indOn.rsi ? 0.1 : 0) + (indOn.volMa ? 0.08 : 0.05);
      try {
        chart.priceScale("right").applyOptions({
          scaleMargins: { top: 0.2, bottom: Math.min(0.42, 0.16 + bottomInset) },
        });
      } catch {
        /* ignore */
      }

      const macdPf = macdPriceFormat(indPack);
      const paneH = paneStretchForPx(height, 65);

      if (ind.macd && indPack.macdHist.length) {
        const idx = chart.panes().length;
        chart.addPane(false);
        paneRefs.current.macd = idx;
        const pane = chart.panes()[idx];
        pane?.setStretchFactor(paneH);
        const macdScale = "macd";
        const mRange = macdValueRange(indPack);
        const hist = chart.addSeries(
          HistogramSeries,
          {
            priceScaleId: macdScale,
            priceFormat: macdPf,
            lastValueVisible: false,
            priceLineVisible: false,
            autoscaleInfoProvider: () => ({ priceRange: mRange }),
          },
          idx,
        );
        hist.setData(
          indPack.macdHist.map((p) => ({
            ...p,
            color: p.value >= 0 ? "rgba(56,189,248,0.55)" : "rgba(244,114,182,0.55)",
          })),
        );
        const ml = chart.addSeries(
          LineSeries,
          {
            ...overlayLineOpts("#38BDF8"),
            priceScaleId: macdScale,
            priceFormat: macdPf,
            autoscaleInfoProvider: () => ({ priceRange: mRange }),
          },
          idx,
        );
        ml.setData(indPack.macdLine);
        const ms = chart.addSeries(
          LineSeries,
          {
            ...overlayLineOpts("#F472B6"),
            priceScaleId: macdScale,
            priceFormat: macdPf,
            autoscaleInfoProvider: () => ({ priceRange: mRange }),
          },
          idx,
        );
        ms.setData(indPack.macdSig);
        try {
          chart.priceScale(macdScale).applyOptions({
            autoScale: false,
            scaleMargins: { top: 0.1, bottom: 0.1 },
            borderVisible: false,
          });
        } catch {
          /* ignore */
        }
        paneSeriesRef.current.macd = [hist, ml, ms];
      }

      if (ind.rsi && indPack.rsi.length) {
        const idx = chart.panes().length;
        chart.addPane(false);
        paneRefs.current.rsi = idx;
        const pane = chart.panes()[idx];
        pane?.setStretchFactor(paneH);
        const rsiScale = "rsi-14";
        const rsiRange = { minValue: 0, maxValue: 100 };
        const rl = chart.addSeries(
          LineSeries,
          {
            ...overlayLineOpts("#34D399", 1.4),
            priceScaleId: rsiScale,
            priceFormat: { type: "price", precision: 1, minMove: 0.1 },
            autoscaleInfoProvider: () => ({ priceRange: rsiRange }),
          },
          idx,
        );
        rl.setData(indPack.rsi);
        for (const lv of [30, 70]) {
          rl.createPriceLine({
            price: lv,
            color: TERMINAL.axis,
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: false,
            title: "",
          });
        }
        try {
          chart.priceScale(rsiScale).applyOptions({
            autoScale: false,
            scaleMargins: { top: 0.08, bottom: 0.08 },
            borderVisible: false,
          });
        } catch {
          /* ignore */
        }
        paneSeriesRef.current.rsi = [rl];
      }
    },
    [clearOverlays, indPack, deduped, tfId, tickSize, height],
  );

  const mainSeriesOptions = useCallback(
    (kind) => {
      const pf = priceFormatOpts(tickSize);
      if (kind === "line") {
        return {
          color: UP,
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
          priceLineSource: PriceLineSource.LastBar,
          priceFormat: pf,
        };
      }
      return {
        upColor: UP,
        downColor: DOWN,
        borderVisible: false,
        wickUpColor: UP,
        wickDownColor: DOWN,
        priceLineVisible: false,
        lastValueVisible: false,
        priceLineSource: PriceLineSource.LastBar,
        priceFormat: pf,
      };
    },
    [tickSize],
  );

  const setMainSeriesType = useCallback(
    (chart, kind) => {
      if (!chart) return;
      if (mainSeriesRef.current) {
        lastBarPriceLineRef.current = null;
        try {
          chart.removeSeries(mainSeriesRef.current);
        } catch {
          /* ignore */
        }
      }
      const seriesKind = kind === "line" ? "line" : "candle";
      const s =
        seriesKind === "line"
          ? chart.addSeries(LineSeries, mainSeriesOptions("line"), 0)
          : chart.addSeries(CandlestickSeries, mainSeriesOptions("candle"), 0);
      mainSeriesRef.current = s;
      mainKindRef.current = kind;
      lastDataLenRef.current = 0;
      lastTailTimeRef.current = null;
      applyMainSeriesPriceLabelOff(s);
      syncPriceLines(s);
      syncLastBarPriceLine(s);
    },
    [mainSeriesOptions, syncPriceLines, syncLastBarPriceLine],
  );

  const pushMainData = useCallback(
    (chart, main, forceFull = false) => {
      if (!main) return;
      if (lastPushedTfRef.current !== tfId) {
        forceFull = true;
        lastPushedTfRef.current = tfId;
        lastDataLenRef.current = 0;
        lastTailTimeRef.current = null;
      }
      if (!lwcBars.length) {
        try {
          main.setData([]);
        } catch {
          /* ignore */
        }
        lastDataLenRef.current = 0;
        lastTailTimeRef.current = null;
        return;
      }
      const tailTime = lwcBars[lwcBars.length - 1]?.time;
      const prevLen = lastDataLenRef.current;
      const tailTick = !forceFull && lwcBars.length === prevLen && tailTime === lastTailTimeRef.current;
      const historyPrepend = !forceFull && lwcBars.length > prevLen && prevLen > 0 && tailTime === lastTailTimeRef.current;
      const rangeBefore = historyPrepend ? chart.timeScale().getVisibleLogicalRange() : null;

      const resetPriceScale = () => {
        try {
          chart.priceScale("right").applyOptions({ autoScale: true, scaleMargins: { top: 0.2, bottom: 0.2 } });
          chart.timeScale().fitContent();
          applyLiveDefaults(chart);
        } catch {
          /* ignore */
        }
      };

      if (mainKindRef.current === "line") {
        const lineData = toLwcLine(candles, chartType, tfId);
        if (tailTick && lineData.length) main.update(lineData[lineData.length - 1]);
        else {
          main.setData(lineData);
          if (historyPrepend && rangeBefore) {
            const added = lwcBars.length - prevLen;
            chart.timeScale().setVisibleLogicalRange({ from: rangeBefore.from + added, to: rangeBefore.to + added });
          } else resetPriceScale();
        }
      } else if (tailTick) {
        main.update(lwcBars[lwcBars.length - 1]);
      } else {
        main.setData(lwcBars);
        if (historyPrepend && rangeBefore) {
          const added = lwcBars.length - prevLen;
          chart.timeScale().setVisibleLogicalRange({ from: rangeBefore.from + added, to: rangeBefore.to + added });
        } else resetPriceScale();
      }

      if (forceFull) resetPriceScale();

      applyMainSeriesPriceLabelOff(main);
      syncLastBarPriceLine(main);
      lastDataLenRef.current = lwcBars.length;
      lastTailTimeRef.current = tailTime;
    },
    [lwcBars, candles, chartType, tfId, syncLastBarPriceLine],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let alive = true;
    const chartH = Math.max(240, height);
    el.style.height = `${chartH}px`;
    const chart = createChart(el, {
      autoSize: true,
      width: el.clientWidth || undefined,
      height: chartH,
      layout: {
        background: { type: ColorType.Solid, color: TERMINAL.chartBg },
        textColor: TERMINAL.muted,
        fontSize: 11,
        attributionLogo: false,
        padding: { left: 4, right: 4 },
      },
      grid: {
        vertLines: { color: TERMINAL.axis },
        horzLines: { color: TERMINAL.axis },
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
      rightPriceScale: { autoScale: true, scaleMargins: { top: 0.2, bottom: 0.2 }, borderVisible: true },
      timeScale: {
        rightOffset: CHART_RIGHT_OFFSET,
        barSpacing: 7,
        minBarSpacing: 1,
        fixLeftEdge: false,
        fixRightEdge: false,
        lockVisibleTimeRangeOnResize: false,
        shiftVisibleRangeOnNewBar: true,
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: makeTickMarkFormatter(),
      },
      crosshair: { mode: CrosshairMode.Normal },
      localization: {
        locale: "ru-RU",
        priceFormatter: (p) => formatPrice(p, tickSize),
      },
    });

    chartRef.current = chart;
    el.style.touchAction = "none";
    setMainSeriesType(chart, chartType);
    pushMainData(chart, mainSeriesRef.current, true);
    syncIndicators(chart);

    const onRange = (range) => {
      if (!alive || chartRef.current !== chart) return;
      const main = mainSeriesRef.current;
      if (!range || !main) return;
      const data = main.data();
      const last = data.length - 1;
      if (last < 0) return;
      const visible = range.to - range.from;
      const maxTo = last + Math.max(8, visible * 0.3);
      if (range.to > maxTo) {
        chart.timeScale().setVisibleLogicalRange({ from: maxTo - visible, to: maxTo });
        return;
      }
      setShowNow(Math.max(0, last - Math.floor(range.to)) > 0);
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
    rangeHandlerRef.current = onRange;
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange);

    const onCross = (param) => {
      if (!alive || chartRef.current !== chart) return;
      const main = mainSeriesRef.current;
      if (!param?.time || !main) {
        setLegend(null);
        return;
      }
      const bar = param.seriesData.get(main);
      if (!bar) {
        setLegend(null);
        return;
      }
      const t = param.time;
      const base = "value" in bar
        ? { t, o: bar.value, h: bar.value, l: bar.value, c: bar.value, v: null }
        : { t, o: bar.open, h: bar.high, l: bar.low, c: bar.close, v: null };
      const idx = lwcBars.findIndex((b) => b.time === t);
      const raw = idx >= 0 ? deduped[idx] : deduped[deduped.length - 1];
      base.v = raw?.v;
      const extras = {};
      const pick = (arr, key, label, color) => {
        const pt = arr?.find((x) => x.time === t);
        if (pt) extras[key] = { label, color, value: pt.value };
      };
      const ind = indRef.current;
      const pack = indPackRef.current;
      if (ind.ma7) pick(pack.ma7, "ma7", "MA7", TERMINAL.ma7);
      if (ind.ma14) pick(pack.ma14, "ma14", "MA14", TERMINAL.ma14);
      if (ind.ma28) pick(pack.ma28, "ma28", "MA28", "#F97316");
      if (ind.ema12) pick(pack.ema12, "ema12", "EMA12", "#A78BFA");
      if (ind.vwap) pick(pack.vwap, "vwap", "VWAP", "#E879F9");
      setLegend({ ...base, extras });
    };
    crosshairHandlerRef.current = onCross;
    chart.subscribeCrosshairMove(onCross);

    return () => {
      alive = false;
      try {
        if (rangeHandlerRef.current) {
          chart.timeScale().unsubscribeVisibleLogicalRangeChange(rangeHandlerRef.current);
        }
      } catch {
        /* ignore */
      }
      rangeHandlerRef.current = null;
      try {
        if (crosshairHandlerRef.current) {
          chart.unsubscribeCrosshairMove(crosshairHandlerRef.current);
        }
      } catch {
        /* ignore */
      }
      crosshairHandlerRef.current = null;
      try {
        if (clickHandlerRef.current) {
          chart.unsubscribeClick(clickHandlerRef.current);
        }
      } catch {
        /* ignore */
      }
      clickHandlerRef.current = null;
      try {
        chart.remove();
      } catch {
        /* ignore */
      }
      if (chartRef.current === chart) chartRef.current = null;
      mainSeriesRef.current = null;
      volSeriesRef.current = null;
      overlayRefs.current = [];
    };
    // height намеренно не в deps: иначе при измерении контейнера график пересоздаётся и «плывёт»
  }, [resetKey, seriesKey, tickSize]);

  useEffect(() => {
    const el = containerRef.current;
    const chart = chartRef.current;
    const chartH = Math.max(240, height);
    if (el) el.style.height = `${chartH}px`;
    if (!chart || !el) return;
    try {
      chart.applyOptions({ height: chartH, width: el.clientWidth || undefined });
    } catch {
      /* ignore */
    }
  }, [height]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return undefined;
    const applyTheme = () => {
      invalidateTerminalTheme();
      try {
        chart.applyOptions({
          layout: {
            background: { type: ColorType.Solid, color: TERMINAL.chartBg },
            textColor: TERMINAL.muted,
            fontSize: 11,
          },
          grid: {
            vertLines: { color: "rgba(148, 163, 184, 0.08)" },
            horzLines: { color: "rgba(148, 163, 184, 0.08)" },
          },
        });
      } catch {
        /* ignore */
      }
    };
    applyTheme();
    const root = document.querySelector(".app");
    const obs = new MutationObserver(applyTheme);
    if (root) obs.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, [resetKey, seriesKey]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      chart.priceScale("right");
    } catch {
      return;
    }
    if (mainKindRef.current !== chartType) {
      setMainSeriesType(chart, chartType);
      pushMainData(chart, mainSeriesRef.current, true);
      syncIndicators(chart);
      return;
    }
    pushMainData(chart, mainSeriesRef.current, false);
    syncIndicators(chart);
    syncPriceLines(mainSeriesRef.current);
    try {
      setAutoScale(Boolean(chart.priceScale("right").options().autoScale));
    } catch {
      /* ignore */
    }
  }, [lwcBars, chartType, setMainSeriesType, pushMainData, syncIndicators, syncPriceLines, indPack]);

  useEffect(() => {
    chartRef.current?.timeScale().applyOptions({ tickMarkFormatter: makeTickMarkFormatter() });
  }, [tfId]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !lwcBars.length) return;
    requestAnimationFrame(() => applyLiveDefaults(chart));
  }, [tfId, lwcBars.length]);

  useEffect(() => {
    syncPriceLines(mainSeriesRef.current);
    syncLastBarPriceLine(mainSeriesRef.current);
  }, [levels, userLines, syncPriceLines, syncLastBarPriceLine]);

  useEffect(() => {
    const chart = chartRef.current;
    const main = mainSeriesRef.current;
    if (!chart || !main) return;
    if (clickHandlerRef.current) chart.unsubscribeClick(clickHandlerRef.current);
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
    return () => chart.unsubscribeClick(handler);
  }, [drawHLineMode, onAddUserLine]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const HIT_PX = 14;

    const findHit = (clientY) => {
      const main = mainSeriesRef.current;
      if (!main || !levelLinesRef.current.length) return null;
      const rect = el.getBoundingClientRect();
      const y = clientY - rect.top;
      for (const item of levelLinesRef.current) {
        try {
          const coord = main.priceToCoordinate(item.level.price);
          if (coord != null && Math.abs(y - coord) < HIT_PX) return item;
        } catch { /* series destroyed */ }
      }
      return null;
    };

    const onDown = (e) => {
      if (drawHLineMode) return;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const hit = findHit(clientY);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      haptic("medium");
      dragStateRef.current = {
        level: hit.level,
        priceLine: hit.priceLine,
        originalPrice: hit.level.price,
        currentPrice: hit.level.price,
      };
      hit.priceLine.applyOptions({
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
      });
      const chart = chartRef.current;
      if (chart) {
        chart.applyOptions({ handleScroll: false, handleScale: false });
      }
    };

    const onMove = (e) => {
      if (!dragStateRef.current) return;
      e.preventDefault();
      const main = mainSeriesRef.current;
      if (!main) return;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const rect = el.getBoundingClientRect();
      try {
        const price = main.coordinateToPrice(clientY - rect.top);
        if (price > 0) {
          dragStateRef.current.priceLine.applyOptions({ price });
          dragStateRef.current.currentPrice = price;
        }
      } catch { /* ignore */ }
    };

    const onUp = () => {
      const ds = dragStateRef.current;
      if (!ds) return;
      dragStateRef.current = null;
      ds.priceLine.applyOptions({
        price: ds.originalPrice,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
      });
      const chart = chartRef.current;
      if (chart) {
        chart.applyOptions({
          handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
          handleScale: { axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: true, price: true }, mouseWheel: true, pinch: true },
        });
      }
      if (ds.currentPrice > 0 && Math.abs(ds.currentPrice - ds.originalPrice) / ds.originalPrice > 0.0005) {
        haptic("light");
        onLevelDragEndRef.current?.(ds.level, ds.currentPrice);
      }
    };

    el.addEventListener("mousedown", onDown, { capture: true });
    el.addEventListener("touchstart", onDown, { capture: true, passive: false });
    document.addEventListener("mousemove", onMove);
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("mouseup", onUp);
    document.addEventListener("touchend", onUp);
    return () => {
      el.removeEventListener("mousedown", onDown, { capture: true });
      el.removeEventListener("touchstart", onDown, { capture: true });
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("touchend", onUp);
      if (dragStateRef.current) {
        dragStateRef.current = null;
        const chart = chartRef.current;
        if (chart) {
          chart.applyOptions({
            handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
            handleScale: { axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: true, price: true }, mouseWheel: true, pinch: true },
          });
        }
      }
    };
  }, [resetKey, seriesKey, drawHLineMode]);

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
  const lastRaw = deduped.length ? deduped[deduped.length - 1] : null;
  const shown =
    legend ??
    (lastBar
      ? {
          t: lastBar.time,
          o: lastBar.open,
          h: lastBar.high,
          l: lastBar.low,
          c: lastBar.close,
          v: lastRaw?.v,
          extras: {},
        }
      : null);

  return (
    <div className="relative h-full w-full select-none" style={{ background: TERMINAL.chartBg, touchAction: "none" }}>
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-10 ${kitUi ? "px-3 pt-1" : "px-2 py-1"}`}
        style={{ color: TERMINAL.muted, background: "linear-gradient(to bottom, color-mix(in srgb, var(--bg) 92%, transparent) 70%, transparent)" }}
      >
        <div
          className={
            kitUi
              ? "ohlc min-h-[22px] w-full"
              : "flex min-h-[22px] w-full flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-medium tabular-nums"
          }
        >
          {shown ? (
            <>
              {kitUi ? (
                <>
                  <span className="mu">{timeLabelFromSec(typeof shown.t === "number" ? shown.t : shown.t, tfId)}</span>
                  <span>
                    О <b>{formatPrice(shown.o, tickSize)}</b>
                  </span>
                  <span>
                    М <b>{formatPrice(shown.h, tickSize)}</b>
                  </span>
                  <span>
                    Мин <b>{formatPrice(shown.l, tickSize)}</b>
                  </span>
                  <span>
                    З <b>{formatPrice(shown.c, tickSize)}</b>
                  </span>
                  {shown.v != null ? (
                    <span>
                      V <b>{formatCompact(shown.v)}</b>
                    </span>
                  ) : null}
                </>
              ) : (
                <>
                  <span>{timeLabelFromSec(typeof shown.t === "number" ? shown.t : shown.t, tfId)}</span>
                  <span>{formatPrice(shown.o, tickSize)}</span>
                  <span>{formatPrice(shown.h, tickSize)}</span>
                  <span>{formatPrice(shown.l, tickSize)}</span>
                  <span style={{ color: TERMINAL.text }}>{formatPrice(shown.c, tickSize)}</span>
                  {shown.v != null ? <span>V {formatCompact(shown.v)}</span> : null}
                </>
              )}
              {shown.extras
                ? Object.values(shown.extras).map((x) => (
                    <span key={x.label} style={{ color: x.color }}>
                      {x.label} {fmtPrice(x.value)}
                    </span>
                  ))
                : null}
            </>
          ) : (
            <span style={{ color: TERMINAL.dim }}>Свечной график</span>
          )}
        </div>
      </div>

      {(loading || historyLoading) && !lwcBars.length ? (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          style={{ background: "color-mix(in srgb, var(--bg) 82%, transparent)" }}
        >
          <span className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-slate-600 border-t-accent" />
        </div>
      ) : null}

      {historyLoading && lwcBars.length ? (
        <div className="pointer-events-none absolute left-2 top-8 z-20 flex items-center gap-1 rounded bg-black/50 px-2 py-0.5 text-[9px] text-slate-300">
          <span className="inline-block h-3 w-3 animate-spin rounded-full border border-slate-500 border-t-accent" />
          История…
        </div>
      ) : null}

      <div ref={containerRef} className="w-full" style={{ height: Math.max(240, height), touchAction: "none" }} />

      {kitUi && chartInd?.macd && indPack.macdHist.length ? (
        <span
          className="pointer-events-none absolute left-3 z-20 lbl t10 mu"
          style={{ top: chartInd?.rsi && indPack.rsi.length ? "calc(100% - 142px)" : "calc(100% - 72px)" }}
        >
          MACD
        </span>
      ) : null}
      {kitUi && chartInd?.rsi && indPack.rsi.length ? (
        <span
          className="pointer-events-none absolute left-1 z-30 rounded px-1 py-0.5 text-[10px] font-medium leading-none text-[var(--mu)]"
          style={{ top: "calc(100% - 74px)", background: "var(--bg)" }}
        >
          RSI 14
        </span>
      ) : null}

      <button
        type="button"
        aria-label="Автомасштаб цены"
        className="absolute z-20 rounded-md border px-1.5 py-0.5 text-[11px] font-bold shadow-sm"
        style={{
          left: 6,
          bottom: 36,
          borderColor: autoScale ? TERMINAL.ma14 : TERMINAL.borderSolid,
          background: autoScale ? "rgba(59, 130, 246, 0.35)" : TERMINAL.chip,
          color: autoScale ? TERMINAL.text : TERMINAL.muted,
          touchAction: "manipulation",
        }}
        onClick={enableAutoScale}
      >
        A
      </button>

      <div className={`flex flex-wrap justify-end gap-1 pb-1 ${kitUi ? "px-3" : "px-1"}`} style={{ touchAction: "manipulation" }}>
        {showNow ? (
          <button
            type="button"
            className={kitUi ? "now-btn" : "rounded px-2.5 py-1 text-[11px] font-semibold"}
            style={kitUi ? { touchAction: "manipulation" } : { ...chartChip(true), touchAction: "manipulation" }}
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
