// Свечной график на чистом SVG (без внешних библиотек).
//
// Доступность цвета: зелёный/красный плохо различимы при дейтеранопии (ΔE 7.4),
// поэтому направление кодируется ещё и формой — растущая свеча ПОЛАЯ (контур),
// падающая — ЗАЛИТАЯ. В подсказке направление подписано словом.

import { useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice } from "../data/markets";

const UP = "#22C55E";
const DOWN = "#EF4444";
const SURFACE = "#111827";
const GRID = "rgba(148,163,184,0.08)";
const AXIS_TEXT = "#64748B";

const H = 210; // общая высота
const PRICE_H = 158; // зона цены
const VOL_TOP = 172; // начало зоны объёма
const AXIS_W = 58; // правая ось цен
const PAD_TOP = 8;

function timeLabel(t, tfId) {
  const d = new Date(t);
  if (tfId === "1d") return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
  return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

/** «Красивые» шаги для оси цен. */
function niceTicks(min, max, count = 4) {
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
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view = useMemo(() => {
    const count = Math.max(12, Math.round(candles.length / zoom));
    const end = Math.max(count, candles.length - offset);
    const start = Math.max(0, end - count);
    return candles.slice(start, end);
  }, [candles, zoom, offset]);

  const geo = useMemo(() => {
    const plotW = width - AXIS_W;
    const lo = Math.min(...view.map((c) => c.l));
    const hi = Math.max(...view.map((c) => c.h));
    const pad = (hi - lo) * 0.08;
    const min = lo - pad;
    const max = hi + pad;
    const y = (p) => PAD_TOP + (1 - (p - min) / (max - min)) * (PRICE_H - PAD_TOP);
    const slot = plotW / view.length;
    const body = Math.max(2, Math.min(9, slot * 0.62));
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

  // Подписи времени: 4 равномерные отметки
  const timeMarks = [0.12, 0.38, 0.64, 0.9].map((f) => Math.round(f * (view.length - 1)));

  return (
    <div ref={wrapRef} className="relative select-none" style={{ touchAction: "pan-y" }}>
      {/* Подсказка OHLC */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-5 items-center gap-2 overflow-hidden whitespace-nowrap text-[10px] font-medium text-slate-400">
        {shown ? (
          <>
            <span className={shown.c >= shown.o ? "text-up" : "text-down"}>{shown.c >= shown.o ? "▲ Рост" : "▼ Падение"}</span>
            <span>O {fmtPrice(shown.o)}</span>
            <span>H {fmtPrice(shown.h)}</span>
            <span>L {fmtPrice(shown.l)}</span>
            <span className="text-slate-200">C {fmtPrice(shown.c)}</span>
          </>
        ) : (
          <span className="text-slate-500">Тап по графику ставит тейк · −/+ приближает</span>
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
          setZoom((z) => Math.min(6, Math.max(1, z + (e.deltaY < 0 ? 0.4 : -0.4))));
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="Свечной график цены"
      >
        {/* Сетка и ось цен */}
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={0} x2={geo.plotW} y1={geo.y(t)} y2={geo.y(t)} stroke={GRID} />
            <text x={width - 4} y={geo.y(t) + 3} textAnchor="end" fontSize="9.5" fill={AXIS_TEXT}>
              {fmtPrice(t)}
            </text>
          </g>
        ))}
        <line x1={0} x2={geo.plotW} y1={VOL_TOP - 6} y2={VOL_TOP - 6} stroke={GRID} />

        {/* Объём */}
        {view.map((c, i) => (
          <rect
            key={`v${i}`}
            x={geo.x(i) - geo.body / 2}
            y={geo.vy(c.v)}
            width={geo.body}
            height={H - 4 - geo.vy(c.v)}
            rx={1}
            fill={c.c >= c.o ? UP : DOWN}
            opacity={hover === i ? 0.55 : 0.22}
          />
        ))}

        {/* Свечи */}
        {view.map((c, i) => {
          const up = c.c >= c.o;
          const color = up ? UP : DOWN;
          const top = geo.y(Math.max(c.o, c.c));
          const bottom = geo.y(Math.min(c.o, c.c));
          const bh = Math.max(1.2, bottom - top);
          return (
            <g key={i} opacity={hover == null || hover === i ? 1 : 0.55}>
              <line x1={geo.x(i)} x2={geo.x(i)} y1={geo.y(c.h)} y2={geo.y(c.l)} stroke={color} strokeWidth={1} />
              <rect
                x={geo.x(i) - geo.body / 2 + (up ? 0.5 : 0)}
                y={top + (up ? 0.5 : 0)}
                width={geo.body - (up ? 1 : 0)}
                height={Math.max(1, bh - (up ? 1 : 0))}
                rx={1}
                fill={up ? SURFACE : color}
                stroke={up ? color : "none"}
                strokeWidth={up ? 1 : 0}
              />
            </g>
          );
        })}

        {/* Метки входа, тейка и стопа */}
        {levels.filter((l) => l?.price > 0).map((l) => (
          <g key={l.label}>
            <line x1={0} x2={geo.plotW} y1={geo.y(l.price)} y2={geo.y(l.price)} stroke={l.color} strokeDasharray="4 3" strokeOpacity={0.85} />
            <rect x={4} y={geo.y(l.price) - 8} width={34} height={14} rx={3} fill={l.color} />
            <text x={21} y={geo.y(l.price) + 2.5} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0B1120">{l.label}</text>
          </g>
        ))}

        {/* Линия последней цены */}
        <line
          x1={0}
          x2={geo.plotW}
          y1={geo.y(last.c)}
          y2={geo.y(last.c)}
          stroke={lastUp ? UP : DOWN}
          strokeDasharray="3 3"
          strokeOpacity={0.7}
        />
        <rect x={geo.plotW + 2} y={geo.y(last.c) - 8} width={AXIS_W - 4} height={16} rx={4} fill={lastUp ? UP : DOWN} />
        <text
          x={geo.plotW + AXIS_W / 2}
          y={geo.y(last.c) + 3.5}
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="700"
          fill={lastUp ? "#0B1120" : "#fff"}
        >
          {fmtPrice(last.c)}
        </text>

        {/* Перекрестие */}
        {shown && (
          <g pointerEvents="none">
            <line x1={geo.x(hover)} x2={geo.x(hover)} y1={0} y2={H} stroke="#60A5FA" strokeOpacity={0.5} strokeDasharray="2 3" />
            <line x1={0} x2={geo.plotW} y1={geo.y(shown.c)} y2={geo.y(shown.c)} stroke="#60A5FA" strokeOpacity={0.35} strokeDasharray="2 3" />
          </g>
        )}

        {/* Время */}
        {timeMarks.map((i) => (
          <text key={`t${i}`} x={geo.x(i)} y={H + 14} textAnchor="middle" fontSize="9.5" fill={AXIS_TEXT}>
            {timeLabel(view[i].t, tfId)}
          </text>
        ))}
        {shown && (
          <g pointerEvents="none">
            <rect x={Math.min(Math.max(geo.x(hover) - 30, 0), geo.plotW - 60)} y={H + 2} width={60} height={16} rx={4} fill="#1E293B" />
            <text
              x={Math.min(Math.max(geo.x(hover), 30), geo.plotW - 30)}
              y={H + 13.5}
              textAnchor="middle"
              fontSize="9.5"
              fill="#E2E8F0"
            >
              {timeLabel(shown.t, tfId)}
            </text>
          </g>
        )}
      </svg>
      <div className="mt-1 flex justify-end gap-1">
        <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} className="rounded-lg bg-ink px-2.5 py-1 text-[11px] text-slate-300">−</button>
        <button type="button" onClick={() => setZoom((z) => Math.min(6, z + 0.5))} className="rounded-lg bg-ink px-2.5 py-1 text-[11px] text-slate-300">+</button>
        <button type="button" onClick={() => { setZoom(1); setOffset(0); }} className="rounded-lg bg-ink px-2.5 py-1 text-[11px] text-slate-300">сброс</button>
      </div>
    </div>
  );
}
