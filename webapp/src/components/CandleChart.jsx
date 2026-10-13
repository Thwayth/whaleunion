// Свечной график в стиле Bybit, под чёрную тему.

import { useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice } from "../data/markets";

const UP = "#0ECB81";
const DOWN = "#F6465D";
const BG = "#0B1120";
const GRID = "rgba(255,255,255,0.04)";
const AXIS = "#6B7280";
const CROSS = "#3B82F6";

const H = 220;
const PRICE_H = 162;
const VOL_TOP = 176;
const AXIS_W = 62;
const PAD_TOP = 6;

function timeLabel(t, tfId) {
  const d = new Date(t);
  if (tfId === "1d") return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
  return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

function niceTicks(min, max, count = 5) {
  const span = max - min || max * 0.01;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(v);
  return ticks;
}

export default function CandleChart({ candles, tfId, levels = [], onPickPrice }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(340);
  const [hover, setHover] = useState(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view = useMemo(() => {
    const count = Math.max(16, Math.round(candles.length / zoom));
    const end = candles.length;
    const start = Math.max(0, end - count);
    return candles.slice(start, end);
  }, [candles, zoom]);

  const geo = useMemo(() => {
    const plotW = width - AXIS_W;
    const lo = Math.min(...view.map((c) => c.l));
    const hi = Math.max(...view.map((c) => c.h));
    const pad = (hi - lo) * 0.06;
    const min = lo - pad;
    const max = hi + pad;
    const y = (p) => PAD_TOP + (1 - (p - min) / (max - min)) * (PRICE_H - PAD_TOP);
    const slot = plotW / view.length;
    const body = Math.max(1.5, Math.min(7, slot * 0.55));
    const x = (i) => i * slot + slot / 2;
    const vmax = Math.max(...view.map((c) => c.v));
    const vy = (v) => H - 2 - (v / vmax) * (H - 2 - VOL_TOP);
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

  const timeMarks = [0.1, 0.35, 0.6, 0.85].map((f) => Math.round(f * (view.length - 1)));

  return (
    <div ref={wrapRef} className="relative select-none" style={{ touchAction: "pan-y", background: BG }}>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-5 items-center gap-2 overflow-hidden whitespace-nowrap px-1 text-[10px] font-medium text-slate-500">
        {shown ? (
          <>
            <span className={shown.c >= shown.o ? "text-[#0ECB81]" : "text-[#F6465D]"}>{shown.c >= shown.o ? "▲" : "▼"}</span>
            <span>O {fmtPrice(shown.o)}</span>
            <span>H {fmtPrice(shown.h)}</span>
            <span>L {fmtPrice(shown.l)}</span>
            <span className="text-slate-200">C {fmtPrice(shown.c)}</span>
          </>
        ) : (
          <span>Тап — тейк · −/+ масштаб</span>
        )}
      </div>

      <svg
        width={width}
        height={H + 16}
        className="mt-5 block"
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onClick={pick}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.min(5, Math.max(1, z + (e.deltaY < 0 ? 0.3 : -0.3))));
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="Свечной график"
      >
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={0} x2={geo.plotW} y1={geo.y(t)} y2={geo.y(t)} stroke={GRID} />
            <text x={width - 2} y={geo.y(t) + 3} textAnchor="end" fontSize="9" fill={AXIS}>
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
            height={H - 2 - geo.vy(c.v)}
            fill={c.c >= c.o ? UP : DOWN}
            opacity={hover === i ? 0.45 : 0.18}
          />
        ))}

        {view.map((c, i) => {
          const up = c.c >= c.o;
          const color = up ? UP : DOWN;
          const top = geo.y(Math.max(c.o, c.c));
          const bottom = geo.y(Math.min(c.o, c.c));
          const bh = Math.max(1, bottom - top);
          return (
            <g key={i} opacity={hover == null || hover === i ? 1 : 0.6}>
              <line x1={geo.x(i)} x2={geo.x(i)} y1={geo.y(c.h)} y2={geo.y(c.l)} stroke={color} strokeWidth={1} />
              <rect
                x={geo.x(i) - geo.body / 2}
                y={top}
                width={geo.body}
                height={bh}
                fill={color}
              />
            </g>
          );
        })}

        {levels.filter((l) => l?.price > 0).map((l) => (
          <g key={l.label}>
            <line x1={0} x2={geo.plotW} y1={geo.y(l.price)} y2={geo.y(l.price)} stroke={l.color} strokeDasharray="3 2" strokeOpacity={0.8} />
            <rect x={2} y={geo.y(l.price) - 7} width={28} height={12} rx={2} fill={l.color} />
            <text x={16} y={geo.y(l.price) + 2} textAnchor="middle" fontSize="8" fontWeight="600" fill="#0B1120">{l.label}</text>
          </g>
        ))}

        <line
          x1={0}
          x2={geo.plotW}
          y1={geo.y(last.c)}
          y2={geo.y(last.c)}
          stroke={lastUp ? UP : DOWN}
          strokeDasharray="2 2"
          strokeOpacity={0.6}
        />
        <rect x={geo.plotW + 1} y={geo.y(last.c) - 8} width={AXIS_W - 3} height={16} rx={3} fill={lastUp ? UP : DOWN} />
        <text
          x={geo.plotW + AXIS_W / 2 - 1}
          y={geo.y(last.c) + 3}
          textAnchor="middle"
          fontSize="9"
          fontWeight="700"
          fill="#0B1120"
        >
          {fmtPrice(last.c)}
        </text>

        {shown && (
          <g pointerEvents="none">
            <line x1={geo.x(hover)} x2={geo.x(hover)} y1={0} y2={H} stroke={CROSS} strokeOpacity={0.4} strokeDasharray="2 2" />
            <line x1={0} x2={geo.plotW} y1={geo.y(shown.c)} y2={geo.y(shown.c)} stroke={CROSS} strokeOpacity={0.3} strokeDasharray="2 2" />
          </g>
        )}

        {timeMarks.map((i) => (
          <text key={`t${i}`} x={geo.x(i)} y={H + 12} textAnchor="middle" fontSize="9" fill={AXIS}>
            {timeLabel(view[i].t, tfId)}
          </text>
        ))}
      </svg>
      <div className="mt-1 flex justify-end gap-1">
        <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.4))} className="rounded bg-white/5 px-2 py-0.5 text-[11px] text-slate-400">−</button>
        <button type="button" onClick={() => setZoom((z) => Math.min(5, z + 0.4))} className="rounded bg-white/5 px-2 py-0.5 text-[11px] text-slate-400">+</button>
        <button type="button" onClick={() => setZoom(1)} className="rounded bg-white/5 px-2 py-0.5 text-[11px] text-slate-400">сброс</button>
      </div>
    </div>
  );
}
