import { useEffect, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { signed } from "../../lib/format";
import { cleanInput, num } from "../../lib/tradeUtils";
import { haptic, hapticSuccess } from "../../lib/telegram";
import { estimateClosePnl, positionPnl } from "../../paper/services";
import { positionQty } from "../../lib/perpPosition";
import { usePaper } from "../../paper/PaperContext";
import BottomSheet from "../ui/BottomSheet";

const TP_ROI = [10, 25, 50, 100];
const SL_ROI = [10, 25, 50, 75];

const toInput = (v) => (Number(v) > 0 ? String(Number(Number(v).toPrecision(10))) : "");

function priceForRoi(pos, roiPct, sign) {
  const entry = Number(pos.entry);
  const qty = Number(pos.qty);
  const margin = Number(pos.margin);
  if (!(entry > 0) || !(qty > 0) || !(margin > 0)) return 0;
  const dir = pos.side === "long" ? 1 : -1;
  const raw = entry + (dir * sign * margin * (roiPct / 100)) / qty;
  const entryDecimals = (String(pos.entry).split(".")[1] || "").length;
  const decimals = Math.min(10, Math.max(entryDecimals, entry >= 1 ? 1 : 6));
  return Number(raw.toFixed(decimals));
}

function validate(kind, value, { long, entry, liq }) {
  if (value === "") return null;
  const v = num(value);
  if (!(v > 0)) return "Введите цену";
  if (kind === "tp") {
    if (long && v <= entry) return "TP должен быть выше цены входа";
    if (!long && v >= entry) return "TP должен быть ниже цены входа";
  } else {
    if (long && v >= entry) return "SL должен быть ниже цены входа";
    if (!long && v <= entry) return "SL должен быть выше цены входа";
    if (liq > 0 && (long ? v <= liq : v >= liq)) return "SL за ценой ликвидации";
  }
  return null;
}

function Field({ kind, value, onChange, onPreset, presets, error, estimate, roi, hadValue, onRemove, disabledPreset, placeholder }) {
  const tp = kind === "tp";
  return (
    <div className={`tpsl-field ${tp ? "is-tp" : "is-sl"}`}>
      <div className="tpsl-field-head">
        <span className="tpsl-field-title">{tp ? "Тейк-профит" : "Стоп-лосс"}</span>
        {hadValue ? (
          <button type="button" className="tpsl-remove" onClick={onRemove}>
            Убрать
          </button>
        ) : null}
      </div>
      <label className={`tpsl-input ${error ? "has-error" : ""}`}>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(cleanInput(e.target.value))}
        />
        {value ? (
          <button type="button" className="tpsl-clear" aria-label="Очистить" onClick={() => onChange("")}>
            ×
          </button>
        ) : null}
        <span className="tpsl-suffix">USDT</span>
      </label>
      <div className="tpsl-presets">
        {presets.map((p) => (
          <button key={p} type="button" disabled={disabledPreset(p)} onClick={() => onPreset(p)}>
            {tp ? "+" : "−"}
            {p}%
          </button>
        ))}
      </div>
      <p className={`tpsl-hint ${error ? "dn" : ""}`}>
        {error
          ? error
          : estimate != null
            ? (
                <>
                  {tp ? "Прибыль" : "Убыток"} ≈{" "}
                  <b className={estimate >= 0 ? "up" : "dn"}>
                    {signed(estimate)} USDT · {roi > 0 ? "+" : ""}
                    {roi.toFixed(1)}%
                  </b>
                </>
              )
            : tp
              ? "Не задан — выберите % ROI или введите цену"
              : "Не задан — защитите позицию от сильного движения"}
      </p>
    </div>
  );
}

