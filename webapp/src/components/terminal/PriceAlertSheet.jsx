import { useEffect, useRef, useState } from "react";
import { cleanInput, num } from "../../lib/tradeUtils";
import { addAlert, loadAlerts, removeAlert } from "../../lib/priceAlerts";
import { closingConfirmation, haptic, hapticSuccess } from "../../lib/telegram";
import { fmtPrice } from "../../data/markets";
import { Button } from "../ui";
import BottomSheet from "../ui/BottomSheet";

export default function PriceAlertSheet({ open, onClose, symbol, markPrice, notify }) {
  const [condition, setCondition] = useState("above");
  const [price, setPrice] = useState("");
  const [list, setList] = useState(() => loadAlerts());
  const inputRef = useRef(null);

  useEffect(() => {
    closingConfirmation(open);
    return () => closingConfirmation(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setList(loadAlerts());
    const px = markPrice > 0 ? String(markPrice).replace(".", ",") : "";
    setPrice(px);
    const t = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 200);
    return () => clearTimeout(t);
  }, [open, markPrice, symbol]);

  const submit = () => {
    const p = num(price) || markPrice;
    if (!(p > 0)) return;
    addAlert({ symbol, condition, price: p });
    hapticSuccess();
    notify?.("Алерт добавлен");
    onClose();
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={`🔔 Алерт · ${symbol}`} zIndex={72}>
      <div className="flex gap-2">
        {["above", "below"].map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCondition(c)}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold ${condition === c ? "bg-accent text-white" : "bg-slate-100 text-slate-500"}`}
          >
            {c === "above" ? "Выше" : "Ниже"}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[10px] text-slate-500">Текущая: {fmtPrice(markPrice)}</p>
      <input
        ref={inputRef}
        className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-slate-900"
        inputMode="decimal"
        value={price}
        onChange={(e) => setPrice(cleanInput(e.target.value))}
      />
      <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-[11px]">
        {list
          .filter((a) => a.symbol === symbol)
          .map((a) => (
            <li key={a.id} className="flex justify-between rounded bg-ink/60 px-2 py-1.5">
              <span>
                {a.condition === "above" ? ">" : "<"} {fmtPrice(a.price)}
              </span>
              <button
                type="button"
                className="text-down"
                onClick={() => {
                  removeAlert(a.id);
                  setList(loadAlerts());
                }}
              >
                ✕
              </button>
            </li>
          ))}
      </ul>
      <Button className="mt-3 w-full" onClick={submit}>
        Добавить алерт
      </Button>
    </BottomSheet>
  );
}
