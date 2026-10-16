// График в стиле Bybit: толстые свечи, ценник справа, объём снизу.

import { useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice } from "../data/markets";

const UP = "#0ECB81";
const DOWN = "#F6465D";
const GRID = "rgba(255,255,255,0.03)";
const AXIS = "#848E9C";
const CROSS = "#5E6673";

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

export default function CandleChart({ candles, tfId, levels = [], onPickPrice, height }) {
  const { H, PRICE_H, VOL_TOP } = layout(height);
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(360);
  const [hover, setHover] = useState(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view = useMemo(() => {
    const count = Math.max(20, Math.round(candles.length / zoom));
    const end = candles.length;
    const start = Math.max(0, end - count);
    return candles.slice(start, end);
  }, [candles, zoom]);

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
    return { plotW, min, max, y, slot, body, x, vy, priceAt, ticks: niceTicks(min, max) };
  }, [view, width]);

  const last = view[view.length - 1];
  const lastUp = last.c >= last.o;
  const shown = hover != null ? view[hover] : null;

  const onPointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    if (px > geo.plotW) return setHover(null);
    const i = Math.min(view.length - 1, Math.max(0, Math.floor(px / geo.slot)));
    setHover(i);
  };

  const pick = (e) => {
    if (!onPickPrice) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const py = e.clientY - rect.top;
    if (py < PAD_TOP || py > PRICE_H) return;
    onPickPrice(Number(geo.priceAt(py).toFixed(4)));
  };

  const timeMarks = [0.08, 0.3, 0.52, 0.74, 0.92].map((f) => Math.round(f * (view.length - 1)));

  return (
    <div ref={wrapRef} className="relative select-none" style={{ touchAction: "pan-y" }}>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-5 items-center gap-2 overflow-hidden whitespace-nowrap px-1 text-[10px] font-medium text-slate-500">
        {shown ? (
          <>
            <span className={shown.c >= shown.o ? "text-[#0ECB81]" : "text-[#F6465D]"}>{shown.c >= shown.o ? "▲" : "▼"}</span>
            <span>O {fmtPrice(shown.o)}</span>
            <span>H {fmtPrice(shown.h)}</span>
            <span>L {fmtPrice(shown.l)}</span>
            <span className="text-white">C {fmtPrice(shown.c)}</span>
          </>
        ) : (
          <span className="text-slate-600">Тап — тейк</span>
        )}
      </div>

      <svg
        width={width}
        height={H + 18}
        className="mt-5 block"
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onClick={pick}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.min(4, Math.max(1, z + (e.deltaY < 0 ? 0.25 : -0.25))));
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="Свечной график"
      >
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={0} x2={geo.plotW} y1={geo.y(t)} y2={geo.y(t)} stroke={GRID} />
            <text x={width - 2} y={geo.y(t) + 3} textAnchor="end" fontSize="10" fill={AXIS}>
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

        {view.map((c, i) => {
          const up = c.c >= c.o;
          const color = up ? UP : DOWN;
          const top = geo.y(Math.max(c.o, c.c));
          const bottom = geo.y(Math.min(c.o, c.c));
          const bh = Math.max(1.5, bottom - top);
          return (
            <g key={i} opacity={hover == null || hover === i ? 1 : 0.55}>
              <line x1={geo.x(i)} x2={geo.x(i)} y1={geo.y(c.h)} y2={geo.y(c.l)} stroke={color} strokeWidth={1.2} />
              <rect
                x={geo.x(i) - geo.body / 2}
                y={top}
                width={geo.body}
                height={bh}
                fill={color}
                rx={0.5}
              />
            </g>
          );
        })}

        {levels.filter((l) => l?.price > 0).map((l) => (
          <g key={l.label}>
            <line x1={0} x2={geo.plotW} y1={geo.y(l.price)} y2={geo.y(l.price)} stroke={l.color} strokeDasharray="4 2" strokeOpacity={0.7} />
            <rect x={4} y={geo.y(l.price) - 8} width={32} height={14} rx={2} fill={l.color} />
            <text x={20} y={geo.y(l.price) + 2.5} textAnchor="middle" fontSize="9" fontWeight="600" fill="#0B1120">{l.label}</text>
          </g>
        ))}

        <line
          x1={0}
          x2={geo.plotW}
          y1={geo.y(last.c)}
          y2={geo.y(last.c)}
          stroke={lastUp ? UP : DOWN}
          strokeDasharray="3 2"
          strokeOpacity={0.5}
        />
        <rect x={geo.plotW + 2} y={geo.y(last.c) - 9} width={AXIS_W - 4} height={18} rx={3} fill={lastUp ? UP : DOWN} />
        <text
          x={geo.plotW + AXIS_W / 2}
          y={geo.y(last.c) + 3.5}
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="#0B1120"
        >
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
      <div className="mt-1 flex justify-end gap-1">
        <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.3))} className="rounded bg-white/5 px-2.5 py-1 text-[11px] text-slate-400">−</button>
        <button type="button" onClick={() => setZoom((z) => Math.min(4, z + 0.3))} className="rounded bg-white/5 px-2.5 py-1 text-[11px] text-slate-400">+</button>
        <button type="button" onClick={() => setZoom(1)} className="rounded bg-white/5 px-2.5 py-1 text-[11px] text-slate-400">сброс</button>
      </div>
    </div>
  );
}
