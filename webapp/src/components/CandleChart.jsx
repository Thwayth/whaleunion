// График в стиле Bybit: свечи, MA, объём, зум и линейка измерения.

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice } from "../data/markets";
import {
  nearHistoryLeft,
  barIndexAtPlotX,
  chartWindow,
  clampPan,
  globalBarIndex,
  maxPan,
  panShiftFromDrag,
  sma,
  tfMs,
  ZOOM_MAX,
  ZOOM_MIN,
  zoomAtBarIndex,
} from "../lib/chartMath";
import { bollinger, ema, macd as macdSeries, parabolicSar, rsi as rsiSeries } from "../lib/chartIndicators";
import {
  autoPriceRange,
  formatAxisPrice,
  niceTicksByPixels,
  panPriceDomain,
  priceToY,
  isDomainSane,
  resolvePriceDomain,
  scaleDomainByDrag,
  yToPrice,
} from "../lib/chartPriceScale";
import { sanitizeCandles } from "../lib/chartCandleSanitize";
import { clampZoom, DEFAULT_TIME_ZOOM, zoomFromTimeDrag } from "../lib/chartTimeScale";
import { duration as fmtDuration } from "../lib/format";
import { toHeikinAshi } from "../lib/heikinAshi";
import { haptic } from "../lib/telegram";
import { vwap as vwapSeries } from "../lib/chartIndicators";
import ChartIndicatorToggles, { loadChartInd } from "./chart/ChartIndicatorToggles";
import { TERMINAL } from "./terminal/terminalTheme";

const DEFAULT_ZOOM = DEFAULT_TIME_ZOOM;
const AXIS_BTN_H = 22;
const SVG_TIME_PAD = 18;

function chartHitZone(px, py, plotW, pricePaneBottom, timeY0, svgH) {
  if (px >= plotW && py < pricePaneBottom - AXIS_BTN_H) return "priceAxis";
  if (px >= plotW && py >= pricePaneBottom - AXIS_BTN_H && py < pricePaneBottom) return "priceAuto";
  if (px >= plotW && py >= pricePaneBottom && py < timeY0) return "priceAxisTail";
  if (py >= timeY0 && py <= svgH) return "timeAxis";
  if (px <= plotW && py <= pricePaneBottom) return "plotPrice";
  if (px <= plotW) return "plot";
  return "other";
}

const UP = TERMINAL.up;
const DOWN = TERMINAL.down;
const GRID = TERMINAL.grid;
const AXIS = TERMINAL.axis;
const CROSS = TERMINAL.cross;
const MA7 = TERMINAL.ma7;
const MA14 = TERMINAL.ma14;
const MA28 = "#F97316";
const EMA12 = "#A78BFA";

const DEFAULT_H = 240;

function layout(height = DEFAULT_H, ind = {}) {
  const h = height || DEFAULT_H;
  const macdH = ind.macd ? Math.max(50, Math.round(h * 0.14)) : 0;
  const rsiH = ind.rsi ? Math.max(46, Math.round(h * 0.12)) : 0;
  const core = h - macdH - rsiH;
  const volBand = Math.max(52, Math.round(core * 0.2));
  const volTop = core - volBand;
  const priceH = volTop;
  const macdTop = ind.macd ? core + 4 : 0;
  const macdBottom = ind.macd ? core + macdH - 4 : core;
  const rsiTop = ind.rsi ? (ind.macd ? macdBottom + 4 : core + 4) : 0;
  const rsiBottom = ind.rsi ? h - 16 : core;
  return {
    H: h,
    CORE: core,
    PRICE_H: priceH,
    VOL_TOP: volTop,
    MACD_TOP: macdTop,
    MACD_BOTTOM: macdBottom,
    HAS_MACD: !!ind.macd,
    RSI_TOP: rsiTop,
    RSI_BOTTOM: rsiBottom,
    HAS_RSI: !!ind.rsi,
  };
}

