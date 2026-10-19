import { useEffect, useState } from "react";
import { cleanInput, num } from "../../lib/tradeUtils";
import { addAlert, loadAlerts, removeAlert } from "../../lib/priceAlerts";
import { closingConfirmation, showBackButton, haptic } from "../../lib/telegram";
import { fmtPrice } from "../../data/markets";
import { Button } from "../ui";

export default function PriceAlertSheet({ open, onClose, symbol, markPrice }) {
  const [condition, setCondition] = useState("above");
  const [price, setPrice] = useState("");
  const [list, setList] = useState(() => loadAlerts());

  useEffect(() => {
    closingConfirmation(open);
    if (!open) return undefined;
    setList(loadAlerts());
    return showBackButton(onClose);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60">
      <div className="w-full max-w-md rounded-t-2xl border-t border-line bg-card p-4 pb-8">
        <h3 className="text-sm font-semibold text-white">🔔 Алерт · {symbol}</h3>
        <p className="mt-1 text-[10px] text-slate-500">Локально на устройстве. Push в Telegram — после API /api/alerts.</p>
        <div className="mt-3 flex gap-2">
          {["above", "below"].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCondition(c)}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold ${condition === c ? "bg-accent text-white" : "bg-ink text-slate-400"}`}
            >
              {c === "above" ? "Выше" : "Ниже"}
            </button>
          ))}
        </div>
        <input
          className="mt-2 w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm text-white"
          placeholder={fmtPrice(markPrice)}
          value={price}
          onChange={(e) => setPrice(cleanInput(e.target.value))}
        />
        <Button
          className="mt-3 w-full"
          onClick={() => {
            const p = num(price) || markPrice;
            if (!(p > 0)) return;
            addAlert({ symbol, condition, price: p });
            setList(loadAlerts());
            haptic("light");
            setPrice("");
          }}
        >
          Добавить алерт
        </Button>
        <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-[11px]">
          {list.filter((a) => a.symbol === symbol).map((a) => (
            <li key={a.id} className="flex justify-between rounded bg-ink/60 px-2 py-1.5">
              <span>
                {a.condition === "above" ? ">" : "<"} {fmtPrice(a.price)}
              </span>
              <button type="button" className="text-down" onClick={() => { removeAlert(a.id); setList(loadAlerts()); }}>
                ✕
              </button>
            </li>
          ))}
        </ul>
        <Button variant="secondary" className="mt-3 w-full" onClick={onClose}>
          Закрыть
        </Button>
      </div>
    </div>
  );
}
