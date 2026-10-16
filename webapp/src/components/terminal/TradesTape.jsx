import { fmtPrice } from "../../data/markets";

/** Лента последних сделок MEXC. */
export default function TradesTape({ pair, trades = [], live }) {
  return (
    <div className="mt-1.5 rounded-lg border border-line/40 bg-[#0B0E11]/80 p-1.5">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Сделки</span>
        {live && <span className="text-[8px] font-semibold text-up">LIVE</span>}
      </div>
      <div className="max-h-[88px] space-y-px overflow-y-auto">
        {trades.length ? (
          trades.map((r, i) => (
            <div key={`${r.price}-${i}`} className="flex justify-between text-[9px] tabular-nums">
              <span className={r.side === "buy" ? "text-up" : "text-down"}>{fmtPrice(r.price)}</span>
              <span className="text-slate-500">{Number(r.qty).toFixed(3)}</span>
            </div>
          ))
        ) : (
          <p className="py-2 text-center text-[9px] text-slate-600">—</p>
        )}
      </div>
    </div>
  );
}
