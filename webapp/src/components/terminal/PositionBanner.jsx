import { fmtPrice } from "../../data/markets";
import { signed } from "../../lib/format";
import { positionPnl } from "../../paper/services";
import { positionQty } from "../../lib/perpPosition";
import { haptic } from "../../lib/telegram";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";

export default function PositionBanner({ position, now, onClose, onTpsl, onReverse, onShare }) {
  if (!position) return null;
  const { pnl, grossPnl, roe, mark } = positionPnl(position, now);
  const long = position.side === "long";
  const qty = positionQty(position);

  return (
    <div
      className="mx-2 mb-1 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px]"
      style={{ ...terminalBorderStyle, background: TERMINAL.panel }}
    >
      <div className="min-w-0">
        <span className={`font-bold ${long ? "text-up" : "text-down"}`}>
          {long ? "Лонг" : "Шорт"} {position.leverage}×
        </span>
        <span className="ml-2 tabular-nums text-slate-600">
          {qty.toFixed(4)} {position.contractBase}
        </span>
        <span className={`ml-2 font-semibold tabular-nums ${pnl >= 0 ? "text-up" : "text-down"}`}>
          PnL {signed(pnl)} ({roe > 0 ? "+" : ""}
          {roe.toFixed(2)}%)
        </span>
        <span className="ml-1 text-[9px] text-slate-500">mark {fmtPrice(mark)}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        <button type="button" className="rounded bg-ink px-2 py-1 text-[10px] font-semibold" onClick={() => { haptic("light"); onTpsl?.(); }}>
          TP/SL
        </button>
        <button type="button" className="rounded bg-ink px-2 py-1 text-[10px] font-semibold" onClick={() => { haptic("light"); onReverse?.(); }}>
          Reverse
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
