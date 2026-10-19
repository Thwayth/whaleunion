import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { money, signed } from "../../lib/format";
import { closingConfirmation, haptic, hapticSuccess } from "../../lib/telegram";
import {
  hasHighLeverageAck,
  setHighLeverageAck,
  setSkipMarketOrderConfirm,
  skipMarketOrderConfirm,
} from "../../lib/tradePrefs";
import { usePaper } from "../../paper/PaperContext";
import { FUTURES_FEE } from "../../paper/services";
import { cleanInput, num, stepDecimals, tooManyDecimals } from "../../lib/tradeUtils";
import {
  estimateLiquidation,
  maxLeverageForNotional,
  mmrForNotional,
  snapLeverage,
} from "../../lib/leverageBrackets";
import { formatQty } from "../../lib/numberFormat";
import { IconAlert } from "../Icons";
import { Button, Field, Segmented } from "../ui";
import { closingSideForPosition, findOpenPosition, positionQty } from "../../lib/perpPosition";
import { t } from "../../i18n";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";

const SIZE_MODES = [
  { id: "notional", label: "Стоимость" },
  { id: "margin", label: "Маржа" },
  { id: "coin", label: "BTC" },
];

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-2 py-1 text-[11px] font-medium text-slate-300"
    >
      <span className="min-w-0">{label}</span>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
          checked ? "bg-accent" : "bg-line"
        }`}
      >
        <span
          className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
            checked ? "translate-x-[22px]" : "translate-x-0.5"
          }`}
        />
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

