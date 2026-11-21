import { memo, useEffect, useMemo, useRef, useState } from "react";
import { chartStoreGet, chartStoreSet } from "../../lib/chartStorage";
import { fmtPrice, priceDecimals } from "../../data/markets";
import { pairPriceTick } from "../../lib/pairPriceTick.js";
import { snapToStep } from "../../lib/priceBand.js";
import { depthMark } from "../../lib/chartMath";
import { formatQty } from "../../lib/format";
import { aggregateSide, bookImbalance } from "../../lib/orderBookAgg";
import { haptic } from "../../lib/telegram";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";

const STEPS = [0.1, 1, 10, 50];
const HINT_KEY = "bookLimitHintShown";

function withCum(levels) {
  let cum = 0;
  return levels.map((l) => {
    cum += l.size;
    return { ...l, cum };
  });
}

function CompactOrderBook({ pair, levels = 6, depth, live, onPickPrice, kitUi = false }) {
  const [step, setStep] = useState(1);
  const [bookView, setBookView] = useState("both");
  const [qtyUnit, setQtyUnit] = useState("coin");
  const [hintOpen, setHintOpen] = useState(false);

  useEffect(() => {
    let dismissTimer;
    chartStoreGet(HINT_KEY).then((v) => {
      if (v === "1") return;
      setHintOpen(true);
      chartStoreSet(HINT_KEY, "1");
      dismissTimer = setTimeout(() => setHintOpen(false), 3000);
    });
    return () => {
      if (dismissTimer) clearTimeout(dismissTimer);
    };
  }, []);

  const spreadFmt = (spr, midPx) => {
    if (!(spr > 0) || !(midPx > 0)) return { abs: "—", pct: "—" };
    const dec = Math.max(1, priceDecimals(midPx) - 1);
    const abs = spr.toLocaleString("ru-RU", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const pct = ((spr / midPx) * 100).toLocaleString("ru-RU", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
    return { abs, pct };
  };

  const hasDepth = Boolean(depth?.asks?.length || depth?.bids?.length);
  const pxTick = pairPriceTick(pair);

  const { asks, bids, mid, mark, imb, spread, spreadPct } = useMemo(() => {
    if (hasDepth) {
      const okQty = (l) => Number(l.size) > 1e-8;
      const rawAsks = [...depth.asks].filter(okQty).sort((a, b) => a.price - b.price);
      const rawBids = [...depth.bids].filter(okQty).sort((a, b) => b.price - a.price);
      const asksAgg = withCum(aggregateSide(rawAsks, step, "ask").slice(0, levels));
      const bidsAgg = withCum(aggregateSide(rawBids, step, "bid").slice(0, levels));
      const bestAsk = asksAgg[0]?.price ?? 0;
      const bestBid = bidsAgg[0]?.price ?? 0;
      const midPx = depthMark(depth) ?? pair.price;
      const spr = bestAsk > 0 && bestBid > 0 ? bestAsk - bestBid : 0;
      const sprPct = midPx > 0 ? (spr / midPx) * 100 : 0;
      return {
        asks: asksAgg,
        bids: bidsAgg,
        mid: snapToStep(midPx, pxTick),
        mark: snapToStep(midPx, pxTick),
        imb: bookImbalance(rawBids, rawAsks),
        spread: spr,
        spreadPct: sprPct,
      };
    }
    return {
      asks: [],
      bids: [],
      mid: pair?.price ?? 0,
      mark: pair?.price ?? 0,
      imb: { buyPct: 50, sellPct: 50 },
      spread: 0,
      spreadPct: 0,
    };
  }, [depth, hasDepth, pair, levels, step, pxTick]);

  const maxCum = Math.max(...asks.map((a) => a.cum), ...bids.map((b) => b.cum), 1);
  const prevMid = useRef(mid);
  const midUp = useRef(true);
  if (mid !== prevMid.current) {
    midUp.current = mid >= prevMid.current;
    prevMid.current = mid;
  }

  const pick = (l, side) => {
    if (!onPickPrice) return;
    haptic("light");
    onPickPrice({ price: l.price, side: side === "bid" ? "long" : "short" });
  };

  const fmtSize = (size, price) => {
    if (qtyUnit === "usdt") return formatQty(size * price, 0.01);
    return formatQty(size, pair?.step ?? 0.0001);
  };

  const line = (l, side) => {
    const depthPct = (l.cum / maxCum) * 100;
    if (kitUi) {
      const cls = `ob3 ${side === "ask" ? "ask" : "bid"}`;
      const body = (
        <>
          <i style={{ width: `${depthPct}%` }} aria-hidden />
          <span className={`ob-p ${side === "ask" ? "dn" : "up"}`}>{fmtPrice(l.price, pxTick)}</span>
          <span className="ob-q num mu">{fmtSize(l.size, l.price)}</span>
          <span className="ob-s num mu">{fmtSize(l.cum, l.price)}</span>
        </>
      );
      if (!onPickPrice) {
        return (
          <div key={`${side}-${l.price}`} className={cls}>
            {body}
          </div>
        );
      }
      return (
        <button key={`${side}-${l.price}`} type="button" className={cls} onClick={() => pick(l, side)} style={{ touchAction: "manipulation" }}>
          {body}
        </button>
      );
    }
    const inner = (
      <>
        <span
          className="absolute inset-y-0 right-0"
          style={{
            width: `${depthPct}%`,
            background: side === "ask" ? TERMINAL.downDim : TERMINAL.upDim,
          }}
        />
        <span className="relative w-[38%] truncate" style={{ color: side === "ask" ? TERMINAL.down : TERMINAL.up }}>
          {fmtPrice(l.price, pxTick)}
        </span>
        <span className="relative w-[28%] text-right" style={{ color: TERMINAL.muted }}>
          {fmtSize(l.size, l.price)}
        </span>
        <span className="relative w-[34%] text-right" style={{ color: TERMINAL.dim }}>
          {fmtSize(l.cum, l.price)}
        </span>
      </>
    );
    if (!onPickPrice) {
      return (
        <div key={`${side}-${l.price}`} className="relative grid grid-cols-[38%_28%_34%] py-[2px] text-[9px] tabular-nums">
          {inner}
        </div>
      );
    }
    return (
      <button
        key={`${side}-${l.price}`}
        type="button"
        onClick={() => pick(l, side)}
        className="relative grid w-full grid-cols-[38%_28%_34%] rounded py-[2px] text-left text-[9px] tabular-nums active:bg-white/5"
        style={{ touchAction: "manipulation", minHeight: 22 }}
      >
        {inner}
      </button>
    );
  };

  const showAsks = bookView === "both" || bookView === "asks";
  const showBids = bookView === "both" || bookView === "bids";

  const sprLabel = spreadFmt(spread, mid);

  const wrapCls = kitUi
    ? "book-kit flex min-h-0 flex-1 flex-col"
    : "flex min-h-0 flex-1 flex-col rounded-md border border-line/50 bg-card p-1.5";

  if (kitUi) {
    const unit = qtyUnit === "coin" ? pair.contractBase : "USDT";
    return (
      <div className={wrapCls}>
        <div className="between mb-2" style={{ gap: 8 }}>
          <div className="group">
            {STEPS.map((st) => (
              <button key={st} type="button" data-haptic="select" onClick={() => setStep(st)} className={step === st ? "on" : ""}>
                {String(st).replace(".", ",")}
              </button>
            ))}
          </div>
          <div className="group">
            {[
              { id: "both", label: "⇅", title: "Обе стороны" },
              { id: "bids", label: "B", title: "Только покупки" },
              { id: "asks", label: "S", title: "Только продажи" },
            ].map((v) => (
              <button key={v.id} type="button" title={v.title} data-haptic="select" onClick={() => setBookView(v.id)} className={bookView === v.id ? "on" : ""}>
                {v.label}
              </button>
            ))}
          </div>
        </div>
        <div className="split mb-1">
          <span style={{ flex: Math.max(1, imb.buyPct), background: "var(--up)", borderRadius: 4 }} aria-hidden />
          <span style={{ flex: Math.max(1, imb.sellPct), background: "var(--dn)", borderRadius: 4 }} aria-hidden />
        </div>
        <div className="between mb-2 num t12 b">
          <span className="up">Покупки {imb.buyPct.toFixed(0)}%</span>
          <span className="dn">Продажи {imb.sellPct.toFixed(0)}%</span>
        </div>
        <div className="ob3 ob-head">
          <span>Цена, USDT</span>
          <button type="button" className="ob-unit" onClick={() => setQtyUnit((u) => (u === "coin" ? "usdt" : "coin"))}>
            Кол-во, {unit}
          </button>
          <span className="ob-s">Сумма</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {!hasDepth ? (
            <div className="space-y-1 py-2">
              {Array.from({ length: levels * 2 + 1 }).map((_, i) => (
                <div key={i} className="sk mx-1 h-5 rounded" />
              ))}
            </div>
          ) : null}
          {hasDepth && showAsks && asks.slice().reverse().filter((l) => Number(l.size) > 1e-8).map((l) => line(l, "ask"))}
          <div className="ob-mid">
            <div>
              <div className={`h t20 num ${midUp.current ? "up" : "dn"}`}>
                {fmtPrice(mid, pxTick)} {midUp.current ? "▲" : "▼"}
              </div>
              <div className="lbl t12 num">Mark {fmtPrice(mark, pxTick)}</div>
            </div>
            {spread > 0 ? (
              <div className="lbl t12 num" style={{ textAlign: "right" }}>
                Спред {sprLabel.abs}
                <br />
                {sprLabel.pct}%
              </div>
            ) : null}
          </div>
          {hasDepth && showBids && bids.filter((l) => Number(l.size) > 1e-8).map((l) => line(l, "bid"))}
        </div>
        {onPickPrice ? <p className="lbl t12" style={{ textAlign: "center", marginTop: 8 }}>Тап по цене — подставить в лимитный ордер</p> : null}
      </div>
    );
  }

  return (
    <div className={wrapCls} style={kitUi ? undefined : terminalBorderStyle}>
      {hintOpen && onPickPrice ? (
        <button
          type="button"
          className="mb-1.5 rounded-md border border-accent/40 bg-accent/10 px-2 py-1.5 text-left text-[9px] leading-snug text-slate-200"
          onClick={() => setHintOpen(false)}
        >
          Нажмите на цену в стакане — подставится в лимитный ордер
        </button>
      ) : null}
      <div className="mb-1 flex items-center justify-end gap-1">
        <div className={kitUi ? "group" : "flex gap-0.5"}>
          {[
            { id: "both", label: "⇅" },
            { id: "bids", label: "B" },
            { id: "asks", label: "S" },
          ].map((v) => (
            <button
              key={v.id}
              type="button"
              title={v.id}
              data-haptic="select"
              onClick={() => setBookView(v.id)}
              className={
                kitUi
                  ? bookView === v.id
                    ? "on"
                    : ""
                  : "min-h-[28px] min-w-[28px] rounded px-1 text-[9px] font-bold"
              }
              style={
                kitUi
                  ? undefined
                  : {
                      background: bookView === v.id ? TERMINAL.chip : "transparent",
                      color: bookView === v.id ? TERMINAL.text : TERMINAL.muted,
                    }
              }
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>
      {kitUi ? (
        <>
          <div className="split mb-1">
            <span style={{ flex: Math.max(1, imb.buyPct), background: "var(--up)", borderRadius: 4 }} aria-hidden />
            <span style={{ flex: Math.max(1, imb.sellPct), background: "var(--dn)", borderRadius: 4 }} aria-hidden />
          </div>
          <div className="between mb-1 num t11 mu">
            <span>Покупки {imb.buyPct.toFixed(0)}%</span>
            <span>Продажи {imb.sellPct.toFixed(0)}%</span>
          </div>
        </>
      ) : (
        <>
          <div className="mb-1 flex h-1 overflow-hidden rounded-full" style={{ background: TERMINAL.chip }}>
            <span className="bg-up/80 transition-all duration-300" style={{ width: `${imb.buyPct}%` }} />
            <span className="bg-down/80 transition-all duration-300" style={{ width: `${imb.sellPct}%` }} />
          </div>
          <div className="mb-1 flex items-center justify-between gap-1 text-[8px] tabular-nums" style={{ color: TERMINAL.muted }}>
            <span>Покупки {imb.buyPct.toFixed(0)}%</span>
            <span className="text-slate-600">|</span>
            <span>Продажи {imb.sellPct.toFixed(0)}%</span>
          </div>
        </>
      )}
      <div className="mb-1 text-right">
        <button type="button" className="text-[8px] text-slate-500 underline-offset-2" onClick={() => setQtyUnit((u) => (u === "coin" ? "usdt" : "coin"))}>
          Кол-во в {qtyUnit === "coin" ? pair.contractBase : "USDT"}
        </button>
      </div>
      <div className={kitUi ? "group mb-1" : "mb-1 flex gap-0.5"}>
        {STEPS.map((s) => (
          <button
            key={s}
            type="button"
            data-haptic="select"
            onClick={() => setStep(s)}
            className={kitUi ? (step === s ? "on" : "") : "flex-1 rounded py-0.5 text-[8px] font-semibold"}
            style={
              kitUi
                ? undefined
                : {
                    background: step === s ? TERMINAL.chip : "transparent",
                    color: step === s ? TERMINAL.text : TERMINAL.muted,
                  }
            }
          >
            {s}
          </button>
        ))}
      </div>
      <div
        className={
          kitUi
            ? "mb-0.5 ob3 text-[10px] uppercase mu"
            : "mb-0.5 grid grid-cols-[38%_28%_34%] text-[7px] uppercase text-slate-600"
        }
      >
        <span>Цена (USDT)</span>
        <span className="text-right">Кол-во ({qtyUnit === "coin" ? pair.contractBase : "USDT"})</span>
        <span className="text-right">Сумма</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!hasDepth ? (
          <div className="space-y-1 py-2">
            {Array.from({ length: levels * 2 + 1 }).map((_, i) => (
              <div key={i} className="mx-1 h-4 animate-pulse rounded bg-slate-800/80" />
            ))}
          </div>
        ) : null}
        {hasDepth && showAsks && asks.slice().reverse().filter((l) => Number(l.size) > 1e-8).map((l) => line(l, "ask"))}
        <div
          className={`my-1 border-y border-line/40 text-center tabular-nums ${kitUi ? "py-1.5 text-[11px] leading-snug" : "py-1 text-[9px] leading-snug"}`}
          style={kitUi ? { minHeight: 11 } : undefined}
        >
          <span className="font-bold" style={{ color: TERMINAL.text }}>
            {fmtPrice(mid, pxTick)}
          </span>
          {spread > 0 ? (
            <span className="block text-[8px] text-slate-500">
              спред {sprLabel.abs} ({sprLabel.pct}%)
            </span>
          ) : null}
          <span className="block text-[8px] text-slate-600">Маркировка {fmtPrice(mark, pxTick)}</span>
        </div>
        {hasDepth && showBids && bids.filter((l) => Number(l.size) > 1e-8).map((l) => line(l, "bid"))}
      </div>
    </div>
  );
}

export default memo(
  CompactOrderBook,
  (a, b) =>
    a.depth === b.depth &&
    a.pair?.key === b.pair?.key &&
    a.live === b.live &&
    a.levels === b.levels &&
    a.onPickPrice === b.onPickPrice,
);
