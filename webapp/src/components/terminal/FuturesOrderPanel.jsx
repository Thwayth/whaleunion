import { useEffect, useMemo, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { money, signed } from "../../lib/format";
import { haptic, hapticSuccess } from "../../lib/telegram";
import { usePaper } from "../../paper/PaperContext";
import { FUTURES_FEE } from "../../paper/services";
import { cleanInput, num, stepDecimals, tooManyDecimals } from "../../lib/tradeUtils";
import { IconAlert } from "../Icons";
import { Button, Field, Segmented } from "../ui";

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between py-1 text-[11px] font-medium text-slate-300"
    >
      {label}
      <span className={`relative h-5 w-9 rounded-full ${checked ? "bg-accent" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${checked ? "translate-x-[18px]" : "translate-x-0.5"}`} />
      </span>
    </button>
  );
}

function Row({ label, value, valueClass = "text-slate-200" }) {
  return (
    <div className="flex justify-between text-[10px]">
      <span className="text-slate-500">{label}</span>
      <span className={`font-medium tabular-nums ${valueClass}`}>{value}</span>
    </div>
  );
}

export default function FuturesOrderPanel({ pair, notify, chartPrice }) {
  const paperCtx = usePaper();
  const available = Math.max(paperCtx.holdings.USDT ?? 0, 0);

  const [side, setSide] = useState("long");
  const [orderType, setOrderType] = useState("market");
  const [marginMode, setMarginMode] = useState("isolated");
  const [limitPrice, setLimitPrice] = useState("");
  const [triggerPrice, setTriggerPrice] = useState("");
  const [leverage, setLeverage] = useState(10);
  const [sizeUnit, setSizeUnit] = useState("usdt");
  const [size, setSize] = useState("");
  const [tpsl, setTpsl] = useState(false);
  const [tp, setTp] = useState("");
  const [sl, setSl] = useState("");
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState(null);

  useEffect(() => {
    if (!chartPrice) return;
    setTpsl(true);
    setTp(String(chartPrice));
  }, [chartPrice]);

  const maxLev = pair.maxLeverage || 50;
  const lev = Math.min(leverage, maxLev);
  const long = side === "long";
  const entry = orderType === "market" ? pair.price : num(limitPrice) || pair.price;

  const margin = useMemo(() => {
    const s = num(size);
    if (!(s > 0) || !(entry > 0)) return NaN;
    if (sizeUnit === "usdt") return s;
    const notional = s * entry;
    return notional / lev;
  }, [size, sizeUnit, entry, lev]);

  const calc = useMemo(() => {
    const m = margin;
    if (!(m > 0) || !(entry > 0)) return null;
    const notional = m * lev;
    const qty = notional / entry;
    const mmr = 0.004;
    const liq = long ? entry * (1 - 1 / lev + mmr) : entry * (1 + 1 / lev - mmr);
    const pnlAt = (price) => (long ? price - entry : entry - price) * qty;
    return { notional, qty, liq, pnlAt, fee: notional * FUTURES_FEE, margin: m };
  }, [margin, lev, entry, long]);

  const errors = {};
  if (orderType === "limit" && !(num(limitPrice) > 0)) errors.limitPrice = "Цена";
  if (orderType === "conditional") {
    if (!(num(triggerPrice) > 0)) errors.triggerPrice = "Триггер";
    if (!(num(limitPrice) > 0)) errors.limitPrice = "Цена";
  }
  const m = margin;
  if (!(num(size) > 0)) errors.size = "Размер";
  else if (!(m > 0)) errors.size = "—";
  else if (tooManyDecimals(size, sizeUnit === "usdt" ? 2 : stepDecimals(pair.step))) errors.size = "Точность";
  else if (m < 5) errors.size = "Мин. 5 USDT";
  else if (m + (calc?.fee ?? 0) > available + 1e-9) errors.size = "Мало USDT";
  if (tpsl && entry > 0) {
    const t = num(tp);
    const s = num(sl);
    if (tp && !(t > 0)) errors.tp = "TP";
    else if (t > 0 && (long ? t <= entry : t >= entry)) errors.tp = "TP";
    if (sl && !(s > 0)) errors.sl = "SL";
    else if (s > 0 && calc && (long ? s <= calc.liq : s >= calc.liq)) errors.sl = "SL";
  }
  const valid = Object.keys(errors).length === 0;
  const show = (k) => (touched ? errors[k] : undefined);

  const pickPct = (p) => {
    const usable = (available * p) / (1 + lev * FUTURES_FEE);
    const mVal = Math.floor(usable * 100) / 100;
    setSizeUnit("usdt");
    setSize(String(mVal).replace(".", ","));
  };

  const submit = async () => {
    setTouched(true);
    setServerError(null);
    if (!valid) return haptic("medium");
    if (orderType === "conditional") {
      haptic("light");
      notify("Conditional-ордера исполняются как лимит после триггера (упрощённо — лимит по цене)");
    }
    const r = await paperCtx.run("openFutures", {
      base: pair.base,
      contractBase: pair.contractBase,
      mult: pair.mult,
      side,
      leverage: lev,
      margin: m,
      tp: tpsl && num(tp) > 0 ? num(tp) : null,
      sl: tpsl && num(sl) > 0 ? num(sl) : null,
    });
    if (r.ignored) return;
    if (!r.ok) {
      haptic("medium");
      setServerError(r.error);
      return;
    }
    hapticSuccess();
    notify(`${pair.contractBase} ${long ? "Long" : "Short"} ${lev}× @ ${fmtPrice(r.record.entry)}`);
    setSize("");
    setTp("");
    setSl("");
    setTouched(false);
  };

  const levPresets = [1, 5, 10, 20, 50, 100, 200, 300, 500].filter((v) => v <= maxLev).slice(0, 5);
  if (levPresets[levPresets.length - 1] !== maxLev && maxLev > 1) levPresets[levPresets.length - 1] = maxLev;

  return (
    <div className="rounded-lg border border-line/50 bg-card/90 p-2.5">
      <Segmented
        size="lg"
        value={side}
        onChange={(v) => {
          haptic("light");
          setSide(v);
        }}
        options={[
          { id: "long", label: "Long", tone: "up" },
          { id: "short", label: "Short", tone: "down" },
        ]}
      />

      <div className="mt-2 grid grid-cols-3 gap-0.5 rounded-lg bg-ink p-0.5 text-[10px]">
        {[
          { id: "market", label: "Market" },
          { id: "limit", label: "Limit" },
          { id: "conditional", label: "Cond." },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setOrderType(t.id)}
            className={`rounded-md py-1.5 font-semibold ${orderType === t.id ? "bg-card text-white" : "text-slate-500"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-2 flex gap-1">
        {["cross", "isolated"].map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setMarginMode(mode)}
            className={`flex-1 rounded-md border py-1 text-[10px] font-semibold uppercase ${
              marginMode === mode ? "border-accent/50 bg-accent/10 text-accent-soft" : "border-line/60 text-slate-500"
            }`}
          >
            {mode === "cross" ? "Cross" : "Isolated"}
          </button>
        ))}
      </div>
      {marginMode === "cross" && (
        <p className="mt-1 text-[9px] text-slate-500">Cross: маржа считается от всего USDT (отображение; расчёт как isolated).</p>
      )}

      {orderType !== "market" && (
        <Field
          className="mt-2"
          label={orderType === "conditional" ? "Limit цена" : "Цена"}
          inputMode="decimal"
          placeholder={fmtPrice(pair.price)}
          suffix="USDT"
          value={limitPrice}
          onChange={(e) => setLimitPrice(cleanInput(e.target.value))}
          error={show("limitPrice")}
        />
      )}
      {orderType === "conditional" && (
        <Field
          className="mt-2"
          label="Trigger"
          inputMode="decimal"
          placeholder={fmtPrice(pair.price)}
          suffix="USDT"
          value={triggerPrice}
          onChange={(e) => setTriggerPrice(cleanInput(e.target.value))}
          error={show("triggerPrice")}
        />
      )}

      <div className="mt-2">
        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500">
          <span>Плечо {lev}×</span>
          <span>Max {maxLev}×</span>
        </div>
        <input type="range" min={1} max={maxLev} value={lev} onChange={(e) => setLeverage(Number(e.target.value))} className="w-full accent-accent" />
        <div className="mt-1 grid grid-cols-5 gap-0.5">
          {levPresets.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setLeverage(v)}
              className={`rounded py-1 text-[9px] font-semibold ${lev === v ? "bg-accent text-white" : "bg-ink text-slate-500"}`}
            >
              {v}×
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2">
        <div className="mb-1 flex justify-between text-[10px]">
          <span className="text-slate-500">Размер</span>
          <div className="flex rounded bg-ink p-0.5">
            {["usdt", "coin"].map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setSizeUnit(u)}
                className={`rounded px-2 py-0.5 text-[9px] font-semibold ${sizeUnit === u ? "bg-card text-white" : "text-slate-500"}`}
              >
                {u === "usdt" ? "USDT" : pair.contractBase}
              </button>
            ))}
          </div>
        </div>
        <Field
          inputMode="decimal"
          placeholder="0"
          suffix={sizeUnit === "usdt" ? "USDT" : pair.contractBase}
          value={size}
          onChange={(e) => setSize(cleanInput(e.target.value))}
          error={show("size")}
          hint={`Avail ${money(available)}`}
        />
        <div className="mt-1 grid grid-cols-4 gap-0.5">
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <button key={p} type="button" onClick={() => pickPct(p)} className="rounded bg-ink py-1 text-[9px] font-semibold text-slate-400">
              {p * 100}%
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 rounded-md border border-line/50 p-2">
        <Switch checked={tpsl} onChange={setTpsl} label="TP / SL" />
        {tpsl && (
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Field label="TP" inputMode="decimal" value={tp} onChange={(e) => setTp(cleanInput(e.target.value))} error={show("tp")} />
            <Field label="SL" inputMode="decimal" value={sl} onChange={(e) => setSl(cleanInput(e.target.value))} error={show("sl")} />
          </div>
        )}
      </div>

      <div className="mt-2 space-y-0.5 rounded-md bg-ink/70 px-2 py-1.5">
        <Row label="Стоимость" value={calc ? `${money(calc.notional)} USDT` : "—"} />
        <Row label="Маржа" value={calc ? `${money(calc.margin)} USDT` : "—"} />
        <Row label="Ликвидация ≈" value={calc ? fmtPrice(calc.liq) : "—"} valueClass="text-amber-300/90" />
        <Row label="Комиссия" value={calc ? `${money(calc.fee)} USDT` : "—"} />
      </div>

      {serverError && (
        <p className="mt-1 flex items-center gap-1 text-[10px] text-down">
          <IconAlert size={11} /> {serverError}
        </p>
      )}

      <Button variant={long ? "up" : "down"} className="mt-2.5 w-full text-sm" onClick={submit} disabled={paperCtx.busy}>
        {paperCtx.busy ? "…" : long ? "Open Long" : "Open Short"}
      </Button>
      {calc && tpsl && num(tp) > 0 && !errors.tp && (
        <p className="mt-1 text-center text-[9px] text-slate-500">TP ≈ {signed(calc.pnlAt(num(tp)))} USDT</p>
      )}
    </div>
  );
}