function candleCountdown(candleOpenTime, tfId, nowMs) {
  const ms = tfMs(tfId);
  const left = Math.max(0, candleOpenTime + ms - nowMs);
  const sec = Math.floor(left / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
const AXIS_W = 68;
const PAD_TOP = 14;
const TARGET_VISIBLE_BARS = 100;

function timeLabel(t, tfId) {
  const d = new Date(t);
  if (tfId === "1d") return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
  return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

function fmtVol(v) {
  if (!(v > 0)) return "—";
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(2)}K`;
  return v.toFixed(2);
}

function chartChip(active) {
  return {
    background: active ? "rgba(59, 130, 246, 0.22)" : TERMINAL.chip,
    color: active ? TERMINAL.text : TERMINAL.muted,
  };
}

/** Диапазон цены по видимым свечам: без «хвостов» flash-crash, если они раздувают шкалу. */
function viewPriceExtents(view) {
  if (!view.length) return { lo: 0, hi: 1 };
  const wickLo = Math.min(...view.map((c) => c.l));
  const wickHi = Math.max(...view.map((c) => c.h));
  const cMin = Math.min(...view.map((c) => c.c));
  const cMax = Math.max(...view.map((c) => c.c));
  const closeSpan = Math.max(cMax - cMin, cMax * 0.0003);
  const wickSpan = wickHi - wickLo;
  if (wickSpan > closeSpan * 2.8) {
    const pad = closeSpan * 0.14;
    return { lo: cMin - pad, hi: cMax + pad };
  }
  const pad = wickSpan * 0.08 || cMax * 0.0002;
  return { lo: wickLo - pad, hi: wickHi + pad };
}

/** TP/SL далеко от рынка не должны сжимать свечи к краю шкалы. */
function expandDomainWithNearbyPrices(min, max, prices, marginFactor = 0.42) {
  const span = max - min || Math.max(max * 0.001, 1);
  const margin = span * marginFactor;
  let lo = min;
  let hi = max;
  for (const raw of prices) {
    const p = Number(raw);
    if (!(p > 0)) continue;
    if (p >= min - margin && p <= max + margin) {
      lo = Math.min(lo, p);
      hi = Math.max(hi, p);
    }
  }
  return { lo, hi };
}

function pickTimeMarkIndices(slots, tfId, marks = 5) {
  if (slots.length < 2) return [0];
  const out = [];
  const seen = new Set();
  for (let k = 0; k < marks; k++) {
    const i = Math.round((k / (marks - 1)) * (slots.length - 1));
    const c = slots[i];
    if (!c) continue;
    const lab = timeLabel(c.t, tfId);
    if (seen.has(lab)) continue;
    seen.add(lab);
    out.push(i);
  }
  if (!out.length) {
    out.push(0);
    if (slots.length > 1) out.push(slots.length - 1);
  }
  return out;
}

function CandleChart({
  candles,
  tfId,
  levels = [],
  height,
  seriesKey,
  resetKey,
  loadOlder,
  historyLoading = false,
  hasMoreHistory = true,
  livePrice,
  markPrice,
  chartInd,
  onChartIndChange,
  hideIndToggles = false,
  chartType = "candle",
  onLevelDragEnd,
  userLines = [],
  drawHLineMode = false,
  onAddUserLine,
  onToggleDraw,
}) {
  const [indInternal, setIndInternal] = useState(loadChartInd);
  const ind = chartInd ?? indInternal;
  const setInd = onChartIndChange ?? setIndInternal;
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const { H, PRICE_H, VOL_TOP, CORE, MACD_TOP, MACD_BOTTOM, HAS_MACD, RSI_TOP, RSI_BOTTOM, HAS_RSI } = layout(height, ind);
  const priceHRef = useRef(PRICE_H);
  priceHRef.current = PRICE_H;
  const timeAxisY0 = H;
  const wrapRef = useRef(null);
  const chartAreaRef = useRef(null);
  const pinchRef = useRef(null);
  const [width, setWidth] = useState(360);
  const [hover, setHover] = useState(null);
  const [crossPrice, setCrossPrice] = useState(null);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [pan, setPan] = useState(0);
  const [autoScale, setAutoScale] = useState(true);
  const [manualDomain, setManualDomain] = useState(null);
  const autoScaleRef = useRef(true);
  const manualDomainRef = useRef(null);
  const domainRafRef = useRef(0);
  const domainLiveRef = useRef({ min: 0, max: 1 });
  const autoDomainStableRef = useRef({ key: "", min: 0, max: 1 });
  autoScaleRef.current = autoScale;
  manualDomainRef.current = manualDomain;
  const priceAxisDrag = useRef(null);
  const timeAxisDrag = useRef(null);
  const pricePinchRef = useRef(null);
  const dblTapRef = useRef({ zone: null, at: 0 });
  const [chartCursor, setChartCursor] = useState("default");
  const [rulerMode, setRulerMode] = useState(false);
  const [measure, setMeasure] = useState(null);
  const dragPan = useRef(null);
  const touchPan = useRef(null);
  const longPressRef = useRef(null);
  const touchGestureRef = useRef(null);
  const dragged = useRef(false);
  const historyReqRef = useRef(false);
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  const widthRef = useRef(width);
  panRef.current = pan;
  zoomRef.current = zoom;
  widthRef.current = width;

  const series = useMemo(() => {
    const c = sanitizeCandles(Array.isArray(candles) ? candles : []);
    if (chartType === "heikin") return toHeikinAshi(c);
    return c;
  }, [candles, chartType]);
  const levelDrag = useRef(null);
  const [dragLevelPrice, setDragLevelPrice] = useState(null);

  const commitManualDomain = useCallback((next) => {
    manualDomainRef.current = next;
    autoScaleRef.current = false;
    setAutoScale(false);
    domainLiveRef.current = next;
    if (!domainRafRef.current) {
      domainRafRef.current = requestAnimationFrame(() => {
        setManualDomain(manualDomainRef.current);
        domainRafRef.current = 0;
      });
    }
  }, []);

  const enableAutoScale = useCallback(() => {
    autoScaleRef.current = true;
    autoDomainStableRef.current = { key: "", min: 0, max: 1 };
    setAutoScale(true);
    setManualDomain(null);
    manualDomainRef.current = null;
  }, []);

  const tryScaleDoubleAction = (zone, fn) => {
    const now = Date.now();
    if (dblTapRef.current.zone === zone && now - dblTapRef.current.at < 360) {
      fn();
      dblTapRef.current = { zone: null, at: 0 };
      return true;
    }
    dblTapRef.current = { zone, at: now };
    return false;
  };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = chartAreaRef.current;
    if (!el) return;
    const plotW = () => Math.max(1, widthRef.current - AXIS_W);
    const innerPriceH = () => Math.max(1, priceHRef.current - PAD_TOP);

    const panByDx = (dx) => {
      if (Math.abs(dx) > 1) dragged.current = true;
      const { slotCount } = chartWindow(series, zoomRef.current, panRef.current);
      const shift = panShiftFromDrag(dx, slotCount, plotW());
      if (!shift) return;
      setPan((basePan) => clampPan(basePan + shift, series, zoomRef.current));
    };

    const onTouchStart = (e) => {
      const rect = el.getBoundingClientRect();
      const plot = plotW();
      if (e.touches.length === 1 && !rulerMode) {
        const px = e.touches[0].clientX - rect.left;
        const py = e.touches[0].clientY - rect.top;
        touchPan.current = {
          xPrev: e.touches[0].clientX,
          y0: e.touches[0].clientY,
          domain0: { ...domainLiveRef.current },
          horiz: false,
        };
        touchGestureRef.current = null;
        if (px <= plot && py <= priceHRef.current) {
          longPressRef.current = setTimeout(() => {
            const i = barIndexAtPlotX(
              chartWindow(series, zoomRef.current, panRef.current).windowStart,
              chartWindow(series, zoomRef.current, panRef.current).slotCount,
              plot,
              px,
            );
            setHover(i);
            haptic("light");
          }, 420);
        }
      }
      if (e.touches.length === 2) {
        const x0 = e.touches[0].clientX - rect.left;
        const x1 = e.touches[1].clientX - rect.left;
        const onPriceAxis = x0 > plot && x1 > plot;
        if (onPriceAxis) {
          const dy0 = Math.abs(e.touches[0].clientY - e.touches[1].clientY) || 1;
          const { min, max } = domainLiveRef.current;
          pricePinchRef.current = {
            dy0,
            min,
            max,
            anchor: (min + max) / 2,
          };
          pinchRef.current = null;
        } else {
          const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
          const d0 = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY,
          );
          const w0 = chartWindow(series, zoomRef.current, panRef.current);
          const si = barIndexAtPlotX(w0.windowStart, w0.slotCount, plot, Math.max(0, Math.min(plot, cx)));
          const anchor = globalBarIndex(w0.windowStart, si);
          pinchRef.current = { d0, z0: zoomRef.current, pan0: panRef.current, anchor };
          pricePinchRef.current = null;
        }
        e.preventDefault();
      }
    };
    const onTouchMove = (e) => {
      if (e.touches.length === 1 && touchPan.current && !rulerMode) {
        const x = e.touches[0].clientX;
        const y = e.touches[0].clientY;
        const dx = x - touchPan.current.xPrev;
        const dy = y - touchPan.current.y0;
        const px = x - el.getBoundingClientRect().left;
        const py = y - el.getBoundingClientRect().top;
        const plot = plotW();
        if (longPressRef.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
          clearTimeout(longPressRef.current);
          longPressRef.current = null;
        }
        const onPriceAxis = px > plot;
        if (!onPriceAxis) {
          if (!touchGestureRef.current && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
            touchGestureRef.current = Math.abs(dx) >= Math.abs(dy) ? "horiz" : "vert";
          }
          if (touchGestureRef.current === "vert") {
            touchPan.current = null;
            return;
          }
        }
        if (onPriceAxis || touchGestureRef.current === "horiz" || touchPan.current.horiz) {
          e.preventDefault();
          touchPan.current.horiz = true;
        }
        touchPan.current.xPrev = x;
        if (Math.abs(dx) > 1 && (onPriceAxis || touchGestureRef.current === "horiz")) {
          dragged.current = true;
          if (!onPriceAxis) panByDx(dx);
        }
        if (
          onPriceAxis &&
          py <= priceHRef.current &&
          !autoScaleRef.current &&
          Math.abs(dy) > Math.abs(dx) * 0.6 &&
          Math.abs(dy) > 4
        ) {
          e.preventDefault();
          dragged.current = true;
          const base = touchPan.current.domain0;
          const refLo = Math.min(...(series.slice(-80).map((c) => c.l) || [base.min]));
          const refHi = Math.max(...(series.slice(-80).map((c) => c.h) || [base.max]));
          const next = panPriceDomain(base.min, base.max, dy, innerPriceH(), refLo, refHi);
          if (isDomainSane(next.min, next.max, refLo, refHi)) commitManualDomain(next);
        }
      }
      if (e.touches.length === 2 && pricePinchRef.current) {
        e.preventDefault();
        const dy = Math.abs(e.touches[0].clientY - e.touches[1].clientY) || 1;
        const ratio = dy / pricePinchRef.current.dy0;
        const span0 = pricePinchRef.current.max - pricePinchRef.current.min;
        const span = span0 * ratio;
        const center = pricePinchRef.current.anchor;
        const refLo = Math.min(...series.slice(-80).map((c) => c.l));
        const refHi = Math.max(...series.slice(-80).map((c) => c.h));
        const pseudo = scaleDomainByDrag(
          pricePinchRef.current.min,
          pricePinchRef.current.max,
          (ratio - 1) * 80,
          center,
          refLo,
          refHi,
        );
        if (isDomainSane(pseudo.min, pseudo.max, refLo, refHi)) commitManualDomain(pseudo);
        dragged.current = true;
      }
      if (e.touches.length === 2 && pinchRef.current) {
        e.preventDefault();
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
        const ratio = d / pinchRef.current.d0;
        const nz = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, pinchRef.current.z0 * ratio));
        const next = zoomAtBarIndex(series, pinchRef.current.z0, pinchRef.current.pan0, pinchRef.current.anchor, nz);
        zoomRef.current = next.zoom;
        panRef.current = next.pan;
        setZoom(next.zoom);
        setPan(next.pan);
      }
    };
    const onTouchEnd = () => {
      if (longPressRef.current) {
        clearTimeout(longPressRef.current);
        longPressRef.current = null;
      }
      if (touchGestureRef.current !== "horiz") {
        setHover(null);
        setCrossPrice(null);
      }
      touchPan.current = null;
      touchGestureRef.current = null;
      pinchRef.current = null;
      pricePinchRef.current = null;
    };
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [series, rulerMode, width, commitManualDomain]);

  const pairResetKey = resetKey ?? seriesKey?.split(":")[0] ?? seriesKey;

  useEffect(() => {
    const n = series.length;
    const z = n > TARGET_VISIBLE_BARS ? clampZoom(n / TARGET_VISIBLE_BARS) : DEFAULT_ZOOM;
    setZoom(z);
    zoomRef.current = z;
    setPan(0);
    panRef.current = 0;
    enableAutoScale();
    setMeasure(null);
    setRulerMode(false);
    setHover(null);
    setCrossPrice(null);
    autoDomainStableRef.current = { key: "", min: 0, max: 1 };
  }, [pairResetKey, enableAutoScale, series.length]);

  useEffect(() => {
    enableAutoScale();
    autoDomainStableRef.current = { key: "", min: 0, max: 1 };
  }, [tfId, enableAutoScale]);

  const closesAll = useMemo(() => series.map((c) => c.c), [series]);
  const volsAll = useMemo(() => series.map((c) => c.v), [series]);
  const ma7All = useMemo(() => sma(closesAll, 7), [closesAll]);
  const ma14All = useMemo(() => sma(closesAll, 14), [closesAll]);
  const ma28All = useMemo(() => sma(closesAll, 28), [closesAll]);
  const ema12All = useMemo(() => ema(closesAll, 12), [closesAll]);
  const bollAll = useMemo(() => bollinger(closesAll, 20, 2), [closesAll]);
  const macdAll = useMemo(() => macdSeries(closesAll), [closesAll]);
  const rsiAll = useMemo(() => rsiSeries(closesAll, 14), [closesAll]);
  const highsAll = useMemo(() => series.map((c) => c.h), [series]);
  const lowsAll = useMemo(() => series.map((c) => c.l), [series]);
  const sarAll = useMemo(() => parabolicSar(highsAll, lowsAll), [highsAll, lowsAll]);
  const volMa5 = useMemo(() => sma(volsAll, 5), [volsAll]);
  const volMa10 = useMemo(() => sma(volsAll, 10), [volsAll]);
  const vwapAll = useMemo(() => vwapSeries(series), [series]);

  const win = useMemo(() => chartWindow(series, zoom, pan), [series, zoom, pan]);
  const { start, slots, slotCount, windowStart, view } = win;

  useEffect(() => {
    if (!loadOlder || !hasMoreHistory || historyLoading || historyReqRef.current) return;
    if (!nearHistoryLeft(series, zoom, pan, 100)) return;
    historyReqRef.current = true;
    loadOlder()
      .then((added) => {
        if (added > 0) setPan((p) => p + added);
      })
      .finally(() => {
        historyReqRef.current = false;
      });
  }, [series, zoom, pan, loadOlder, hasMoreHistory, historyLoading]);

  const geo = useMemo(() => {
    if (!slotCount || !view.length) {
      return null;
    }
    const plotW = width - AXIS_W;
    const { lo, hi } = viewPriceExtents(view);
    let min = lo;
    let max = hi;
    const mark = ind.mark && markPrice > 0 ? markPrice : null;
    const near = expandDomainWithNearbyPrices(min, max, [
      mark,
      ...levels.map((l) => l?.price),
    ]);
    min = near.lo;
    max = near.hi;
    const refLo = Math.min(...view.map((c) => c.l));
    const refHi = Math.max(...view.map((c) => c.h));
    const auto = autoPriceRange(min, max, 0.15);
    let domain = resolvePriceDomain(autoScale, manualDomain, auto);
    if (!isDomainSane(domain.min, domain.max, refLo, refHi)) {
      domain = auto;
      if (!autoScale) {
        queueMicrotask(() => enableAutoScale());
      }
    }
    min = domain.min;
    max = domain.max;
    domainLiveRef.current = { min, max };
    const y = (p) => priceToY(p, min, max, PAD_TOP, PRICE_H);
    const slot = plotW / slotCount;
    const body = Math.max(2, Math.min(10, slot * 0.7));
    const x = (i) => i * slot + slot / 2;
    const gi = (i) => globalBarIndex(windowStart, i);
    const vmax = Math.max(...view.map((c) => c.v), 1e-9);
    const vy = (v) => CORE - 4 - (v / vmax) * (CORE - 4 - VOL_TOP);
    const priceAt = (py) => yToPrice(py, min, max, PAD_TOP, PRICE_H);
    const ma7 = slots.map((_, i) => ma7All[gi(i)]);
    const ma14 = slots.map((_, i) => ma14All[gi(i)]);
    const ma28 = slots.map((_, i) => ma28All[gi(i)]);
    const ema12 = slots.map((_, i) => ema12All[gi(i)]);
    const bollMid = slots.map((_, i) => bollAll.mid[gi(i)]);
    const bollUp = slots.map((_, i) => bollAll.upper[gi(i)]);
    const bollLo = slots.map((_, i) => bollAll.lower[gi(i)]);
    const macdLine = slots.map((_, i) => macdAll.line[gi(i)]);
    const macdSig = slots.map((_, i) => macdAll.signal[gi(i)]);
    const macdHist = slots.map((_, i) => macdAll.hist[gi(i)]);
    const rsiVals = slots.map((_, i) => rsiAll[gi(i)]);
    const sarVals = slots.map((_, i) => sarAll[gi(i)]);
    const vMa5 = slots.map((_, i) => volMa5[gi(i)]);
    const vMa10 = slots.map((_, i) => volMa10[gi(i)]);
    const vwapVals = slots.map((_, i) => vwapAll[gi(i)]);
    let macdMax = 1e-9;
    if (HAS_MACD) {
      for (const v of macdHist) if (v != null) macdMax = Math.max(macdMax, Math.abs(v));
      for (const v of macdLine) if (v != null) macdMax = Math.max(macdMax, Math.abs(v));
    }
    const myMacd = (v) => {
      const mid = (MACD_TOP + MACD_BOTTOM) / 2;
      const half = (MACD_BOTTOM - MACD_TOP) * 0.44;
      return mid - (v / macdMax) * half;
    };
    const myRsi = (v) => {
      const top = RSI_TOP + 8;
      const bot = RSI_BOTTOM - 6;
      return bot - (v / 100) * (bot - top);
    };
    return {
      plotW,
      slotCount,
      windowStart,
      slots,
      min,
      max,
      y,
      slot,
      body,
      x,
      gi,
      vy,
      priceAt,
      ticks: niceTicksByPixels(min, max, PRICE_H, PAD_TOP),
      ma7,
      ma14,
      ma28,
      ema12,
      bollMid,
      bollUp,
      bollLo,
      macdLine,
      macdSig,
      macdHist,
      myMacd,
      macdMax,
      rsiVals,
      sarVals,
      myRsi,
      vMa5,
      vMa10,
      vwapVals,
    };
  }, [
    view,
    width,
    ma7All,
    ma14All,
    ma28All,
    ema12All,
    bollAll,
    macdAll,
    volMa5,
    volMa10,
    vwapAll,
    start,
    slotCount,
    windowStart,
    slots,
    H,
    CORE,
    PRICE_H,
    VOL_TOP,
    MACD_TOP,
    MACD_BOTTOM,
    HAS_MACD,
    RSI_TOP,
    RSI_BOTTOM,
    HAS_RSI,
    seriesKey,
    autoScale,
    manualDomain,
    livePrice,
    markPrice,
    levels,
    ind.boll,
    ind.mark,
    rsiAll,
    sarAll,
  ]);

  if (!geo || !view.length) {
    return (
      <div className="py-12 text-center text-xs" style={{ color: TERMINAL.muted }}>
        Нет данных графика
      </div>
    );
  }

  let lastSlotIdx = slots.length - 1;
  while (lastSlotIdx >= 0 && !slots[lastSlotIdx]) lastSlotIdx--;
  const last = lastSlotIdx >= 0 ? slots[lastSlotIdx] : view[view.length - 1];
  const marketPx = livePrice > 0 ? livePrice : last?.c ?? 0;
  const marketUp = marketPx >= (last?.o ?? marketPx);
  const atLiveEdge = pan <= 1 && pan >= -2;
  const activeIdx = hover != null ? hover : Math.max(0, lastSlotIdx);
  const shown = slots[activeIdx] ?? last;

  const indexAt = (px) => barIndexAtPlotX(geo.windowStart, geo.slotCount, geo.plotW, px);
  const isLiveSlot = (i) => geo.gi(i) === series.length - 1;

  const onPointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (px > geo.plotW) {
      setHover(null);
      setCrossPrice(null);
      return;
    }
    const i = indexAt(px);
    setHover(slots[i] ? i : null);
    if (py >= PAD_TOP && py <= VOL_TOP - 2) {
      const p = geo.priceAt(py);
      if (Number.isFinite(p) && p > 0 && p >= geo.min * 0.5 && p <= geo.max * 2) setCrossPrice(p);
      else setCrossPrice(null);
    }
    else setCrossPrice(null);
    if (rulerMode && measure?.p1 != null && e.buttons === 1) {
      const p2 = geo.priceAt(Math.min(Math.max(py, PAD_TOP), VOL_TOP - 2));
      setMeasure((m) => ({ ...m, p2, i2: i }));
    }
  };

  const measureReady =
    measure?.p1 > 0 &&
    measure?.p2 != null &&
    (Math.abs(measure.p2 - measure.p1) > measure.p1 * 1e-8 ||
      (measure.i1 != null && measure.i2 != null && measure.i1 !== measure.i2));
  const measurePct = measureReady ? (((measure.p2 - measure.p1) / measure.p1) * 100).toFixed(2) : null;
  const measurePts = measureReady ? measure.p2 - measure.p1 : null;
  const measureBars =
    measureReady && measure?.i1 != null && measure?.i2 != null ? Math.abs(measure.i2 - measure.i1) + 1 : null;
  const measureDurationLabel =
    measureReady && measure?.i1 != null && measure?.i2 != null && slots[measure.i1]?.t && slots[measure.i2]?.t
      ? fmtDuration(Math.round(Math.abs(slots[measure.i2].t - slots[measure.i1].t) / 1000))
      : null;

  const timeMarks = pickTimeMarkIndices(slots, tfId, 5);
  const staleHistory = pan > Math.max(3, Math.floor(maxPan(series, zoom) * 0.02));

  const maPath = (arr, mode = "price") => {
    let d = "";
    arr.forEach((v, i) => {
      if (v == null) return;
      const py =
        mode === "macd" ? geo.myMacd(v) : mode === "rsi" ? geo.myRsi(v) : mode === "vol" ? geo.vy(v) : geo.y(v);
      d += `${d ? " L" : "M"} ${geo.x(i)} ${py}`;
    });
    return d.trim();
  };

  const stopTool = (e) => e.stopPropagation();

  const resetTimeScale = () => {
    haptic("light");
    zoomRef.current = DEFAULT_ZOOM;
    panRef.current = 0;
    setZoom(DEFAULT_ZOOM);
    setPan(0);
  };

  const goLive = () => {
    haptic("light");
    dragged.current = false;
    panRef.current = 0;
    setPan(0);
    setHover(null);
    setMeasure(null);
    setCrossPrice(null);
  };

  const zoomTime = (delta, anchorGlobal = globalBarIndex(windowStart, Math.floor(slotCount / 2))) => {
    setZoom((z) => {
      const nz = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z + delta));
      const next = zoomAtBarIndex(series, z, panRef.current, anchorGlobal, nz);
      panRef.current = next.pan;
      zoomRef.current = next.zoom;
      setPan(next.pan);
      return next.zoom;
    });
  };

  const svgH = H + SVG_TIME_PAD;
  const crossIsLast = hover != null && isLiveSlot(activeIdx);
  const crossPx = crossPrice ?? shown.c;
  const markPx = ind.mark && markPrice > 0 ? markPrice : null;
  const markDiffers = markPx != null && Math.abs(markPx - marketPx) > marketPx * 1e-6;
  const chartBottom = HAS_RSI ? H : HAS_MACD ? MACD_BOTTOM : CORE;

  return (
    <div
      ref={wrapRef}
      className="relative select-none"
      style={{ overscrollBehavior: "contain", background: TERMINAL.chartBg, touchAction: "pan-y" }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 px-2 py-1"
        style={{ color: TERMINAL.muted, background: "linear-gradient(to bottom, rgba(11,17,32,0.92) 70%, transparent)" }}
      >
        <div className="flex min-h-[22px] w-full flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-medium tabular-nums">
        {rulerMode && measureReady ? (
          <span className="text-accent-soft">
            Δ {measurePct.replace(".", ",")}% · {fmtPrice(Math.abs(measurePts))} USDT
            {measureBars != null ? ` · ${measureBars} св.` : ""}
            {measureDurationLabel ? ` · ${measureDurationLabel}` : ""}
          </span>
        ) : shown ? (
          <>
            <span>{timeLabel(shown.t, tfId)}</span>
            <span>{fmtPrice(shown.o)}</span>
            <span>{fmtPrice(shown.h)}</span>
            <span>{fmtPrice(shown.l)}</span>
            <span style={{ color: TERMINAL.text }}>{fmtPrice(shown.c)}</span>
            <span>{fmtVol(shown.v)}</span>
          </>
        ) : (
          <span style={{ color: TERMINAL.dim }}>
            {rulerMode ? "Линейка: перетащите по цене" : "Перекрестие · линейка отдельно"}
          </span>
        )}
        </div>
        {geo && (ind.ma7 || ind.ma14 || ind.ma28) ? (
          <div className="flex flex-wrap gap-x-2 text-[9px] tabular-nums">
            {ind.ma7 && geo.ma7[activeIdx] != null ? (
              <span style={{ color: MA7 }}>MA7 {fmtPrice(geo.ma7[activeIdx])}</span>
            ) : null}
            {ind.ma14 && geo.ma14[activeIdx] != null ? (
              <span style={{ color: MA14 }}>MA14 {fmtPrice(geo.ma14[activeIdx])}</span>
            ) : null}
            {ind.ma28 && geo.ma28[activeIdx] != null ? (
              <span style={{ color: MA28 }}>MA28 {fmtPrice(geo.ma28[activeIdx])}</span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div
        ref={chartAreaRef}
        className="relative mt-6"
        style={{ touchAction: "pan-y", overscrollBehavior: "contain" }}
      >
      {historyLoading ? (
        <div
          className="pointer-events-none absolute left-2 top-8 z-20 flex items-center gap-1 rounded bg-black/50 px-2 py-0.5 text-[9px] text-slate-300"
        >
          <span className="inline-block h-3 w-3 animate-spin rounded-full border border-slate-500 border-t-accent" />
          История…
        </div>
      ) : null}
      <button
        type="button"
        aria-label="Автомасштаб цены"
        className="absolute bottom-7 z-20 rounded-md border px-1.5 py-0.5 text-[11px] font-bold shadow-sm"
        style={{
          right: 6,
          borderColor: autoScale ? TERMINAL.ma14 : TERMINAL.borderSolid,
          background: autoScale ? "rgba(59, 130, 246, 0.35)" : TERMINAL.chip,
          color: autoScale ? TERMINAL.text : TERMINAL.muted,
        }}
        onClick={() => {
          enableAutoScale();
          haptic("light");
        }}
      >
        A
      </button>
      <svg
        width={width}
        height={svgH}
        className="block"
        style={{ touchAction: "pan-y", cursor: chartCursor }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          const zone = chartHitZone(px, py, geo.plotW, VOL_TOP, timeAxisY0, svgH);
          if (zone === "priceAxis" || zone === "priceAxisTail") setChartCursor("ns-resize");
          else if (zone === "timeAxis") setChartCursor("ew-resize");
          else setChartCursor("crosshair");

          if (priceAxisDrag.current && !rulerMode) {
            const dy = e.clientY - priceAxisDrag.current.y;
            priceAxisDrag.current.y = e.clientY;
            if (Math.abs(dy) > 0) {
              dragged.current = true;
              const { refLo, refHi } = priceAxisDrag.current;
              const next = scaleDomainByDrag(
                priceAxisDrag.current.min,
                priceAxisDrag.current.max,
                dy,
                priceAxisDrag.current.anchor,
                refLo,
                refHi,
              );
              if (isDomainSane(next.min, next.max, refLo, refHi)) {
                priceAxisDrag.current.min = next.min;
                priceAxisDrag.current.max = next.max;
                commitManualDomain(next);
              }
            }
            return;
          }
          if (timeAxisDrag.current && !rulerMode) {
            const dx = e.clientX - timeAxisDrag.current.x;
            timeAxisDrag.current.x = e.clientX;
            if (Math.abs(dx) > 0) {
              dragged.current = true;
              const nz = zoomFromTimeDrag(zoomRef.current, dx);
              const anchor = globalBarIndex(windowStart, Math.floor(slotCount / 2));
              const next = zoomAtBarIndex(series, zoomRef.current, panRef.current, anchor, nz);
              zoomRef.current = next.zoom;
              panRef.current = next.pan;
              setZoom(next.zoom);
              setPan(next.pan);
            }
            return;
          }
          if (levelDrag.current && geo) {
            const p = geo.priceAt(Math.min(Math.max(py, PAD_TOP), VOL_TOP - 2));
            levelDrag.current.lastPrice = p;
            setDragLevelPrice({ id: levelDrag.current.level.id, price: p });
            dragged.current = true;
            return;
          }
          if (dragPan.current && !rulerMode && e.pointerType !== "touch") {
            const dx = e.clientX - dragPan.current.x;
            dragPan.current.x = e.clientX;
            if (Math.abs(dx) > 2) {
              dragged.current = true;
              const shift = panShiftFromDrag(dx, geo.slotCount, geo.plotW);
              if (shift) {
                setPan((basePan) => clampPan(basePan + shift, series, zoomRef.current));
              }
            }
          }
          if (zone === "plot" || zone === "plotPrice") onPointer(e);
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
          dragged.current = false;
          const rect = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          const zone = chartHitZone(px, py, geo.plotW, VOL_TOP, timeAxisY0, svgH);

          if (zone === "priceAuto" && e.button === 0) {
            enableAutoScale();
            haptic("light");
            return;
          }
          if ((zone === "priceAxis" || zone === "priceAxisTail") && !rulerMode && e.button === 0) {
            if (
              tryScaleDoubleAction("price", () => {
                enableAutoScale();
                haptic("light");
              })
            ) {
              return;
            }
            const anchor = geo.priceAt(Math.min(Math.max(py, PAD_TOP), VOL_TOP - 1));
            const refLo = Math.min(...view.map((c) => c.l));
            const refHi = Math.max(...view.map((c) => c.h));
            priceAxisDrag.current = { y: e.clientY, min: geo.min, max: geo.max, anchor, refLo, refHi };
            return;
          }
          if (zone === "timeAxis" && !rulerMode && e.button === 0) {
            if (
              tryScaleDoubleAction("time", () => {
                resetTimeScale();
              })
            ) {
              return;
            }
            timeAxisDrag.current = { x: e.clientX };
            return;
          }
          if (rulerMode && e.button === 0 && zone.startsWith("plot")) {
            const p1 = geo.priceAt(py);
            const i1 = indexAt(px);
            setMeasure({ p1, p2: p1, i1, i2: i1 });
          } else if (drawHLineMode && zone.startsWith("plot") && e.button === 0) {
            const p = geo.priceAt(Math.min(Math.max(py, PAD_TOP), VOL_TOP - 2));
            onAddUserLine?.(p);
            haptic("light");
          } else if (!rulerMode && e.button === 0 && e.pointerType !== "touch" && zone.startsWith("plot")) {
            dragPan.current = {
              x: e.clientX,
            };
          }
          if (zone === "plot" || zone === "plotPrice") onPointer(e);
        }}
        onPointerUp={(e) => {
          if (levelDrag.current && onLevelDragEnd) {
            const { level, lastPrice } = levelDrag.current;
            if (lastPrice > 0 && Math.abs(lastPrice - level.price) > level.price * 1e-8) {
              onLevelDragEnd(level, lastPrice);
            }
            levelDrag.current = null;
            setDragLevelPrice(null);
          }
          dragPan.current = null;
          priceAxisDrag.current = null;
          timeAxisDrag.current = null;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
        }}
        onClick={(e) => {
          if (dragged.current) return;
          if (rulerMode) {
            setMeasure(null);
            return;
          }
          const rect = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - rect.left;
          if (px <= geo.plotW) setHover(indexAt(px));
        }}
        onWheel={(e) => {
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const plotW = geo.plotW;
          const idxInView = px <= plotW ? barIndexAtPlotX(windowStart, slotCount, plotW, px) : Math.floor(slotCount / 2);
          const anchor = globalBarIndex(windowStart, idxInView);
          setZoom((z) => {
            const step = e.deltaY < 0 ? 0.2 : -0.2;
            const nz = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z + step));
            const next = zoomAtBarIndex(series, z, panRef.current, anchor, nz);
            panRef.current = next.pan;
            zoomRef.current = next.zoom;
            setPan(next.pan);
            return next.zoom;
          });
        }}
        onPointerLeave={() => {
          setHover(null);
          setCrossPrice(null);
        }}
        role="img"
        aria-label="Свечной график"
      >
        {geo.ticks.map((t) => {
          const ty = geo.y(t);
          const hide =
            (marketPx >= geo.min && marketPx <= geo.max && Math.abs(ty - geo.y(marketPx)) < 13) ||
            (crossPrice != null && Math.abs(ty - geo.y(crossPx)) < 13);
          if (hide) return null;
          return (
            <g key={t}>
              <line x1={0} x2={geo.plotW} y1={ty} y2={ty} stroke={GRID} />
              <text x={width - 2} y={ty + 3} textAnchor="end" fontSize="10" fill={AXIS} className="tabular-nums">
                {formatAxisPrice(t)}
              </text>
            </g>
          );
        })}

        {timeMarks.map((i) => (
          <line
            key={`vg${i}`}
            x1={geo.x(i)}
            x2={geo.x(i)}
            y1={PAD_TOP}
            y2={VOL_TOP}
            stroke={GRID}
            strokeOpacity={0.35}
          />
        ))}

        <line x1={0} x2={geo.plotW} y1={VOL_TOP} y2={VOL_TOP} stroke={GRID} strokeOpacity={0.55} />

        {slots.map((c, i) =>
          c ? (
          <rect
            key={`v${c.t}-${i}`}
            x={geo.x(i) - geo.body / 2}
            y={geo.vy(c.v)}
            width={geo.body}
            height={CORE - 4 - geo.vy(c.v)}
            fill={c.c >= c.o ? TERMINAL.volUp : TERMINAL.volDown}
            opacity={hover === i ? 0.65 : 0.45}
          />
          ) : null,
        )}

        {ind.boll && (
          <g opacity={0.35} pointerEvents="none">
            <path d={maPath(geo.bollUp)} fill="none" stroke="#64748B" strokeWidth={1} />
            <path d={maPath(geo.bollLo)} fill="none" stroke="#64748B" strokeWidth={1} />
            <path d={maPath(geo.bollMid)} fill="none" stroke="#94A3B8" strokeWidth={1} strokeDasharray="3 2" />
          </g>
        )}

        {ind.ma7 && <path d={maPath(geo.ma7)} fill="none" stroke={MA7} strokeWidth={1.2} opacity={0.9} />}
        {ind.ma14 && <path d={maPath(geo.ma14)} fill="none" stroke={MA14} strokeWidth={1.2} opacity={0.9} />}
        {ind.ma28 && <path d={maPath(geo.ma28)} fill="none" stroke={MA28} strokeWidth={1.2} opacity={0.9} />}
        {ind.ema12 && <path d={maPath(geo.ema12)} fill="none" stroke={EMA12} strokeWidth={1.2} opacity={0.9} />}
        {ind.vwap && <path d={maPath(geo.vwapVals)} fill="none" stroke="#E879F9" strokeWidth={1.3} opacity={0.9} />}

        {ind.lineChart ? (
          <path
            d={maPath(slots.map((c) => c?.c ?? null))}
            fill="none"
            stroke={TERMINAL.text}
            strokeWidth={1.6}
            opacity={0.95}
            pointerEvents="none"
          />
        ) : (
          slots.map((c, i) => {
            if (!c) return null;
            const up = c.c >= c.o;
            const color = up ? UP : DOWN;
            const top = geo.y(Math.max(c.o, c.c));
            const bottom = geo.y(Math.min(c.o, c.c));
            const bh = Math.max(1.5, bottom - top);
            return (
              <g key={`c${c.t}-${i}`} opacity={hover == null || hover === i ? 1 : 0.55}>
                <line x1={geo.x(i)} x2={geo.x(i)} y1={geo.y(c.h)} y2={geo.y(c.l)} stroke={color} strokeWidth={1.2} />
                <rect x={geo.x(i) - geo.body / 2} y={top} width={geo.body} height={bh} fill={color} rx={0.5} />
              </g>
            );
          })
        )}

        {ind.sar &&
          slots.map((c, i) => {
            if (!c) return null;
            const s = geo.sarVals[i];
            if (s == null) return null;
            const below = s < c.c;
            return (
              <circle
                key={`sar${c.t}`}
                cx={geo.x(i)}
                cy={geo.y(s)}
                r={2}
                fill={below ? UP : DOWN}
                opacity={0.9}
              />
            );
          })}

        {measureReady && (
          <g pointerEvents="none">
            <line x1={0} x2={geo.plotW} y1={geo.y(measure.p1)} y2={geo.y(measure.p1)} stroke={TERMINAL.ruler} strokeDasharray="4 2" />
            <line x1={0} x2={geo.plotW} y1={geo.y(measure.p2)} y2={geo.y(measure.p2)} stroke={TERMINAL.ruler} strokeWidth={1.5} />
            <rect x={geo.plotW * 0.22} y={Math.min(geo.y(measure.p1), geo.y(measure.p2)) - 10} width={110} height={18} rx={4} fill={TERMINAL.panel} />
            <text
              x={geo.plotW * 0.22 + 55}
              y={Math.min(geo.y(measure.p1), geo.y(measure.p2)) + 3}
              textAnchor="middle"
              fontSize="10"
              fill={TERMINAL.ruler}
              className="tabular-nums"
            >
              {measurePct.replace(".", ",")}% · {fmtPrice(Math.abs(measurePts))}
            </text>
          </g>
        )}

        {userLines.map((p, idx) =>
          p > 0 ? (
            <g key={`ul${idx}`} pointerEvents="none">
              <line x1={0} x2={geo.plotW} y1={geo.y(p)} y2={geo.y(p)} stroke="#A78BFA" strokeDasharray="6 3" strokeOpacity={0.8} />
            </g>
          ) : null,
        )}
        {levels.filter((l) => l?.price > 0).map((l) => {
          const price = dragLevelPrice?.id === l.id ? dragLevelPrice.price : l.price;
          const ly = geo.y(price);
          return (
            <g key={l.id || l.label}>
              <line x1={0} x2={geo.plotW} y1={ly} y2={ly} stroke={l.color} strokeDasharray="4 2" strokeOpacity={0.85} />
              <rect x={4} y={ly - 8} width={Math.max(32, (l.caption ? 56 : 32))} height={14} rx={2} fill={l.color} />
              <text x={20} y={ly + 2.5} textAnchor="middle" fontSize="9" fontWeight="600" fill={TERMINAL.bg}>
                {l.label}
                {l.caption ? ` ${l.caption}` : ""}
              </text>
              {l.draggable ? (
                <rect
                  x={0}
                  y={ly - 10}
                  width={geo.plotW}
                  height={20}
                  fill="transparent"
                  style={{ cursor: "ns-resize" }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    levelDrag.current = { level: l, lastPrice: price };
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      /* ignore */
                    }
                  }}
                />
              ) : null}
            </g>
          );
        })}

        {markPx != null && markDiffers && markPx >= geo.min && markPx <= geo.max && (
          <g pointerEvents="none">
            <line
              x1={0}
              x2={geo.plotW}
              y1={geo.y(markPx)}
              y2={geo.y(markPx)}
              stroke="#60A5FA"
              strokeDasharray="4 3"
              strokeOpacity={0.85}
            />
            <>
              <rect x={geo.plotW + 2} y={geo.y(markPx) - 9} width={AXIS_W - 4} height={18} rx={3} fill="#2563EB" />
              <text
                x={geo.plotW + AXIS_W / 2}
                y={geo.y(markPx) + 3.5}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill={TERMINAL.bg}
                className="tabular-nums"
              >
                M {fmtPrice(markPx)}
              </text>
            </>
          </g>
        )}

        {marketPx >= geo.min && marketPx <= geo.max && (
          <g pointerEvents="none">
            <line
              x1={0}
              x2={geo.plotW}
              y1={geo.y(marketPx)}
              y2={geo.y(marketPx)}
              stroke={marketUp ? UP : DOWN}
              strokeDasharray="3 2"
              strokeOpacity={0.65}
            />
            <rect x={geo.plotW + 2} y={geo.y(marketPx) - 9} width={AXIS_W - 4} height={18} rx={3} fill={marketUp ? UP : DOWN} />
            <text
              x={geo.plotW + AXIS_W / 2}
              y={geo.y(marketPx) + 3.5}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill={TERMINAL.bg}
              className="tabular-nums"
            >
              {fmtPrice(marketPx)}
              {crossIsLast && pan <= 1 && shown ? ` · ${candleCountdown(shown.t, tfId, clock)}` : ""}
            </text>
          </g>
        )}
        {marketPx > geo.max && (
          <text x={geo.plotW + AXIS_W / 2} y={PAD_TOP + 4} textAnchor="middle" fontSize="9" fill={UP} className="tabular-nums">
            ▲ {fmtPrice(marketPx)}
          </text>
        )}
        {marketPx < geo.min && (
          <text x={geo.plotW + AXIS_W / 2} y={VOL_TOP - 2} textAnchor="middle" fontSize="9" fill={DOWN} className="tabular-nums">
            ▼ {fmtPrice(marketPx)}
          </text>
        )}

        {hover != null && shown && (
          <g pointerEvents="none">
            <line x1={geo.x(activeIdx)} x2={geo.x(activeIdx)} y1={0} y2={chartBottom} stroke={CROSS} strokeOpacity={0.65} strokeDasharray="2 2" />
            <line x1={0} x2={geo.plotW} y1={geo.y(crossPx)} y2={geo.y(crossPx)} stroke={CROSS} strokeOpacity={0.55} strokeDasharray="2 2" />
            {crossPrice != null && (
              <>
                <rect x={geo.plotW + 2} y={geo.y(crossPx) - 9} width={AXIS_W - 4} height={18} rx={3} fill={TERMINAL.chip} stroke={CROSS} strokeWidth={0.75} />
                <text
                  x={geo.plotW + AXIS_W / 2}
                  y={geo.y(crossPx) + 3.5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill={TERMINAL.text}
                  className="tabular-nums"
                >
                  {fmtPrice(crossPx)}
                </text>
              </>
            )}
            {!crossIsLast && crossPrice == null && (
              <>
                <rect x={geo.plotW + 2} y={geo.y(shown.c) - 9} width={AXIS_W - 4} height={18} rx={3} fill={TERMINAL.chip} stroke={CROSS} strokeWidth={0.75} />
                <text
                  x={geo.plotW + AXIS_W / 2}
                  y={geo.y(shown.c) + 3.5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill={TERMINAL.text}
                  className="tabular-nums"
                >
                  {fmtPrice(shown.c)}
                </text>
              </>
            )}
          </g>
        )}

        {ind.volMa && (
          <g pointerEvents="none" opacity={0.85}>
            <path d={maPath(geo.vMa5, "vol")} fill="none" stroke={MA7} strokeWidth={1} />
            <path d={maPath(geo.vMa10, "vol")} fill="none" stroke={MA14} strokeWidth={1} />
          </g>
        )}

        {HAS_MACD && (
          <g pointerEvents="none">
            <line x1={0} x2={geo.plotW} y1={MACD_TOP} y2={MACD_TOP} stroke={GRID} />
            <line x1={0} x2={geo.plotW} y1={(MACD_TOP + MACD_BOTTOM) / 2} y2={(MACD_TOP + MACD_BOTTOM) / 2} stroke={GRID} strokeDasharray="2 3" />
            <text x={4} y={MACD_TOP + 10} fontSize="9" fill={AXIS}>
              MACD
            </text>
            {slots.map((c, i) => {
              if (!c) return null;
              const h = geo.macdHist[i];
              if (h == null) return null;
              const y0 = geo.myMacd(0);
              const y1 = geo.myMacd(h);
              const top = Math.min(y0, y1);
              const hh = Math.max(1, Math.abs(y1 - y0));
              return (
                <rect
                  key={`mh${c.t}`}
                  x={geo.x(i) - geo.body / 2}
                  y={top}
                  width={geo.body}
                  height={hh}
                  fill={h >= 0 ? TERMINAL.up : TERMINAL.down}
                  opacity={0.55}
                />
              );
            })}
            <path d={maPath(geo.macdLine, "macd")} fill="none" stroke="#38BDF8" strokeWidth={1.2} />
            <path d={maPath(geo.macdSig, "macd")} fill="none" stroke="#F472B6" strokeWidth={1.1} />
          </g>
        )}

        {HAS_RSI && (
          <g pointerEvents="none">
            <line x1={0} x2={geo.plotW} y1={RSI_TOP} y2={RSI_TOP} stroke={GRID} />
            <line x1={0} x2={geo.plotW} y1={geo.myRsi(70)} y2={geo.myRsi(70)} stroke={GRID} strokeDasharray="2 3" />
            <line x1={0} x2={geo.plotW} y1={geo.myRsi(30)} y2={geo.myRsi(30)} stroke={GRID} strokeDasharray="2 3" />
            <text x={4} y={RSI_TOP + 10} fontSize="9" fill={AXIS}>
              RSI
            </text>
            <path
              d={maPath(geo.rsiVals, "rsi")}
              fill="none"
              stroke="#34D399"
              strokeWidth={1.2}
            />
          </g>
        )}

        {timeMarks.map((i) => {
          const x = geo.x(i);
          const anchor = x < 28 ? "start" : x > geo.plotW - 28 ? "end" : "middle";
          const tx = anchor === "start" ? 4 : anchor === "end" ? geo.plotW - 4 : x;
          return (
            <text key={`t${i}`} x={tx} y={H + 14} textAnchor={anchor} fontSize="11" fill={AXIS}>
              {slots[i] ? timeLabel(slots[i].t, tfId) : ""}
            </text>
          );
        })}

        <line x1={geo.plotW} x2={geo.plotW} y1={0} y2={svgH} stroke={TERMINAL.borderSolid} strokeWidth={1} />
        <rect
          x={geo.plotW}
          y={0}
          width={AXIS_W}
          height={timeAxisY0 - AXIS_BTN_H}
          fill="transparent"
          style={{ cursor: "ns-resize" }}
        />
        <rect
          x={0}
          y={timeAxisY0}
          width={geo.plotW}
          height={SVG_TIME_PAD}
          fill={TERMINAL.chartBg}
          fillOpacity={0.01}
          style={{ cursor: "ew-resize" }}
        />
      </svg>
      </div>
      {!hideIndToggles && !chartInd ? <ChartIndicatorToggles ind={ind} onChange={setInd} /> : null}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1 px-1 pb-1" style={{ touchAction: "manipulation" }}>
        <div className="flex items-center gap-2 text-[9px]" style={{ color: TERMINAL.muted }}>
          {staleHistory && !atLiveEdge ? <span className="text-amber-400/90">Не у live-края</span> : null}
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {onAddUserLine ? (
            <button
              type="button"
              onPointerDown={stopTool}
              onTouchStart={stopTool}
              onClick={() => {
                haptic("light");
                onToggleDraw?.();
              }}
              className="rounded px-2.5 py-1 text-[11px]"
              style={chartChip(drawHLineMode)}
            >
              Гор. линия
            </button>
          ) : null}
          <button
            type="button"
            onPointerDown={stopTool}
            onTouchStart={stopTool}
            onClick={() => {
              haptic("light");
              setRulerMode((v) => !v);
              setMeasure(null);
            }}
            className="rounded px-2.5 py-1 text-[11px]"
            style={chartChip(rulerMode)}
          >
            Линейка
          </button>
          <button
            type="button"
            onPointerDown={stopTool}
            onTouchStart={stopTool}
            onClick={() => {
              haptic("light");
              zoomTime(-0.3);
            }}
            className="rounded px-2.5 py-1 text-[11px]"
            style={chartChip(false)}
          >
            −
          </button>
          <button
            type="button"
            onPointerDown={stopTool}
            onTouchStart={stopTool}
            onClick={() => {
              haptic("light");
              zoomTime(0.3);
            }}
            className="rounded px-2.5 py-1 text-[11px]"
            style={chartChip(false)}
          >
            +
          </button>
          {!atLiveEdge ? (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                e.stopPropagation();
                goLive();
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                goLive();
              }}
              className="rounded px-2.5 py-1 text-[11px] font-semibold"
              style={{ ...chartChip(true), touchAction: "manipulation" }}
            >
              Сейчас
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function candleTailEqual(a, b) {
  if (a === b) return true;
  if (!a?.length || !b?.length || a.length !== b.length) return false;
  const x = a[a.length - 1];
  const y = b[b.length - 1];
  return x.t === y.t && x.o === y.o && x.h === y.h && x.l === y.l && x.c === y.c;
}

export default memo(CandleChart, (a, b) =>
  a.seriesKey === b.seriesKey &&
  a.tfId === b.tfId &&
  a.resetKey === b.resetKey &&
  a.height === b.height &&
  a.historyLoading === b.historyLoading &&
  a.hasMoreHistory === b.hasMoreHistory &&
  a.livePrice === b.livePrice &&
  a.markPrice === b.markPrice &&
  a.chartInd === b.chartInd &&
  a.hideIndToggles === b.hideIndToggles &&
  a.candles?.length === b.candles?.length &&
  a.candles?.[0]?.t === b.candles?.[0]?.t &&
  candleTailEqual(a.candles, b.candles),
);
