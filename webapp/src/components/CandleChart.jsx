// График в стиле Bybit: свечи, MA, объём, зум и линейка измерения.

import { useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice } from "../data/markets";

const UP = "#0ECB81";
const DOWN = "#F6465D";
const GRID = "rgba(255,255,255,0.03)";
const AXIS = "#848E9C";
const CROSS = "#5E6673";
const MA7 = "#F59E0B";
const MA14 = "#60A5FA";

const DEFAULT_H = 240;

function layout(height = DEFAULT_H) {
  const h = height || DEFAULT_H;
  const priceH = Math.round(h * 0.73);
  const volTop = Math.round(h * 0.78);
  return { H: h, PRICE_H: priceH, VOL_TOP: volTop };
}
const AXIS_W = 68;
const PAD_TOP = 8;

function timeLabel(t, tfId) {
  const d = new Date(t);
  if (tfId === "1d") return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
  return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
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

function sma(values, period) {
  const out = [];
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(null);
      continue;
    }
    let s = 0;
    for (let j = i - period + 1; j <= i; j++) s += values[j];
    out.push(s / period);
  }
  return out;
}

export default function CandleChart({ candles, tfId, levels = [], onPickPrice, height }) {
  const { H, PRICE_H, VOL_TOP } = layout(height);
  const wrapRef = useRef(null);
  const pinchRef = useRef(null);
  const [width, setWidth] = useState(360);
  const [hover, setHover] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(0);
  const [rulerMode, setRulerMode] = useState(false);
  const [measure, setMeasure] = useState(null);
  const dragPan = useRef(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view = useMemo(() => {
    const count = Math.max(20, Math.round(candles.length / zoom));
    const end = Math.max(count, candles.length - pan);
    const start = Math.max(0, end - count);
    return candles.slice(start, end);
  }, [candles, zoom, pan]);

  const geo = useMemo(() => {
    const plotW = width - AXIS_W;
    const lo = Math.min(...view.map((c) => c.l));
    const hi = Math.max(...view.map((c) => c.h));
    const pad = (hi - lo) * 0.08;
    const min = lo - pad;
    const max = hi + pad;
    const y = (p) => PAD_TOP + (1 - (p - min) / (max - min)) * (PRICE_H - PAD_TOP);
    const slot = plotW / view.length;
    const body = Math.max(2, Math.min(10, slot * 0.7));
    const x = (i) => i * slot + slot / 2;
    const vmax = Math.max(...view.map((c) => c.v));
    const vy = (v) => H - 4 - (v / vmax) * (H - 4 - VOL_TOP);
    const priceAt = (py) => max - ((py - PAD_TOP) / (PRICE_H - PAD_TOP)) * (max - min);
    const closes = view.map((c) => c.c);
    const ma7 = sma(closes, 7);
    const ma14 = sma(closes, 14);
    return { plotW, min, max, y, slot, body, x, vy, priceAt, ticks: niceTicks(min, max), ma7, ma14 };
  }, [view, width]);

  const last = view[view.length - 1];
  const lastUp = last.c >= last.o;
  const shown = hover != null ? view[hover] : null;

  const onPointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (px > geo.plotW) return setHover(null);
    const i = Math.min(view.length - 1, Math.max(0, Math.floor(px / geo.slot)));
    setHover(i);
    if (rulerMode && measure?.p1 != null && e.buttons === 1) {
      const p2 = geo.priceAt(py);
      setMeasure((m) => ({ ...m, p2 }));
    }
  };

  const pick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (rulerMode) {
      const price = geo.priceAt(py);
      if (!measure?.p1) setMeasure({ p1: price, p2: price });
      else setMeasure(null);
      return;
    }
    if (!onPickPrice) return;
    if (py < PAD_TOP || py > PRICE_H) return;
    onPickPrice(Number(geo.priceAt(py).toFixed(4)));
  };

  const measurePct =
    measure?.p1 > 0 && measure?.p2 != null
      ? (((measure.p2 - measure.p1) / measure.p1) * 100).toFixed(2)
      : null;
  const measurePts =
    measure?.p1 != null && measure?.p2 != null ? Math.abs(measure.p2 - measure.p1) : null;

  const timeMarks = [0.08, 0.3, 0.52, 0.74, 0.92].map((f) => Math.round(f * (view.length - 1)));

  const maPath = (arr) => {
    let d = "";
    arr.forEach((v, i) => {
      if (v == null) return;
      d += `${d ? " L" : "M"} ${geo.x(i)} ${geo.y(v)}`;
    });
    return d.trim();
  };

  return (
    <div ref={wrapRef} className="relative select-none" style={{ touchAction: rulerMode ? "none" : "pan-y" }}>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-5 items-center gap-2 overflow-hidden whitespace-nowrap px-1 text-[10px] font-medium tabular-nums text-slate-500">
        {shown ? (
          <>
            <span className={shown.c >= shown.o ? "text-up" : "text-down"}>{shown.c >= shown.o ? "▲" : "▼"}</span>
            <span>O {fmtPrice(shown.o)}</span>
            <span>H {fmtPrice(shown.h)}</span>
            <span>L {fmtPrice(shown.l)}</span>
            <span className="text-white">C {fmtPrice(shown.c)}</span>
          </>
        ) : measurePct != null ? (
          <span className="text-accent-soft">
            Δ {measurePct.replace(".", ",")}% · {fmtPrice(measurePts)} USDT
          </span>
        ) : (
          <span className="text-slate-600">{rulerMode ? "Линейка: 2 тапа по цене" : "Тап — тейк"}</span>
        )}
      </div>

      <svg
        width={width}
        height={H + 18}
        className="mt-5 block"
        onPointerMove={(e) => {
          if (dragPan.current && !rulerMode) {
            const dx = e.clientX - dragPan.current.x;
            const shift = Math.round(-dx / 8);
            setPan(Math.max(0, Math.min(candles.length - 20, dragPan.current.pan + shift)));
          }
          onPointer(e);
        }}
        onPointerDown={(e) => {
          if (rulerMode && e.button === 0) {
            const rect = e.currentTarget.getBoundingClientRect();
            const py = e.clientY - rect.top;
            const p1 = geo.priceAt(py);
            setMeasure({ p1, p2: p1 });
          } else if (!rulerMode && e.button === 0) {
            dragPan.current = { x: e.clientX, pan };
          }
          onPointer(e);
        }}
        onPointerUp={() => {
          dragPan.current = null;
        }}
        onClick={pick}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.min(4, Math.max(1, z + (e.deltaY < 0 ? 0.25 : -0.25))));
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            pinchRef.current = { d, z: zoom };
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinchRef.current) {
            e.preventDefault();
            const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            const ratio = d / pinchRef.current.d;
            setZoom(Math.min(4, Math.max(1, pinchRef.current.z * ratio)));
          }
        }}
        onTouchEnd={() => {
          pinchRef.current = null;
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
            key={`v${i}`}
            x={geo.x(i) - geo.body / 2}
            y={geo.vy(c.v)}
            width={geo.body}
            height={H - 4 - geo.vy(c.v)}
            fill={c.c >= c.o ? UP : DOWN}
            opacity={hover === i ? 0.5 : 0.25}
          />
        ))}

        <path d={maPath(geo.ma7)} fill="none" stroke={MA7} strokeWidth={1.2} opacity={0.85} />
        <path d={maPath(geo.ma14)} fill="none" stroke={MA14} strokeWidth={1.2} opacity={0.85} />

        {view.map((c, i) => {
          const up = c.c >= c.o;
          const color = up ? UP : DOWN;
          const top = geo.y(Math.max(c.o, c.c));
          const bottom = geo.y(Math.min(c.o, c.c));
          const bh = Math.max(1.5, bottom - top);
          return (
            <g key={i} opacity={hover == null || hover === i ? 1 : 0.55}>
              <line x1={geo.x(i)} x2={geo.x(i)} y1={geo.y(c.h)} y2={geo.y(c.l)} stroke={color} strokeWidth={1.2} />
              <rect x={geo.x(i) - geo.body / 2} y={top} width={geo.body} height={bh} fill={color} rx={0.5} />
            </g>
          );
        })}

        {measure?.p1 != null && measure?.p2 != null && (
          <g pointerEvents="none">
            <line
              x1={0}
              x2={geo.plotW}
              y1={geo.y(measure.p1)}
              y2={geo.y(measure.p1)}
              stroke="#A78BFA"
              strokeDasharray="4 2"
            />
            <line
              x1={0}
              x2={geo.plotW}
              y1={geo.y(measure.p2)}
              y2={geo.y(measure.p2)}
              stroke="#A78BFA"
              strokeWidth={1.5}
            />
            <rect x={geo.plotW * 0.28} y={Math.min(geo.y(measure.p1), geo.y(measure.p2)) - 10} width={96} height={18} rx={4} fill="#1e293b" />
            <text
              x={geo.plotW * 0.28 + 48}
              y={Math.min(geo.y(measure.p1), geo.y(measure.p2)) + 3}
              textAnchor="middle"
              fontSize="10"
              fill="#C4B5FD"
              className="tabular-nums"
            >
              {measurePct}% · {fmtPrice(measurePts)}
            </text>
          </g>
        )}

        {levels.filter((l) => l?.price > 0).map((l) => (
          <g key={l.label}>
            <line x1={0} x2={geo.plotW} y1={geo.y(l.price)} y2={geo.y(l.price)} stroke={l.color} strokeDasharray="4 2" strokeOpacity={0.7} />
            <rect x={4} y={geo.y(l.price) - 8} width={32} height={14} rx={2} fill={l.color} />
            <text x={20} y={geo.y(l.price) + 2.5} textAnchor="middle" fontSize="9" fontWeight="600" fill="#0B1120">
              {l.label}
            </text>
          </g>
        ))}

        <line x1={0} x2={geo.plotW} y1={geo.y(last.c)} y2={geo.y(last.c)} stroke={lastUp ? UP : DOWN} strokeDasharray="3 2" strokeOpacity={0.5} />
        <rect x={geo.plotW + 2} y={geo.y(last.c) - 9} width={AXIS_W - 4} height={18} rx={3} fill={lastUp ? UP : DOWN} />
        <text x={geo.plotW + AXIS_W / 2} y={geo.y(last.c) + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="#0B1120" className="tabular-nums">
          {fmtPrice(last.c)}
        </text>

        {shown && (
          <g pointerEvents="none">
            <line x1={geo.x(hover)} x2={geo.x(hover)} y1={0} y2={H} stroke={CROSS} strokeOpacity={0.6} strokeDasharray="2 2" />
            <line x1={0} x2={geo.plotW} y1={geo.y(shown.c)} y2={geo.y(shown.c)} stroke={CROSS} strokeOpacity={0.4} strokeDasharray="2 2" />
          </g>
        )}

        {timeMarks.map((i) => (
          <text key={`t${i}`} x={geo.x(i)} y={H + 14} textAnchor="middle" fontSize="10" fill={AXIS}>
            {timeLabel(view[i].t, tfId)}
          </text>
        ))}
      </svg>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
        <div className="flex gap-1 text-[9px] text-slate-500">
          <span style={{ color: MA7 }}>MA7</span>
          <span style={{ color: MA14 }}>MA14</span>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => {
              setRulerMode((v) => !v);
              setMeasure(null);
            }}
            className={`rounded px-2.5 py-1 text-[11px] ${rulerMode ? "bg-accent/25 text-accent-soft" : "bg-white/5 text-slate-400"}`}
          >
            Линейка
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.3))} className="rounded bg-white/5 px-2.5 py-1 text-[11px] text-slate-400">
            −
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.min(4, z + 0.3))} className="rounded bg-white/5 px-2.5 py-1 text-[11px] text-slate-400">
            +
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan(0);
            }}
            className="rounded bg-white/5 px-2.5 py-1 text-[11px] text-slate-400"
          >
            сброс
          </button>
        </div>
      </div>
    </div>
  );
}