export default function TpSlEditorSheet({ open, onClose, position, markPrice, notify, kitUi = false }) {
  const { run, busy } = usePaper();
  const [tpText, setTpText] = useState("");
  const [slText, setSlText] = useState("");
  const [saving, setSaving] = useState(false);
  const posId = position?.id;

  useEffect(() => {
    if (!open || !position) return;
    setTpText(toInput(position.tp));
    setSlText(toInput(position.sl));
    // только при открытии: фоновый опрос состояния не должен стирать ввод
  }, [open, posId]);

  if (!position) return null;

  const pos = position;
  const long = pos.side === "long";
  const entry = Number(pos.entry);
  const liq = Number(pos.liq) || 0;
  const margin = Number(pos.margin) || 0;
  const qty = positionQty(pos);
  const mark = markPrice > 0 ? markPrice : positionPnl(pos).mark;
  const ctx = { long, entry, liq };

  const tpError = validate("tp", tpText, ctx);
  const slError = validate("sl", slText, ctx);
  const tpVal = tpText !== "" && !tpError ? num(tpText) : null;
  const slVal = slText !== "" && !slError ? num(slText) : null;
  const tpPnl = tpVal ? estimateClosePnl(pos, tpVal, qty) : null;
  const slPnl = slVal ? estimateClosePnl(pos, slVal, qty) : null;
  const roiOf = (p) => (p != null && margin > 0 ? (p / margin) * 100 : 0);

  const initTp = toInput(pos.tp);
  const initSl = toInput(pos.sl);
  const changed = tpText !== initTp || slText !== initSl;
  const canSubmit = changed && !tpError && !slError && !saving && !busy;

  const setPreset = (kind, roi) => {
    haptic("light");
    const price = priceForRoi(pos, roi, kind === "tp" ? 1 : -1);
    if (!(price > 0)) return;
    const s = toInput(price);
    if (kind === "tp") setTpText(s);
    else setSlText(s);
  };

  const slPresetBlocked = (roi) => {
    const p = priceForRoi(pos, roi, -1);
    return !(p > 0) || (liq > 0 && (long ? p <= liq : p >= liq));
  };

  const save = async (tp, sl, okMsg) => {
    setSaving(true);
    const r = await run("updateTpsl", { positionId: pos.id, tp, sl });
    setSaving(false);
    if (r.ok) {
      hapticSuccess();
      notify?.(okMsg);
      return true;
    }
    if (!r.ignored) notify?.(r.error || "Не удалось обновить TP/SL");
    return false;
  };

  const submit = async () => {
    if (!canSubmit) return;
    haptic("medium");
    const ok = await save(tpVal, slVal, "TP/SL сохранены");
    if (ok) onClose();
  };

  const remove = async (kind) => {
    haptic("light");
    const tp = kind === "tp" ? null : initTp ? num(initTp) : null;
    const sl = kind === "sl" ? null : initSl ? num(initSl) : null;
    const ok = await save(tp, sl, kind === "tp" ? "Тейк-профит убран" : "Стоп-лосс убран");
    if (ok) {
      if (kind === "tp") setTpText("");
      else setSlText("");
    }
  };

  const footer = (
    <button
      type="button"
      className={kitUi ? "btn btn-pri btn-block" : "w-full rounded-lg bg-accent py-3 text-sm font-semibold text-[var(--on-ac)] disabled:opacity-40"}
      disabled={!canSubmit}
      onClick={submit}
    >
      {saving ? "Сохраняем…" : changed ? "Подтвердить" : "Без изменений"}
    </button>
  );

  return (
    <BottomSheet open={open} onClose={onClose} title="Тейк-профит / Стоп-лосс" zIndex={90} footer={footer} kitUi={kitUi}>
      <div className="tpsl">
        <div className="tpsl-pos">
          <span className="tpsl-sym">{pos.symbol}</span>
          <span className={`tpsl-chip ${long ? "up" : "dn"}`}>
            {long ? "LONG" : "SHORT"} {pos.leverage}×
          </span>
          <span className="tpsl-qty num">
            {qty.toFixed(4)} {pos.contractBase}
          </span>
        </div>

        <div className="tpsl-ref num">
          <div>
            <span>Вход</span>
            <b>{fmtPrice(entry)}</b>
          </div>
          <div>
            <span>Маркировка</span>
            <b>{fmtPrice(mark)}</b>
          </div>
          <div>
            <span>Ликвидация</span>
            <b className="dn">{liq > 0 ? fmtPrice(liq) : "—"}</b>
          </div>
        </div>

        <Field
          kind="tp"
          value={tpText}
          onChange={setTpText}
          onPreset={(r) => setPreset("tp", r)}
          presets={TP_ROI}
          error={tpError}
          estimate={tpPnl}
          roi={roiOf(tpPnl)}
          hadValue={!!initTp}
          onRemove={() => remove("tp")}
          disabledPreset={() => false}
          placeholder={long ? `Выше ${fmtPrice(entry)}` : `Ниже ${fmtPrice(entry)}`}
        />

        <Field
          kind="sl"
          value={slText}
          onChange={setSlText}
          onPreset={(r) => setPreset("sl", r)}
          presets={SL_ROI}
          error={slError}
          estimate={slPnl}
          roi={roiOf(slPnl)}
          hadValue={!!initSl}
          onRemove={() => remove("sl")}
          disabledPreset={slPresetBlocked}
          placeholder={long ? `Ниже ${fmtPrice(entry)}` : `Выше ${fmtPrice(entry)}`}
        />

        <p className="tpsl-note">
          Срабатывает по цене маркировки и закрывает всю позицию по рынку. Оценка учитывает комиссии.
        </p>
      </div>
    </BottomSheet>
  );
}
