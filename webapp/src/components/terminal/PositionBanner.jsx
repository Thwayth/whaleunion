import { fmtPrice } from "../../data/markets";
import { signed } from "../../lib/format";
import { positionPnl } from "../../paper/services";
import { positionQty } from "../../lib/perpPosition";
import { haptic } from "../../lib/telegram";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";

export default function PositionBanner({ position, now, onClose, onTpsl, onReverse, onShare, kitUi = false }) {
  if (!position) return null;
  const { pnl, grossPnl, roe, mark } = positionPnl(position, now);
  const long = position.side === "long";
  const qty = positionQty(position);
  const sym = position.symbol || `${position.base || position.contractBase || "BTC"}USDT`;
  const base = String(sym).replace(/USDT$/i, "");

  if (kitUi) {
    return (
      <article className="card hl pos-banner">
        <div className="between" style={{ gap: 10, alignItems: "flex-start" }}>
          <div className="col gap4 grow" style={{ minWidth: 0 }}>
            <div className="row gap8" style={{ alignItems: "center", flexWrap: "wrap" }}>
              <span className="b ellipsis t15">
                {base}
                <span className="mu" style={{ fontWeight: 600 }}>
                  USDT
                </span>
              </span>
              <span className={`chip ${long ? "up" : "dn"}`}>
                {long ? "LONG" : "SHORT"} {position.leverage}×
              </span>
            </div>
            <span className="lbl t11 num">
              {qty.toFixed(4)} {position.contractBase} · маркировка {fmtPrice(mark)}
            </span>
          </div>
          <div className="col" style={{ textAlign: "right", flex: "none", gap: 2 }}>
            <div className={`xb num ${pnl >= 0 ? "up" : "dn"}`}>{signed(pnl)}</div>
            <div className={`lbl t11 num ${roe >= 0 ? "up" : "dn"}`}>
              {roe > 0 ? "+" : ""}
              {roe.toFixed(2)}%
            </div>
          </div>
        </div>
        <div className="pos-banner-acts row gap6">
          <button type="button" className="btn btn-sec sm" onClick={() => { haptic("light"); onTpsl?.(); }}>
            TP/SL
          </button>
          <button type="button" className="btn btn-sec sm" onClick={() => { haptic("light"); onReverse?.(); }}>
            Перевернуть
          </button>
          <button
            type="button"
            className="btn btn-sec sm"
            style={{ color: "var(--dn)", borderColor: "color-mix(in srgb, var(--dn) 45%, var(--bd))" }}
            onClick={() => { haptic("light"); onClose?.(); }}
          >
            Закрыть
          </button>
          <button type="button" className="btn btn-sec sm" onClick={() => onShare?.({ position, pnl, grossPnl, roe, mark })}>
            Поделиться
          </button>
        </div>
      </article>
    );
  }

  return (
    <div
      className="mx-2 mb-1 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px]"
      style={{ ...terminalBorderStyle, background: TERMINAL.panel }}
    >
      <div className="min-w-0">
        <span className={`font-bold ${long ? "text-up" : "text-down"}`}>
          {long ? "Лонг" : "Шорт"} {position.leverage}×
        </span>
        <span className="ml-2 tabular-nums text-slate-300">
          {qty.toFixed(4)} {position.contractBase}
        </span>
        <span className={`ml-2 font-semibold tabular-nums ${pnl >= 0 ? "text-up" : "text-down"}`}>
          PnL {signed(pnl)} ({roe > 0 ? "+" : ""}
          {roe.toFixed(2)}%)
        </span>
        <span className="ml-1 text-[9px] text-slate-500">маркировка {fmtPrice(mark)}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        <button type="button" className="rounded bg-ink px-2 py-1 text-[10px] font-semibold" onClick={() => { haptic("light"); onTpsl?.(); }}>
          TP/SL
        </button>
        <button type="button" className="rounded bg-ink px-2 py-1 text-[10px] font-semibold" onClick={() => { haptic("light"); onReverse?.(); }}>
          Перевернуть
        </button>
        <button type="button" className="rounded bg-down/20 px-2 py-1 text-[10px] font-semibold text-down" onClick={() => { haptic("light"); onClose?.(); }}>
          Закрыть
        </button>
        <button type="button" className="rounded bg-accent/20 px-2 py-1 text-[10px] font-semibold text-accent-soft" onClick={() => onShare?.({ position, pnl, grossPnl, roe, mark })}>
          Поделиться
        </button>
      </div>
    </div>
  );
}