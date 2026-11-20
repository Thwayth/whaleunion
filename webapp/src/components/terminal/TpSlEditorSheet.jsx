import { useMemo, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { signed } from "../../lib/format";
import { cleanInput, num } from "../../lib/tradeUtils";
import { haptic, hapticSuccess } from "../../lib/telegram";
import { estimateClosePnl, FUTURES_FEE, positionPnl } from "../../paper/services";
import { positionQty } from "../../lib/perpPosition";
import { usePaper } from "../../paper/PaperContext";
import BottomSheet from "../ui/BottomSheet";

export default function TpSlEditorSheet({ open, onClose, position, markPrice, notify, kitUi = false }) {
  const { run, busy } = usePaper();
  const [tpText, setTpText] = useState("");
  const [slText, setSlText] = useState("");
  const [saving, setSaving] = useState(false);

  const pos = position;
  if (!pos) return null;

  const long = pos.side === "long";
  const entry = Number(pos.entry);
  const mark = markPrice > 0 ? markPrice : positionPnl(pos).mark;
  const qty = positionQty(pos);
  const margin = Number(pos.margin);

  const initTp = pos.tp ? String(pos.tp) : "";
  const initSl = pos.sl ? String(pos.sl) : "";

  const tpVal = num(tpText || initTp);
  const slVal = num(slText || initSl);

  const tpValid = Number.isFinite(tpVal) && tpVal > 0 ? (long ? tpVal > entry : tpVal < entry) : false;
  const slValid = Number.isFinite(slVal) && slVal > 0 ? (long ? slVal < entry : slVal > entry) : false;

  const tpEmpty = !(tpText || initTp);
  const slEmpty = !(slText || initSl);

  const tpPnl = tpValid ? estimateClosePnl(pos, tpVal, qty) : null;
  const slPnl = slValid ? estimateClosePnl(pos, slVal, qty) : null;
  const tpRoe = tpPnl != null && margin > 0 ? (tpPnl / margin) * 100 : null;
  const slRoe = slPnl != null && margin > 0 ? (slPnl / margin) * 100 : null;

  const hasChange = (tpText && tpText !== initTp) || (slText && slText !== initSl);

  const tpError = useMemo(() => {
    if (tpEmpty || tpText === "") return null;
    const v = num(tpText || initTp);
    if (!Number.isFinite(v) || v <= 0) return "Введите корректную цену";
    if (long && v <= entry) return "TP должен быть выше входа";
    if (!long && v >= entry) return "TP должен быть ниже входа";
    return null;
  }, [tpText, initTp, tpEmpty, long, entry]);

  const slError = useMemo(() => {
    if (slEmpty || slText === "") return null;
    const v = num(slText || initSl);
    if (!Number.isFinite(v) || v <= 0) return "Введите корректную цену";
    if (long && v >= entry) return "SL должен быть ниже входа";
    if (!long && v <= entry) return "SL должен быть выше входа";
    return null;
  }, [slText, initSl, slEmpty, long, entry]);

  const canSubmit = !tpError && !slError && !saving && !busy;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    haptic("medium");
    setSaving(true);
    const tp = tpText !== "" ? num(tpText) : (initTp ? num(initTp) : null);
    const sl = slText !== "" ? num(slText) : (initSl ? num(initSl) : null);
    const tpFinal = Number.isFinite(tp) && tp > 0 ? tp : null;
    const slFinal = Number.isFinite(sl) && sl > 0 ? sl : null;
    const r = await run("updateTpsl", { positionId: pos.id, tp: tpFinal, sl: slFinal });
    setSaving(false);
    if (r.ok) {
      hapticSuccess();
      notify?.("TP/SL обновлён");
      onClose();
    } else {
      notify?.(r.error || "Не удалось обновить TP/SL");
    }
  };

  const handleClear = async (field) => {
    haptic("light");
    setSaving(true);
    const tp = field === "tp" ? null : (initTp ? num(initTp) : null);
    const sl = field === "sl" ? null : (initSl ? num(initSl) : null);
    const r = await run("updateTpsl", { positionId: pos.id, tp: tp || null, sl: sl || null });
    setSaving(false);
    if (r.ok) {
      hapticSuccess();
      if (field === "tp") setTpText("");
      else setSlText("");
      notify?.(`${field.toUpperCase()} удалён`);
    } else {
      notify?.(r.error || "Ошибка");
    }
  };

  const footer = (
    <button
      type="button"
      className={kitUi ? "btn btn-pri sm w-full" : "w-full rounded-lg bg-accent py-3 text-sm font-semibold text-[var(--on-ac)]"}
      disabled={!canSubmit}
      style={{ opacity: canSubmit ? 1 : 0.4 }}
      onClick={handleSubmit}
    >
      {saving ? "Сохранение…" : "Подтвердить"}
    </button>
  );

  return (
    <BottomSheet open={open} onClose={onClose} title={`TP/SL · ${pos.symbol}`} zIndex={75} footer={footer}>
      <div className="space-y-4 pb-2">
        {/* Position info */}
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>
            <span className={`font-semibold ${long ? "text-up" : "text-down"}`}>
              {long ? "Long" : "Short"}
            </span>{" "}
            {pos.leverage}× · {qty.toFixed(4)} {pos.contractBase}
          </span>
          <span>Маржа {Number(margin).toFixed(2)} USDT</span>
        </div>

        {/* Reference prices */}
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-ink/50 px-3 py-2 text-[11px]">
          <div>
            <div className="text-slate-500">Вход</div>
            <div className="font-semibold text-white">{fmtPrice(entry)}</div>
          </div>
          <div>
            <div className="text-slate-500">Маркировка</div>
            <div className="font-semibold text-white">{fmtPrice(mark)}</div>
          </div>
        </div>

        {/* Take Profit */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-up">Take Profit</label>
            {initTp ? (
              <button
                type="button"
                className="text-[10px] text-slate-500 underline"
                onClick={() => handleClear("tp")}
              >
                Убрать
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="decimal"
              placeholder={initTp || (long ? `> ${fmtPrice(entry)}` : `< ${fmtPrice(entry)}`)}
              value={tpText}
              onChange={(e) => setTpText(cleanInput(e.target.value))}
              className="flex-1 rounded-lg border border-line/60 bg-ink px-3 py-2.5 text-sm text-white outline-none focus:border-up"
            />
          </div>
          {tpError ? (
            <p className="mt-1 text-[10px] text-down">{tpError}</p>
          ) : tpPnl != null ? (
            <p className="mt-1 text-[10px] text-slate-400">
              Прибыль ≈{" "}
              <span className={tpPnl >= 0 ? "text-up" : "text-down"}>
                {signed(tpPnl)} USDT ({tpRoe > 0 ? "+" : ""}{tpRoe.toFixed(1)}%)
              </span>
            </p>
          ) : null}
        </div>

        {/* Stop Loss */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-down">Stop Loss</label>
            {initSl ? (
              <button
                type="button"
                className="text-[10px] text-slate-500 underline"
                onClick={() => handleClear("sl")}
              >
                Убрать
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="decimal"
              placeholder={initSl || (long ? `< ${fmtPrice(entry)}` : `> ${fmtPrice(entry)}`)}
              value={slText}
              onChange={(e) => setSlText(cleanInput(e.target.value))}
              className="flex-1 rounded-lg border border-line/60 bg-ink px-3 py-2.5 text-sm text-white outline-none focus:border-down"
            />
          </div>
          {slError ? (
            <p className="mt-1 text-[10px] text-down">{slError}</p>
          ) : slPnl != null ? (
            <p className="mt-1 text-[10px] text-slate-400">
              Убыток ≈{" "}
              <span className={slPnl >= 0 ? "text-up" : "text-down"}>
                {signed(slPnl)} USDT ({slRoe > 0 ? "+" : ""}{slRoe.toFixed(1)}%)
              </span>
            </p>
          ) : null}
        </div>
      </div>
    </BottomSheet>
  );
}
