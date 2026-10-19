import { fmtPrice } from "../../data/markets";
import { formatQty } from "../../lib/format";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";

function fmtTradeTime(ts) {
  if (!ts) return "—";
  const d = new Date(typeof ts === "number" ? ts : Date.parse(ts));
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** Лента последних сделок MEXC. */
export default function TradesTape({ pair, trades = [], live, className = "" }) {
  return (
    <div
      className={`rounded-md border border-line/50 bg-card p-1.5 ${className}`}
      style={terminalBorderStyle}
    >
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[9px] font-semibold uppercase tracking-wide" style={{ color: TERMINAL.muted }}>
          Лента
        </span>
      </div>
      <div className="mb-0.5 grid grid-cols-3 text-[7px] uppercase text-slate-600">
        <span>Цена</span>
        <span className="text-right">Кол-во</span>
        <span className="text-right">Время</span>
      </div>
      <div className="max-h-[220px] space-y-px overflow-y-auto">
        {trades.length ? (
          trades.map((r, i) => (
            <div key={`${r.price}-${r.ts ?? i}`} className="grid grid-cols-3 text-[9px] tabular-nums">
              <span className={r.side === "buy" ? "text-up" : "text-down"}>{fmtPrice(r.price)}</span>
              <span className="text-right" style={{ color: TERMINAL.muted }}>
                {formatQty(r.qty, pair?.step ?? 0.001)}
              </span>
              <span className="text-right text-slate-600">{fmtTradeTime(r.ts ?? r.time ?? r.t)}</span>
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
