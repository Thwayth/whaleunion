// График в стиле Bybit: свечи, MA, объём, зум и линейка измерения.

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice } from "../data/markets";
import {
  atChartLeftEdge,
  barIndexAtPlotX,
  chartWindow,
  clampPan,
  maxPan,
  panShiftFromDrag,
  sma,
  tfMs,
  ZOOM_MAX,
  ZOOM_MIN,
  zoomAtBarIndex,
} from "../lib/chartMath";
import { bollinger, ema, macd as macdSeries } from "../lib/chartIndicators";
import { haptic } from "../lib/telegram";
import ChartIndicatorToggles, { loadChartInd } from "./chart/ChartIndicatorToggles";
import { TERMINAL } from "./terminal/terminalTheme";

const DEFAULT_ZOOM = 1;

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

function layout(height = DEFAULT_H, hasMacd = false) {
  const h = height || DEFAULT_H;
  const macdH = hasMacd ? Math.max(50, Math.round(h * 0.15)) : 0;
  const core = h - macdH;
  const priceH = Math.round(core * 0.66);
  const volTop = Math.round(core * 0.72);
  const macdTop = core + 4;
  const macdBottom = h - 16;
  return { H: h, CORE: core, PRICE_H: priceH, VOL_TOP: volTop, MACD_TOP: macdTop, MACD_BOTTOM: macdBottom, HAS_MACD: hasMacd };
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
const PAD_TOP = 8;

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

function niceTicks(min, max, count = 6) {
  const span = max - min || max * 0.01;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(v);
  return ticks;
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

function pickTimeMarkIndices(view, tfId, slots = 5) {
  if (view.length < 2) return [0];
  const out = [];
  const seen = new Set();
  for (let k = 0; k < slots; k++) {
    const i = Math.round((k / (slots - 1)) * (view.length - 1));
    const lab = timeLabel(view[i].t, tfId);
    if (seen.has(lab)) continue;
    seen.add(lab);
    out.push(i);
  }
  if (!out.length) out.push(0, view.length - 1);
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
}) {
  const [ind, setInd] = useState(loadChartInd);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const { H, PRICE_H, VOL_TOP, CORE, MACD_TOP, MACD_BOTTOM, HAS_MACD } = layout(height, ind.macd);
  const wrapRef = useRef(null);
  const chartAreaRef = useRef(null);
  const pinchRef = useRef(null);
  const [width, setWidth] = useState(360);
  const [hover, setHover] = useState(null);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [pan, setPan] = useState(0);
  const [priceZoom, setPriceZoom] = useState(1);
  const priceZoomRef = useRef(1);
  const priceAxisDrag = useRef(null);
  priceZoomRef.current = priceZoom;
  const [rulerMode, setRulerMode] = useState(false);
  const [measure, setMeasure] = useState(null);
  const dragPan = useRef(null);
  const touchPan = useRef(null);
  const dragged = useRef(false);
  const historyReqRef = useRef(false);
  const yDomainRef = useRef({ key: "", min: 0, max: 1 });
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  const widthRef = useRef(width);
  panRef.current = pan;
  zoomRef.current = zoom;
  widthRef.current = width;

  const series = useMemo(() => (Array.isArray(candles) ? candles : []), [candles]);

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

    const panByDx = (dx) => {
      if (Math.abs(dx) > 1) dragged.current = true;
      const { count } = chartWindow(series, zoomRef.current, panRef.current);
      const shift = panShiftFromDrag(dx, count, plotW());
      if (!shift) return;
      setPan((basePan) => clampPan(basePan + shift, series, zoomRef.current));
    };
    const onTouchStart = (e) => {
      if (e.touches.length === 1 && !rulerMode) {
        touchPan.current = { x: e.touches[0].clientX };
        e.preventDefault();
      }
      if (e.touches.length === 2) {
        const rect = el.getBoundingClientRect();
        const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
        const d0 = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
        const { start, count } = chartWindow(series, zoomRef.current, panRef.current);
        const anchor = barIndexAtPlotX(start, count, plotW(), Math.max(0, Math.min(plotW(), cx)));
        pinchRef.current = { d0, z0: zoomRef.current, pan0: panRef.current, anchor };
        e.preventDefault();
      }
    };
    const onTouchMove = (e) => {
      if (e.touches.length === 1 && touchPan.current && !rulerMode) {
        e.preventDefault();
        const x = e.touches[0].clientX;
        const dx = x - touchPan.current.x;
        touchPan.current.x = x;
        panByDx(dx);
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
      touchPan.current = null;
      pinchRef.current = null;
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
  }, [series, rulerMode, width]);

  const pairResetKey = resetKey ?? seriesKey?.split(":")[0] ?? seriesKey;

  useEffect(() => {
    setZoom(DEFAULT_ZOOM);
    setPan(0);
    setPriceZoom(1);
    setMeasure(null);
    setRulerMode(false);
    setHover(null);
    yDomainRef.current = { key: "", min: 0, max: 1 };
  }, [pairResetKey]);

  useEffect(() => {
    yDomainRef.current = { key: "", min: 0, max: 1 };
  }, [tfId]);

  const closesAll = useMemo(() => series.map((c) => c.c), [series]);
  const volsAll = useMemo(() => series.map((c) => c.v), [series]);
  const ma7All = useMemo(() => sma(closesAll, 7), [closesAll]);
  const ma14All = useMemo(() => sma(closesAll, 14), [closesAll]);
  const ma28All = useMemo(() => sma(closesAll, 28), [closesAll]);
  const ema12All = useMemo(() => ema(closesAll, 12), [closesAll]);
  const bollAll = useMemo(() => bollinger(closesAll, 20, 2), [closesAll]);
  const macdAll = useMemo(() => macdSeries(closesAll), [closesAll]);
  const volMa5 = useMemo(() => sma(volsAll, 5), [volsAll]);
  const volMa10 = useMemo(() => sma(volsAll, 10), [volsAll]);

  const { start, view } = useMemo(() => chartWindow(series, zoom, pan), [series, zoom, pan]);

  useEffect(() => {
    if (!loadOlder || !hasMoreHistory || historyLoading || historyReqRef.current) return;
    if (!atChartLeftEdge(series, zoom, pan)) return;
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
    if (!view.length) {
      return null;
    }
    const plotW = width - AXIS_W;
    const { lo, hi } = viewPriceExtents(view);
    let min = lo;
    let max = hi;
    const live = livePrice > 0 ? livePrice : null;
    if (live != null) {
      min = Math.min(min, live);
      max = Math.max(max, live);
    }
    for (const l of levels) {
      if (l?.price > 0) {
        min = Math.min(min, l.price);
        max = Math.max(max, l.price);
      }
    }
    if (ind.boll) {
      for (let i = 0; i < view.length; i++) {
        const j = start + i;
        const u = bollAll.upper[j];
        const loB = bollAll.lower[j];
        if (u != null) max = Math.max(max, u);
        if (loB != null) min = Math.min(min, loB);
      }
    }
    const pad = (max - min) * 0.06 || max * 0.0002;
    min -= pad;
    max += pad;
    const pz = Math.max(0.35, Math.min(8, priceZoom));
    const domainKey = `${seriesKey}:${start}:${view.length}:${priceZoom.toFixed(3)}`;
    if (pz > 1.001) {
      const center = (min + max) / 2;
      const half = (max - min) / 2 / pz;
      min = center - half;
      max = center + half;
    } else if (yDomainRef.current.key.startsWith(`${seriesKey}:${start}:${view.length}:`)) {
      min = Math.min(yDomainRef.current.min, min);
      max = Math.max(yDomainRef.current.max, max);
    }
    yDomainRef.current = { key: domainKey, min, max };
    min = yDomainRef.current.min;
    max = yDomainRef.current.max;
    const y = (p) => PAD_TOP + (1 - (p - min) / (max - min)) * (PRICE_H - PAD_TOP);
    const slot = plotW / view.length;
    const body = Math.max(2, Math.min(10, slot * 0.7));
    const x = (i) => i * slot + slot / 2;
    const vmax = Math.max(...view.map((c) => c.v), 1e-9);
    const vy = (v) => CORE - 4 - (v / vmax) * (CORE - 4 - VOL_TOP);
    const priceAt = (py) => max - ((py - PAD_TOP) / (PRICE_H - PAD_TOP)) * (max - min);
    const slice = (_, i) => start + i;
    const ma7 = view.map((_, i) => ma7All[slice(_, i)]);
    const ma14 = view.map((_, i) => ma14All[slice(_, i)]);
    const ma28 = view.map((_, i) => ma28All[slice(_, i)]);
    const ema12 = view.map((_, i) => ema12All[slice(_, i)]);
    const bollMid = view.map((_, i) => bollAll.mid[slice(_, i)]);
    const bollUp = view.map((_, i) => bollAll.upper[slice(_, i)]);
    const bollLo = view.map((_, i) => bollAll.lower[slice(_, i)]);
    const macdLine = view.map((_, i) => macdAll.line[slice(_, i)]);
    const macdSig = view.map((_, i) => macdAll.signal[slice(_, i)]);
    const macdHist = view.map((_, i) => macdAll.hist[slice(_, i)]);
    const vMa5 = view.map((_, i) => volMa5[slice(_, i)]);
    const vMa10 = view.map((_, i) => volMa10[slice(_, i)]);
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
    return {
      plotW,
      min,
      max,
      y,
      slot,
      body,
      x,
      vy,
      priceAt,
      ticks: niceTicks(min, max),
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
      vMa5,
      vMa10,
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
    start,
    H,
    CORE,
    PRICE_H,
    VOL_TOP,
    MACD_TOP,
    MACD_BOTTOM,
    HAS_MACD,
    seriesKey,
    priceZoom,
    livePrice,
    levels,
    ind.boll,
  ]);

  if (!geo || !view.length) {
    return (
      <div className="py-12 text-center text-xs" style={{ color: TERMINAL.muted }}>
        Нет данных графика
      </div>
    );
  }

  const last = view[view.length - 1];
  const marketPx = livePrice > 0 ? livePrice : last.c;
  const marketUp = marketPx >= (last.o ?? marketPx);
  const atLiveEdge = pan <= 1;
  const activeIdx = hover != null ? hover : view.length - 1;
  const shown = view[activeIdx] ?? last;

  const indexAt = (px) => Math.min(view.length - 1, Math.max(0, Math.floor(px / geo.slot)));

  const onPointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (px > geo.plotW) return setHover(null);
    const i = indexAt(px);
    setHover(i);
    if (rulerMode && measure?.p1 != null && e.buttons === 1) {
      const p2 = geo.priceAt(py);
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
    measureReady && measure?.i1 != null && measure?.i2 != null ? Math.abs(measure.i2 - measure.i1) : null;

  const timeMarks = pickTimeMarkIndices(view, tfId, 5);
  const staleHistory = pan > Math.max(3, Math.floor(maxPan(series, zoom) * 0.02));

  const maPath = (arr, mode = "price") => {
    let d = "";
    arr.forEach((v, i) => {
      if (v == null) return;
      const py = mode === "macd" ? geo.myMacd(v) : mode === "vol" ? geo.vy(v) : geo.y(v);
      d += `${d ? " L" : "M"} ${geo.x(i)} ${py}`;
    });
    return d.trim();
  };

  const stopTool = (e) => e.stopPropagation();

  const goLive = () => {
    haptic("light");
    dragged.current = false;
    const z = DEFAULT_ZOOM;
    zoomRef.current = z;
    panRef.current = 0;
    setZoom(z);
    setPan(0);
    setPriceZoom(1);
    priceZoomRef.current = 1;
    setHover(null);
    setMeasure(null);
    yDomainRef.current = { key: "", min: 0, max: 1 };
  };

  const zoomTime = (delta, anchorGlobal = start + Math.floor(view.length / 2)) => {
    setZoom((z) => {
      const nz = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z + delta));
      const next = zoomAtBarIndex(series, z, panRef.current, anchorGlobal, nz);
      panRef.current = next.pan;
      zoomRef.current = next.zoom;
      setPan(next.pan);
      return next.zoom;
    });
  };

  const priceScaleManual = Math.abs(priceZoom - 1) > 0.02;
  const crossIsLast = hover != null && activeIdx === view.length - 1;

  return (
    <div
      ref={wrapRef}
      className="relative select-none"
      style={{ overscrollBehavior: "contain", background: TERMINAL.chartBg }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-5 items-center gap-2 overflow-hidden whitespace-nowrap px-1 text-[10px] font-medium tabular-nums"
        style={{ color: TERMINAL.muted }}
      >
        {rulerMode && measureReady ? (
          <span className="text-accent-soft">
            Δ {measurePct.replace(".", ",")}% · {fmtPrice(Math.abs(measurePts))} USDT
            {measureBars != null ? ` · ${measureBars} св.` : ""}
          </span>
        ) : shown ? (
          <>
            <span className={shown.c >= shown.o ? "text-up" : "text-down"}>{shown.c >= shown.o ? "▲" : "▼"}</span>
            <span>{timeLabel(shown.t, tfId)}</span>
            <span>O {fmtPrice(shown.o)}</span>
            <span>H {fmtPrice(shown.h)}</span>
            <span>L {fmtPrice(shown.l)}</span>
            <span style={{ color: TERMINAL.text }}>C {fmtPrice(shown.c)}</span>
            <span>V {fmtVol(shown.v)}</span>
            {activeIdx === view.length - 1 && pan <= 1 ? (
              <span className="text-accent-soft">⏱ {candleCountdown(shown.t, tfId, clock)}</span>
            ) : null}
          </>
        ) : (
          <span style={{ color: TERMINAL.dim }}>
            {rulerMode ? "Линейка: перетащите по цене" : "Перекрестие · линейка отдельно"}
          </span>
        )}
      </div>

      <div
        ref={chartAreaRef}
        className="mt-5"
        style={{ touchAction: "none", overscrollBehavior: "contain" }}
      >
      <svg
        width={width}
        height={H + 18}
        className="block"
        style={{ touchAction: "none" }}
        onPointerMove={(e) => {
          if (priceAxisDrag.current && !rulerMode) {
            const dy = e.clientY - priceAxisDrag.current.y;
            priceAxisDrag.current.y = e.clientY;
            if (Math.abs(dy) > 0) {
              dragged.current = true;
              const next = priceAxisDrag.current.z * (1 - dy * 0.006);
              setPriceZoom(Math.min(8, Math.max(0.35, next)));
            }
            return;
          }
          if (dragPan.current && !rulerMode && e.pointerType !== "touch") {
            const dx = e.clientX - dragPan.current.x;
            dragPan.current.x = e.clientX;
            if (Math.abs(dx) > 2) dragged.current = true;
            const { count } = chartWindow(series, zoomRef.current, panRef.current);
            const shift = panShiftFromDrag(dx, count, geo.plotW);
            if (shift) {
              setPan((basePan) => clampPan(basePan + shift, series, zoomRef.current));
            }
          }
          onPointer(e);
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
          if (px > geo.plotW && !rulerMode && e.button === 0) {
            priceAxisDrag.current = { y: e.clientY, z: priceZoomRef.current };
            return;
          }
          if (rulerMode && e.button === 0) {
            const p1 = geo.priceAt(py);
            const i1 = indexAt(px);
            setMeasure({ p1, p2: p1, i1, i2: i1 });
          } else if (!rulerMode && e.button === 0 && e.pointerType !== "touch") {
            dragPan.current = { x: e.clientX };
          }
          onPointer(e);
        }}
        onPointerUp={(e) => {
          dragPan.current = null;
          priceAxisDrag.current = null;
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
          const idxInView = px <= plotW ? Math.min(view.length - 1, Math.max(0, Math.floor(px / geo.slot))) : view.length - 1;
          const anchor = start + idxInView;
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
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="Свечной график"
      >
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={0} x2={geo.plotW} y1={geo.y(t)} y2={geo.y(t)} stroke={GRID} />
            <text x={width - 2} y={geo.y(t) + 3} textAnchor="end" fontSize="10" fill={AXIS} className="tabular-nums">
              {fmtPrice(t)}
            </text>
          </g>
        ))}

        {view.map((c, i) => (
          <rect
            key={`v${c.t}-${i}`}
            x={geo.x(i) - geo.body / 2}
            y={geo.vy(c.v)}
            width={geo.body}
            height={CORE - 4 - geo.vy(c.v)}
            fill={c.c >= c.o ? TERMINAL.volUp : TERMINAL.volDown}
            opacity={hover === i ? 0.65 : 0.45}
          />
        ))}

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

        {view.map((c, i) => {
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
              {measurePct}% · {fmtPrice(Math.abs(measurePts))}
            </text>
          </g>
        )}

        {levels.filter((l) => l?.price > 0).map((l) => (
          <g key={l.label}>
            <line x1={0} x2={geo.plotW} y1={geo.y(l.price)} y2={geo.y(l.price)} stroke={l.color} strokeDasharray="4 2" strokeOpacity={0.7} />
            <rect x={4} y={geo.y(l.price) - 8} width={32} height={14} rx={2} fill={l.color} />
            <text x={20} y={geo.y(l.price) + 2.5} textAnchor="middle" fontSize="9" fontWeight="600" fill={TERMINAL.bg}>
              {l.label}
            </text>
          </g>
        ))}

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
            </text>
          </g>
        )}
        {marketPx > geo.max && (
          <text x={geo.plotW + AXIS_W / 2} y={PAD_TOP + 4} textAnchor="middle" fontSize="9" fill={UP} className="tabular-nums">
            ▲ {fmtPrice(marketPx)}
          </text>
        )}
        {marketPx < geo.min && (
          <text x={geo.plotW + AXIS_W / 2} y={PRICE_H - 2} textAnchor="middle" fontSize="9" fill={DOWN} className="tabular-nums">
            ▼ {fmtPrice(marketPx)}
          </text>
        )}

        {hover != null && shown && (
          <g pointerEvents="none">
            <line x1={geo.x(activeIdx)} x2={geo.x(activeIdx)} y1={0} y2={HAS_MACD ? H : CORE} stroke={CROSS} strokeOpacity={0.65} strokeDasharray="2 2" />
            <line x1={0} x2={geo.plotW} y1={geo.y(shown.c)} y2={geo.y(shown.c)} stroke={CROSS} strokeOpacity={0.45} strokeDasharray="2 2" />
            {!crossIsLast && (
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
            <path d={maPath(geo.vMa5)} fill="none" stroke={MA7} strokeWidth={1} />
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
            {view.map((c, i) => {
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

        {timeMarks.map((i) => (
          <text key={`t${i}`} x={geo.x(i)} y={H + 14} textAnchor="middle" fontSize="10" fill={AXIS}>
            {timeLabel(view[i].t, tfId)}
          </text>
        ))}
      </svg>
      </div>
      <ChartIndicatorToggles ind={ind} onChange={setInd} />
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1 px-1 pb-1" style={{ touchAction: "manipulation" }}>
        <div className="flex items-center gap-2 text-[9px]" style={{ color: TERMINAL.muted }}>
          {historyLoading && <span className="text-accent-soft">История…</span>}
          {priceScaleManual && <span className="text-accent-soft">Масштаб цены</span>}
          {staleHistory && !atLiveEdge && <span className="text-amber-400/90">История · не live</span>}
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {priceScaleManual && (
            <button
              type="button"
              onPointerDown={stopTool}
              onTouchStart={stopTool}
              onClick={() => {
                haptic("light");
                setPriceZoom(1);
                yDomainRef.current = { key: "", min: 0, max: 1 };
              }}
              className="rounded px-2.5 py-1 text-[11px] font-semibold"
              style={chartChip(true)}
            >
              Авто
            </button>
          )}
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
            style={{ ...chartChip(staleHistory || pan > 0 || Math.abs(zoom - DEFAULT_ZOOM) > 0.05), touchAction: "manipulation" }}
          >
            К live
          </button>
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
  a.candles?.length === b.candles?.length &&
  a.candles?.[0]?.t === b.candles?.[0]?.t &&
  candleTailEqual(a.candles, b.candles),
);
