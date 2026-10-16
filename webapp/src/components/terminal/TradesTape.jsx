import { useMemo } from "react";
import { fmtPrice } from "../../data/markets";

/** Лента сделок (этап 2 — live с биржи; сейчас синтетика от цены). */
export default function TradesTape({ pair, count = 8 }) {
  const rows = useMemo(() => {
    const seed = pair.symbol.length * 997;
    const out = [];
    let p = pair.price;
    for (let i = 0; i < count; i++) {
      const dir = (seed + i * 17) % 3 !== 0;
      p *= 1 + (dir ? 1 : -1) * (((seed + i) % 7) + 1) * 0.00008;
      out.push({ id: i, price: p, side: dir ? "buy" : "sell", qty: 0.02 + ((seed + i) % 5) * 0.01 });
    }
    return out;
  }, [pair, count]);

  return (
    <div className="mt-1.5 rounded-lg border border-line/40 bg-[#0B0E11]/80 p-1.5">
      <div className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-slate-500">Сделки</div>
      <div className="max-h-[88px] space-y-px overflow-y-auto">
        {rows.map((r) => (
          <div key={r.id} className="flex justify-between text-[9px] tabular-nums">
            <span className={r.side === "buy" ? "text-up" : "text-down"}>{fmtPrice(r.price)}</span>
            <span className="text-slate-500">{r.qty.toFixed(3)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