function FuturesOrderPanel({ pair, notify, bookPick, initialSide, embedded = false }) {
  const paperCtx = usePaper();
  if (!pair?.base) return null;
  const available = Math.max(paperCtx.holdings.USDT ?? 0, 0);
  const positions = paperCtx.positions ?? [];
  const run = paperCtx.run;
  const busy = paperCtx.busy;
  const openPos = findOpenPosition(positions, pair);

  const [side, setSide] = useState(initialSide === "short" ? "short" : "long");
  const [orderType, setOrderType] = useState("market");
  const [marginMode, setMarginMode] = useState("isolated");
  const [limitPrice, setLimitPrice] = useState("");
  const [triggerPrice, setTriggerPrice] = useState("");
  const [leverage, setLeverage] = useState(10);
  const [sizeInputMode, setSizeInputMode] = useState("margin");
  const [size, setSize] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [skipConfirmOnce, setSkipConfirmOnce] = useState(false);
  const [highLevModal, setHighLevModal] = useState(false);
  const [pendingLev, setPendingLev] = useState(null);
  const levBeforeHighRef = useRef(10);
  const [highLevCheck, setHighLevCheck] = useState(false);
  const [tpsl, setTpsl] = useState(false);
  const [tp, setTp] = useState("");
  const [sl, setSl] = useState("");
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [postOnly, setPostOnly] = useState(false);
  const [reduceOnly, setReduceOnly] = useState(false);

  const maxLev = Math.max(1, Math.min(500, Number(pair.maxLeverage) || 50));
  const marginPreview = useMemo(() => {
    const s = num(size);
    const e = orderType === "market" ? pair.price : orderType === "limit" ? num(limitPrice) || pair.price : num(triggerPrice) || pair.price;
    if (!(s > 0) || !(e > 0)) return NaN;
    if (sizeInputMode === "margin") return s;
    if (sizeInputMode === "notional") return s / Math.max(1, leverage);
    return (s * e) / Math.max(1, leverage);
  }, [size, sizeInputMode, orderType, pair.price, limitPrice, triggerPrice, leverage]);
  const previewNotional = marginPreview > 0 ? marginPreview * leverage : 0;
  const bracketCap = previewNotional > 0 ? maxLeverageForNotional(previewNotional) : maxLev;
  const levCap = Math.min(maxLev, bracketCap);
  const lev = Math.min(Math.max(1, leverage), levCap);

  useEffect(() => {
    if (levCap > 0 && leverage > levCap) setLeverage(levCap);
  }, [levCap, leverage]);

  useEffect(() => {
    setLeverage((l) => Math.min(Math.max(1, l), maxLev));
  }, [maxLev, pair?.key]);

  useEffect(() => {
    if (initialSide === "long" || initialSide === "short") setSide(initialSide);
  }, [initialSide]);

  useEffect(() => {
    if (!bookPick?.price) return;
    setOrderType("limit");
    setLimitPrice(String(bookPick.price).replace(".", ","));
    if (bookPick.side === "long" || bookPick.side === "short") setSide(bookPick.side);
    setServerError(null);
    setTouched(false);
  }, [bookPick?.at, bookPick?.price, bookPick?.side]);

  useEffect(() => {
    if (!reduceOnly || !openPos) return;
    const cs = closingSideForPosition(openPos);
    if (cs) setSide(cs);
  }, [reduceOnly, openPos?.id, openPos?.side]);

  const long = side === "long";
  const entry =
    orderType === "market"
      ? pair.price
      : orderType === "conditional"
        ? num(triggerPrice) || pair.price
        : num(limitPrice) || pair.price;

  const margin = useMemo(() => {
    const s = num(size);
    if (!(s > 0) || !(entry > 0)) return NaN;
    if (sizeInputMode === "margin") return s;
    if (sizeInputMode === "notional") return s / lev;
    return (s * entry) / lev;
  }, [size, sizeInputMode, entry, lev]);

  const applyLeverage = useCallback(
    (v) => {
      const next = snapLeverage(v, maxLev);
      if (next > 100 && !hasHighLeverageAck()) {
        levBeforeHighRef.current = lev;
        setPendingLev(next);
        setHighLevModal(true);
        setHighLevCheck(false);
        return;
      }
      setLeverage(next);
    },
    [maxLev, lev],
  );

  useEffect(() => {
    closingConfirmation(confirmOpen || highLevModal);
    return () => closingConfirmation(false);
  }, [confirmOpen, highLevModal]);

  const calc = useMemo(() => {
    const m = margin;
    if (!(m > 0) || !(entry > 0)) return null;
    const notional = m * lev;
    const qty = notional / entry;
    const mmr = mmrForNotional(notional);
    const liq = estimateLiquidation({
      side: long ? "long" : "short",
      entry,
      leverage: lev,
      notional,
      closeFeeRate: FUTURES_FEE,
    });
    const pnlAt = (price) => (long ? price - entry : entry - price) * qty;
    const bracketMaxLev = maxLeverageForNotional(notional);
    return { notional, qty, liq, pnlAt, fee: notional * FUTURES_FEE, margin: m, mmr, bracketMaxLev };
  }, [margin, lev, entry, long]);

  const errors = {};
  if (orderType === "limit" && !(num(limitPrice) > 0)) errors.limitPrice = "Цена";
  if (orderType === "conditional" && !(num(triggerPrice) > 0)) errors.triggerPrice = "Trigger";
  const m = margin;
  if (!(num(size) > 0)) errors.size = "Размер";
  else if (!(m > 0)) errors.size = "—";
  else if (
    tooManyDecimals(
      size,
      sizeInputMode === "coin" ? stepDecimals(pair.step) : 2,
    )
  )
    errors.size = "Точность";
  else if (!reduceOnly && m < 5) errors.size = "Мин. 5 USDT";
  else if (!reduceOnly && m + (calc?.fee ?? 0) > available + 1e-9) {
    errors.size = `Недостаточно маржи (нужно ${money(m + (calc?.fee ?? 0))} с учётом комиссии)`;
  }
  if (reduceOnly) {
    if (!openPos) errors.reduce = "Нет открытой позиции по паре";
    else {
      const need = closingSideForPosition(openPos);
      if (side !== need) errors.reduce = need === "long" ? "Reduce: выберите Long" : "Reduce: выберите Short";
      const maxQ = positionQty(openPos);
      const closeQ =
        calc && entry > 0
          ? sizeInputMode === "coin"
            ? num(size)
            : (m * lev) / entry
          : 0;
      if (closeQ > maxQ * (1 + 1e-6)) errors.size = `Макс. ${maxQ.toFixed(4)} ${pair.contractBase}`;
    }
    if (orderType !== "market") errors.reduce = errors.reduce || "Reduce-only: только Market";
    if (tpsl) errors.reduce = errors.reduce || "TP/SL недоступны при reduce-only";
  }
  if (postOnly && orderType === "limit" && num(limitPrice) > 0) {
    const ref = pair.price;
    if (long && num(limitPrice) >= ref) errors.limitPrice = "Post-only: цена ниже рынка";
    if (!long && num(limitPrice) <= ref) errors.limitPrice = "Post-only: цена выше рынка";
  }
  if (leverage > maxLev) errors.leverage = `Плечо выше max (${maxLev}×) для ${pair.contractBase}`;
  if (calc && lev > calc.bracketMaxLev) {
    errors.leverage = `Для позиции ${money(calc.notional)} USDT максимум ${calc.bracketMaxLev}×`;
  }
  if (calc && entry > 0 && Number.isFinite(calc.liq)) {
    const liqDist = Math.abs(entry - calc.liq);
    const minDist = Math.max(entry * 0.005, calc.fee * 2 + entry * 0.0001);
    if (liqDist < minDist) {
      errors.liq = "Позиция будет ликвидирована сразу после открытия. Уменьшите плечо или размер.";
    }
  }
  if (tpsl && entry > 0) {
    const t = num(tp);
    const s = num(sl);
    if (tp && !(t > 0)) errors.tp = "Укажите цену TP";
    else if (t > 0 && (long ? t <= entry : t >= entry)) {
      errors.tp = long ? "TP должен быть выше цены входа" : "TP должен быть ниже цены входа";
    }
    if (sl && !(s > 0)) errors.sl = "Укажите цену SL";
    else if (s > 0 && (long ? s >= entry : s <= entry)) {
      errors.sl = long ? "SL должен быть ниже цены входа" : "SL должен быть выше цены входа";
    } else if (s > 0 && calc && (long ? s <= calc.liq : s >= calc.liq)) errors.sl = "SL за ценой ликвидации";
  }
  const valid = Object.keys(errors).length === 0;
  const canSubmit = valid && !busy;
  const show = (k) => (touched ? errors[k] : undefined);

  const blockReason = useMemo(() => {
    if (busy) return null;
    if (!(num(size) > 0)) return "Введите размер";
    if (errors.size) return errors.size;
    if (errors.limitPrice) return errors.limitPrice;
    if (errors.triggerPrice) return errors.triggerPrice;
    if (errors.reduce) return errors.reduce;
    if (errors.tp || errors.sl) return errors.tp || errors.sl;
    if (errors.leverage) return errors.leverage;
    if (errors.liq) return errors.liq;
    return null;
  }, [busy, size, errors]);

  const liqMovePct =
    calc && entry > 0
      ? long
        ? ((entry - calc.liq) / entry) * 100
        : ((calc.liq - entry) / entry) * 100
      : null;

  const sizeFieldLabel =
    sizeInputMode === "margin"
      ? "Маржа (USDT)"
      : sizeInputMode === "notional"
        ? "Стоимость позиции (USDT)"
        : `Размер (${pair.contractBase})`;

  const pickPct = (p) => {
    setSizeInputMode("margin");
    if (reduceOnly && openPos) {
      const maxM = openPos.margin * p;
      const mVal = Math.floor(maxM * 100) / 100;
      setSize(String(Math.max(mVal, 0)).replace(".", ","));
      return;
    }
    const usable = (available * p) / (1 + lev * FUTURES_FEE);
    const mVal = Math.floor(usable * 100) / 100;
    setSize(String(mVal).replace(".", ","));
  };

  const executeSubmit = async () => {
    setServerError(null);
    if (reduceOnly && openPos) {
      const maxQ = positionQty(openPos);
      let closeQ = sizeInputMode === "coin" ? num(size) : (m * lev) / entry;
      closeQ = Math.min(Math.max(closeQ, 0), maxQ);
      const r = await run("closeFutures", { positionId: openPos.id, qty: closeQ });
      if (r.ignored) {
        notify?.("Подождите, предыдущая операция…");
        return;
      }
      if (!r.ok) {
        haptic("medium");
        const err = r.error || "Не удалось уменьшить позицию";
        setServerError(err);
        notify?.(err);
        return;
      }
      hapticSuccess();
      notify?.(
        r.record?.partial
          ? `Reduce · закрыто ${closeQ.toFixed(4)} ${pair.contractBase}`
          : `Позиция закрыта (reduce) · PnL ${signed(r.record?.pnl ?? 0)}`,
      );
      setSize("");
      setTouched(false);
      return;
    }

    const payload = {
      base: pair.base,
      contractBase: pair.contractBase,
      mult: pair.mult,
      side,
      leverage: lev,
      margin: m,
      tp: tpsl && num(tp) > 0 ? num(tp) : null,
      sl: tpsl && num(sl) > 0 ? num(sl) : null,
    };
    const r =
      orderType === "limit"
        ? await run("limitFutures", { ...payload, limitPrice: num(limitPrice) })
        : orderType === "conditional"
          ? await run("conditionalFutures", { ...payload, triggerPrice: num(triggerPrice) })
          : await run("openFutures", payload);
    if (r.ignored) {
      notify?.("Подождите, предыдущая операция…");
      return;
    }
    if (!r.ok) {
      haptic("medium");
      const err = r.error || "Не удалось выполнить ордер";
      setServerError(err);
      notify?.(err);
      return;
    }
    hapticSuccess();
    const entryPx = r.record?.entry ?? r.record?.limitPrice ?? pair.price;
    if (orderType === "limit") {
      notify?.(`Limit ${long ? "Long" : "Short"} ${lev}× @ ${fmtPrice(num(limitPrice))} · в «Ордера»`);
    } else if (orderType === "conditional") {
      notify?.(`Stop ${long ? "Long" : "Short"} ${lev}× trigger ${fmtPrice(num(triggerPrice))} · в «Ордера»`);
    } else {
      notify?.(`${pair.contractBase} ${long ? "Long" : "Short"} ${lev}× @ ${fmtPrice(entryPx)} · позиция открыта`);
    }
    setSize("");
    setTp("");
    setSl("");
    setTouched(false);
    setConfirmOpen(false);
    setSkipConfirmOnce(false);
  };

  const requestSubmit = () => {
    setTouched(true);
    setServerError(null);
    if (!valid) return haptic("medium");
    if (reduceOnly || orderType !== "market" || skipMarketOrderConfirm()) {
      executeSubmit();
      return;
    }
    setConfirmOpen(true);
  };

  const confirmAndSubmit = () => {
    if (skipConfirmOnce) setSkipMarketOrderConfirm(true);
    executeSubmit();
  };

  const levPresetsCore = [1, 5, 10, 25, 50].filter((v) => v <= maxLev);
  const sizeModes = SIZE_MODES.map((m) =>
    m.id === "coin" ? { ...m, label: pair.contractBase } : m,
  );

  const submitLabel = busy
    ? t("sending")
    : reduceOnly
      ? openPos
        ? `${t("reduce")} ${openPos.side === "long" ? t("long") : t("short")}`
        : t("reduce")
      : long
        ? `${t("openLong")} ${lev}×${calc ? ` · ${money(calc.notional)} USDT` : ""}`
        : `${t("openShort")} ${lev}×${calc ? ` · ${money(calc.notional)} USDT` : ""}`;

  return (
    <div
      className={embedded ? "pb-28" : "rounded-md border border-line/50 bg-card p-2.5"}
      style={embedded ? undefined : terminalBorderStyle}
    >
      <Segmented
        size="lg"
        value={side}
        onChange={(v) => {
          haptic("light");
          setSide(v);
        }}
        options={[
          { id: "long", label: t("long"), tone: "up" },
          { id: "short", label: t("short"), tone: "down" },
        ]}
      />

      <div className="mt-2 grid grid-cols-3 gap-0.5 rounded-lg bg-ink p-0.5 text-[10px]">
        {[
          { id: "market", label: t("market") },
          { id: "limit", label: t("limit") },
          { id: "conditional", label: t("conditional") },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setOrderType(t.id);
              if (t.id !== "limit") setLimitPrice("");
              if (t.id !== "conditional") setTriggerPrice("");
              setServerError(null);
            }}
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
            {mode === "cross" ? t("cross") : t("isolated")}
          </button>
        ))}
      </div>
      {marginMode === "cross" && (
        <p className="mt-1 text-[9px] text-slate-500">Cross: маржа считается от всего USDT (отображение; расчёт как isolated).</p>
      )}

      {orderType === "limit" && (
        <Field
          className="mt-2"
          label="Цена лимита"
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
          label="Trigger (stop-market)"
          inputMode="decimal"
          placeholder={fmtPrice(pair.price)}
          suffix="USDT"
          value={triggerPrice}
          onChange={(e) => setTriggerPrice(cleanInput(e.target.value))}
          error={show("triggerPrice")}
        />
      )}
      {orderType === "conditional" && (
        <p className="mt-1 text-[9px] leading-snug text-slate-500">
          Long — когда цена достигает trigger снизу вверх; Short — сверху вниз. Исполнение по рыночной цене.
        </p>
      )}

      <div className="mt-2">
        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500">
          <span>Плечо {lev}×</span>
          <span>Max {maxLev}×</span>
        </div>
        <input
          type="range"
          min={1}
          max={levCap}
          value={lev}
          step={1}
          onChange={(e) => applyLeverage(Number(e.target.value))}
          className="w-full accent-accent"
        />
        <div className="mt-1 grid grid-cols-5 gap-0.5">
          {levPresetsCore.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => applyLeverage(v)}
              className={`min-h-[44px] rounded py-1 text-[9px] font-semibold ${lev === v ? "bg-accent text-white" : "bg-ink text-slate-500"}`}
            >
              {v}×
            </button>
          ))}
        </div>
        {maxLev > 50 && (
          <button
            type="button"
            onClick={() => applyLeverage(maxLev)}
            className={`mt-1 rounded border px-2 py-1 text-[9px] font-semibold ${
              lev === maxLev ? "border-amber-400/50 bg-amber-500/10 text-amber-200/90" : "border-line/50 bg-ink text-slate-500"
            }`}
          >
            Max {maxLev}×
          </button>
        )}
        {lev > 50 && liqMovePct != null && (
          <p className="mt-1 text-[9px] leading-snug text-amber-400/95">
            Высокое плечо: ликвидация при движении цены ≈ {liqMovePct.toFixed(2).replace(".", ",")}%
          </p>
        )}
      </div>

      <div className="mt-2">
        <div className="mb-1 flex flex-wrap justify-between gap-1 text-[10px]">
          <span className="text-slate-500">{sizeFieldLabel}</span>
          <div className="flex rounded bg-ink p-0.5">
            {sizeModes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSizeInputMode(m.id)}
                className={`min-h-[32px] rounded px-2 py-0.5 text-[9px] font-semibold ${
                  sizeInputMode === m.id ? "bg-card text-white" : "text-slate-500"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <Field
          label=""
          inputMode="decimal"
          placeholder={sizeInputMode === "margin" ? "мин. 5 USDT маржи" : sizeInputMode === "notional" ? "стоимость в USDT" : "0,0000"}
          suffix={sizeInputMode === "coin" ? pair.contractBase : "USDT"}
          value={size}
          onChange={(e) => setSize(cleanInput(e.target.value))}
          error={show("size")}
          hint={`Доступно: ${money(available)} USDT`}
        />
        {calc ? (
          <p className="mt-1 text-[9px] leading-snug tabular-nums text-slate-500">
            ≈ {formatQty(calc.qty, pair.step ?? 0.0001)} {pair.contractBase} · Маржа {money(calc.margin)} USDT · Стоимость{" "}
            {money(calc.notional)} USDT
          </p>
        ) : null}
        <div className="mt-1 grid grid-cols-4 gap-0.5">
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <button key={p} type="button" onClick={() => pickPct(p)} className="rounded bg-ink py-1 text-[9px] font-semibold text-slate-400">
              {p * 100}%
            </button>
          ))}
        </div>
      </div>

      {show("leverage") && <p className="mt-1 text-[10px] text-down">{show("leverage")}</p>}
      {show("reduce") && <p className="mt-1 text-[10px] text-down">{show("reduce")}</p>}

      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-400">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={postOnly} onChange={(e) => setPostOnly(e.target.checked)} className="accent-accent" />
          {t("postOnly")}
        </label>
        <label className={`flex items-center gap-1.5 ${!openPos ? "opacity-45" : ""}`} title={!openPos ? "Нет позиции для сокращения" : undefined}>
          <input
            type="checkbox"
            checked={reduceOnly}
            disabled={!openPos}
            onChange={(e) => {
              const v = e.target.checked;
              setReduceOnly(v);
              if (v) {
                setOrderType("market");
                setTpsl(false);
                setTp("");
                setSl("");
              }
            }}
            className="accent-accent"
          />
          {t("reduceOnly")}
        </label>
      </div>

      <div className="mt-2 rounded-md border border-line/50 bg-ink/40 p-2">
        <Switch checked={tpsl} onChange={(v) => { setTpsl(v); if (!v) { setTp(""); setSl(""); } }} label="TP / SL" />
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

      <div className={embedded ? "sticky bottom-0 z-10 -mx-0 border-t border-line/50 bg-[#0F172A] pt-2 pb-1" : ""}>
        <Button
          variant={long ? "up" : "down"}
          className={`${embedded ? "" : "mt-2.5"} w-full text-sm ${canSubmit && !busy ? "" : "opacity-70"}`}
          onClick={requestSubmit}
          disabled={busy || !canSubmit}
        >
          {submitLabel}
        </Button>
      </div>
      {!busy && blockReason ? (
        <p className="mt-1 text-center text-[10px] text-slate-500">{blockReason}</p>
      ) : null}
      {calc && tpsl && num(tp) > 0 && !errors.tp && (
        <p className="mt-1 text-center text-[9px] text-slate-500">TP ≈ {signed(calc.pnlAt(num(tp)))} USDT</p>
      )}

      {confirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-xl border border-line/60 bg-card p-4 shadow-xl">
            <h3 className="text-sm font-semibold text-white">Подтвердить ордер</h3>
            <div className="mt-2 space-y-1 text-[11px] text-slate-400">
              <Row label="Пара" value={pair.symbol} />
              <Row label="Сторона" value={long ? "Long" : "Short"} />
              <Row label="Тип" value={orderType === "market" ? "Market" : orderType === "limit" ? "Limit" : "Conditional"} />
              <Row label="Плечо" value={`${lev}×`} />
              <Row label="Стоимость" value={calc ? `${money(calc.notional)} USDT` : "—"} />
              <Row label="Маржа" value={calc ? `${money(calc.margin)} USDT` : "—"} />
              <Row
                label="Вход ≈"
                value={orderType === "market" ? fmtPrice(pair.price) : orderType === "limit" ? fmtPrice(num(limitPrice)) : fmtPrice(num(triggerPrice))}
              />
              <Row label="Ликвидация ≈" value={calc ? fmtPrice(calc.liq) : "—"} valueClass="text-amber-300/90" />
              <Row
                label="TP / SL"
                value={tpsl ? `${tp || "—"} / ${sl || "—"}` : "—"}
              />
              <Row label="Комиссия ≈" value={calc ? `${money(calc.fee)} USDT` : "—"} />
            </div>
            {orderType === "market" ? (
              <label className="mt-3 flex items-center gap-2 text-[10px] text-slate-500">
                <input
                  type="checkbox"
                  checked={skipConfirmOnce}
                  onChange={(e) => setSkipConfirmOnce(e.target.checked)}
                  className="accent-accent"
                />
                Больше не спрашивать для рыночных ордеров
              </label>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="secondary" className="py-2.5 text-xs" onClick={() => setConfirmOpen(false)}>
                Отмена
              </Button>
              <Button variant={long ? "up" : "down"} className="py-2.5 text-xs" disabled={busy} onClick={confirmAndSubmit}>
                {busy ? "…" : "Подтвердить"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {highLevModal ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-xl border border-amber-500/40 bg-card p-4 shadow-xl">
            <h3 className="text-sm font-semibold text-amber-200">Плечо выше 100×</h3>
            <p className="mt-2 text-[11px] leading-snug text-slate-400">
              При плече {pendingLev != null ? pendingLev : lev}× ликвидация возможна при небольшом движении цены. Подтвердите, что понимаете риск.
            </p>
            <label className="mt-3 flex items-center gap-2 text-[10px] text-slate-400">
              <input type="checkbox" checked={highLevCheck} onChange={(e) => setHighLevCheck(e.target.checked)} className="accent-accent" />
              Я понимаю риск
            </label>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                className="py-2.5 text-xs"
                onClick={() => {
                  setLeverage(levBeforeHighRef.current);
                  setHighLevModal(false);
                  setPendingLev(null);
                }}
              >
                Отмена
              </Button>
              <Button
                variant="primary"
                className="py-2.5 text-xs"
                disabled={!highLevCheck || pendingLev == null}
                onClick={() => {
                  setHighLeverageAck();
                  setLeverage(pendingLev);
                  setHighLevModal(false);
                  setPendingLev(null);
                  haptic("light");
                }}
              >
                Продолжить
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default memo(
  FuturesOrderPanel,
  (a, b) =>
    a.pair?.key === b.pair?.key &&
    a.pair?.price === b.pair?.price &&
    a.bookPick?.at === b.bookPick?.at &&
    a.initialSide === b.initialSide &&
    a.embedded === b.embedded,
);
