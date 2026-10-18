import { fmtPrice } from "../../data/markets";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";

/** Лента последних сделок MEXC. */
export default function TradesTape({ pair, trades = [], live }) {
  return (
    <div className="mt-1.5 rounded-md border p-1.5" style={{ background: TERMINAL.panel, ...terminalBorderStyle }}>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[9px] font-semibold uppercase tracking-wide" style={{ color: TERMINAL.muted }}>
          Сделки
        </span>
        {live && <span className="text-[8px] font-semibold text-up">LIVE</span>}
      </div>
      <div className="max-h-[88px] space-y-px overflow-y-auto">
        {trades.length ? (
          trades.map((r, i) => (
            <div key={`${r.price}-${i}`} className="flex justify-between text-[9px] tabular-nums">
              <span className={r.side === "buy" ? "text-up" : "text-down"}>{fmtPrice(r.price)}</span>
              <span style={{ color: TERMINAL.muted }}>{Number(r.qty).toFixed(3)}</span>
            </div>
          ))
        ) : (
          <p className="py-2 text-center text-[9px]" style={{ color: TERMINAL.dim }}>
            —
          </p>
        )}
      </div>
    </div>
  );
}
