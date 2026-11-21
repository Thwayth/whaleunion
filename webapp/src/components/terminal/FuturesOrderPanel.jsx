import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { pairPriceTick } from "../../lib/pairPriceTick.js";
import { useTradeChrome } from "../../context/TradeChromeContext.jsx";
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
} from "../../lib/leverageBrackets";
import { leveragePresetsForMax, snapLeverageToMexc } from "../../lib/mexcLeverage.js";
import { formatQty } from "../../lib/numberFormat";
import { formatLimitPriceInput } from "../../lib/priceBand.js";
import { validateFuturesOrder, primaryOrderError, limitWouldTakeLiquidity } from "../../lib/validateFuturesOrder.js";
import { useSheetKeyboardInset } from "../../context/SheetKeyboardContext.jsx";
import { useSheetChromeLock } from "../../hooks/useSheetChromeLock.js";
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
        className="relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200"
        style={{ background: checked ? "var(--ac)" : "var(--bd)" }}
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

function KitConsent({ checked, onChange, disabled, children }) {
  return (
    <label className={`consent${disabled ? " opacity-45" : ""}`} style={{ padding: "8px 0" }}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="box" aria-hidden="true">
        {checked ? "✓" : ""}
      </span>
      <span>{children}</span>
    </label>
  );
}

function KitInsetRow({ label, value, valueClass }) {
  return (
    <div className="between t12" style={{ gap: 8 }}>
      <span className="mu">{label}</span>
      <span className={`num b tabular-nums ${valueClass || ""}`}>{value}</span>
    </div>
  );
}

function selectAllOnFocus(e) {
  const el = e.target;
  requestAnimationFrame(() => {
    try {
      el.setSelectionRange(0, el.value.length);
    } catch {
      el.select?.();
    }
    el.scrollIntoView?.({ block: "center", behavior: "smooth" });
  });
}

function FuturesOrderPanel({ pair, notify, bookPick, initialSide, embedded = false, sheetSide, bestAsk, bestBid, kitUi = false }) {
  const paperCtx = usePaper();
  const { bottomInsetPx } = useTradeChrome();
  if (!pair?.base) return null;
  const pxTick = pairPriceTick(pair);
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
  useSheetChromeLock(confirmOpen || highLevModal);
  const [pendingLev, setPendingLev] = useState(null);
  const levBeforeHighRef = useRef(10);
  const [highLevCheck, setHighLevCheck] = useState(false);
  const [tpsl, setTpsl] = useState(false);
  const [tp, setTp] = useState("");
  const [sl, setSl] = useState("");
  const [touched, setTouched] = useState(false);
  const [sizeTouched, setSizeTouched] = useState(false);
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
  const tierCap = previewNotional > 0 ? maxLeverageForNotional(previewNotional) : maxLev;
  const levCap = Math.min(maxLev, tierCap);
  const lev = Math.min(Math.max(1, leverage), levCap);

  useEffect(() => {
    if (levCap > 0 && leverage > levCap) setLeverage(Math.min(leverage, levCap));
  }, [levCap, leverage, previewNotional]);

  useEffect(() => {
    setLeverage((l) => Math.min(Math.max(1, l), maxLev));
  }, [maxLev, pair?.key]);

  useEffect(() => {
    const s = sheetSide ?? initialSide;
    if (s === "long" || s === "short") setSide(s);
  }, [initialSide, sheetSide]);

  const markRef = pair.markPrice ?? pair.price;

  useEffect(() => {
    if (orderType !== "limit" || limitPrice) return;
    if (markRef > 0) setLimitPrice(formatLimitPriceInput(markRef, pxTick));
  }, [orderType, markRef, pair.step, limitPrice]);

  useEffect(() => {
    if (!bookPick?.price) return;
    setOrderType("limit");
    setLimitPrice(formatLimitPriceInput(bookPick.price, pxTick));
    if (bookPick.side === "long" || bookPick.side === "short") setSide(bookPick.side);
    setServerError(null);
    setTouched(false);
  }, [bookPick?.at, bookPick?.price, bookPick?.side]);

  useEffect(() => {
    if (!reduceOnly || !openPos) return;
    const cs = closingSideForPosition(openPos);
    if (cs) setSide(cs);
  }, [reduceOnly, openPos?.id, openPos?.side]);

  const activeSide = sheetSide ?? side;
  const orderLong = activeSide === "long";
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
      const cap = levCap;
      const next = Math.min(snapLeverageToMexc(v, maxLev), cap);
      if (next > 100 && !hasHighLeverageAck()) {
        levBeforeHighRef.current = lev;
        setPendingLev(next);
        setHighLevModal(true);
        setHighLevCheck(false);
        return;
      }
      setLeverage(next);
    },
    [maxLev, levCap, lev],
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
      side: orderLong ? "long" : "short",
      entry,
      leverage: lev,
      notional,
      closeFeeRate: FUTURES_FEE,
    });
    const pnlAt = (price) => (orderLong ? price - entry : entry - price) * qty;
    const bracketMaxLev = maxLeverageForNotional(notional);
    return { notional, qty, liq, pnlAt, fee: notional * FUTURES_FEE, margin: m, mmr, bracketMaxLev };
  }, [margin, lev, entry, orderLong]);

  const m = margin;
  const limitPx = num(limitPrice);

  const { ok: orderOk, errors } = useMemo(
    () =>
      validateFuturesOrder({
        pair,
        side: activeSide,
        orderType,
        limitPrice,
        triggerPrice,
        size,
        sizeInputMode,
        margin: m,
        lev,
        leverage,
        maxLev,
        calc,
        entry,
        long: orderLong,
        reduceOnly,
        openPos,
        postOnly,
        tpsl,
        tp,
        sl,
        available,
        markRef,
      }),
    [
      pair,
      activeSide,
      orderType,
      limitPrice,
      triggerPrice,
      size,
      sizeInputMode,
      m,
      lev,
      leverage,
      maxLev,
      calc,
      entry,
      orderLong,
      reduceOnly,
      openPos,
      postOnly,
      tpsl,
      tp,
      sl,
      available,
      markRef,
    ],
  );

  const takerWarn =
    orderType === "limit" && limitPx > 0 && !errors.limitPrice && limitWouldTakeLiquidity(activeSide, limitPx, markRef)
      ? "Ордер исполнится сразу по рынку как тейкер"
      : null;

  const blockingMsg = primaryOrderError(errors);
  const showBlocking = Boolean(blockingMsg && (touched || sizeTouched));
  const canSubmit = orderOk && !busy;
  const show = (k) => (touched ? errors[k] : undefined);
  const kbInset = useSheetKeyboardInset();

  const bracketHint =
    calc && levCap < maxLev && previewNotional > 0
      ? `Для позиции ${money(calc.notional)} максимум ${levCap}×`
      : null;

  const liqMovePct =
    calc && entry > 0
      ? orderLong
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
      setSizeTouched(false);
      return;
    }

    const payload = {
      base: pair.base,
      contractBase: pair.contractBase,
      mult: pair.mult,
      side: activeSide,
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
      notify?.(`Limit ${orderLong ? "Long" : "Short"} ${lev}× @ ${fmtPrice(num(limitPrice))} · в «Ордера»`);
    } else if (orderType === "conditional") {
      notify?.(`Stop ${orderLong ? "Long" : "Short"} ${lev}× trigger ${fmtPrice(num(triggerPrice))} · в «Ордера»`);
    } else {
      notify?.(`${pair.contractBase} ${orderLong ? "Long" : "Short"} ${lev}× @ ${fmtPrice(entryPx)} · позиция открыта`);
    }
    setSize("");
    setTp("");
    setSl("");
    setTouched(false);
    setSizeTouched(false);
    setConfirmOpen(false);
    setSkipConfirmOnce(false);
  };

  const requestSubmit = () => {
    setTouched(true);
    setServerError(null);
    if (!orderOk) return haptic("medium");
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

  const levPresetsCore = leveragePresetsForMax(maxLev).slice(-6);
  const sizeModes = SIZE_MODES.map((m) =>
    m.id === "coin" ? { ...m, label: pair.contractBase } : m,
  );

  const submitLabel = busy
    ? t("sending")
    : reduceOnly
      ? openPos
        ? `${t("reduce")} ${openPos.side === "long" ? t("long") : t("short")}`
        : t("reduce")
      : orderLong
        ? `${t("openLong")} ${lev}×${calc ? ` · ${money(calc.notional)}` : ""}`
        : `${t("openShort")} ${lev}×${calc ? ` · ${money(calc.notional)}` : ""}`;

  return (
    <div
      className={
        embedded
          ? kitUi
            ? "order-panel-kit min-w-0 pb-6"
            : "min-w-0 pb-6"
          : "rounded-md border border-line/50 bg-card p-2.5"
      }
      style={
        embedded
          ? undefined
          : { ...terminalBorderStyle, paddingBottom: Math.max(12, bottomInsetPx) }
      }
    >
      {!embedded ? (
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
      ) : null}

      <div className={kitUi ? "seg sm" : `${embedded ? "" : "mt-2"} grid grid-cols-3 gap-0.5 rounded-lg bg-ink p-0.5 text-[10px]`}>
        {[
          { id: "market", label: t("market") },
          { id: "limit", label: t("limit") },
          { id: "conditional", label: t("conditional") },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              setOrderType(opt.id);
              if (opt.id !== "limit") {
                setLimitPrice("");
                setPostOnly(false);
              }
              if (opt.id !== "conditional") setTriggerPrice("");
              setServerError(null);
            }}
            className={
              kitUi
                ? orderType === opt.id
                  ? "on"
                  : ""
                : `rounded-md py-1.5 font-semibold ${orderType === opt.id ? "bg-card text-white" : "text-slate-500"}`
            }
          >
            {opt.label}
          </button>
        ))}
      </div>

      {orderType === "limit" && kitUi ? (
        <div className="field mt-2 min-w-0">
          <label className="flabel">Цена лимита</label>
          <div className="input">
            <input
              inputMode="decimal"
              placeholder={fmtPrice(markRef, pxTick)}
              value={limitPrice}
              onChange={(e) => setLimitPrice(cleanInput(e.target.value))}
              onFocus={selectAllOnFocus}
              onBlur={() => {
                const n = num(limitPrice);
                if (n > 0) setLimitPrice(formatLimitPriceInput(n, pxTick));
              }}
            />
            <span className="unit">USDT</span>
          </div>
          {show("limitPrice") ? <p className="err mt-1">{show("limitPrice")}</p> : null}
          {takerWarn ? <p className="lbl mt-1 t11">{takerWarn}</p> : null}
          <div className="row gap4 mt-2" style={{ flexWrap: "wrap" }}>
            {[
              { id: "last", label: "Last", v: pair.price },
              { id: "mid", label: "Mid", v: markRef },
              { id: "best", label: orderLong ? "Ask" : "Bid", v: orderLong ? (bestAsk ?? pair.price) : (bestBid ?? pair.price) },
            ].map((b) => (
              <button key={b.id} type="button" className="btn btn-sec sm" onClick={() => setLimitPrice(formatLimitPriceInput(b.v, pxTick))}>
                {b.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {orderType === "limit" && !kitUi ? (
        <div className="mt-2 min-w-0">
          <Field
            className="min-w-0"
            label="Цена лимита"
            inputMode="decimal"
            placeholder={fmtPrice(markRef, pxTick)}
            suffix="USDT"
            value={limitPrice}
            onChange={(e) => setLimitPrice(cleanInput(e.target.value))}
            onFocus={selectAllOnFocus}
            onBlur={() => {
              const n = num(limitPrice);
              if (n > 0) setLimitPrice(formatLimitPriceInput(n, pxTick));
            }}
            error={show("limitPrice")}
            hint={takerWarn || undefined}
          />
          <div className="mt-1 flex flex-wrap gap-1">
            {[
              { id: "last", label: "Last", v: pair.price },
              { id: "mid", label: "Mid", v: markRef },
              { id: "best", label: orderLong ? "Ask" : "Bid", v: orderLong ? (bestAsk ?? pair.price) : (bestBid ?? pair.price) },
            ].map((b) => (
              <button key={b.id} type="button" className="rounded bg-ink px-2 py-0.5 text-[9px] font-semibold text-slate-400" onClick={() => setLimitPrice(formatLimitPriceInput(b.v, pxTick))}>
                {b.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {orderType === "conditional" && kitUi ? (
        <div className="field mt-2 min-w-0">
          <label className="flabel">Цена срабатывания</label>
          <div className="input">
            <input
              inputMode="decimal"
              placeholder={fmtPrice(pair.price, pxTick)}
              value={triggerPrice}
              onChange={(e) => setTriggerPrice(cleanInput(e.target.value))}
              onFocus={selectAllOnFocus}
              onBlur={() => {
                const n = num(triggerPrice);
                if (n > 0) setTriggerPrice(formatLimitPriceInput(n, pxTick));
              }}
            />
            <span className="unit">USDT</span>
          </div>
          {show("triggerPrice") ? <p className="err mt-1">{show("triggerPrice")}</p> : null}
          <p className="lbl mt-1 t11">Ордер по рынку, когда цена дойдёт до этого уровня</p>
        </div>
      ) : null}
      {orderType === "conditional" && !kitUi ? (
        <Field
          className="mt-2 min-w-0"
          label="Цена срабатывания"
          inputMode="decimal"
          placeholder={fmtPrice(pair.price, pxTick)}
          suffix="USDT"
          value={triggerPrice}
          onChange={(e) => setTriggerPrice(cleanInput(e.target.value))}
          onFocus={selectAllOnFocus}
          onBlur={() => {
            const n = num(triggerPrice);
            if (n > 0) setTriggerPrice(formatLimitPriceInput(n, pxTick));
          }}
          error={show("triggerPrice")}
          hint="Ордер по рынку, когда цена дойдёт до этого уровня"
        />
      ) : null}

      <div className="mt-2">
        {kitUi ? (
          <div className="mb-1 between" style={{ alignItems: "baseline" }}>
            <span className="lbl t14">Плечо</span>
            <span className="num">
              <b className="h t22">{lev}×</b>
              <span className="lbl t13"> · max {levCap}×</span>
            </span>
          </div>
        ) : (
          <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500">
            <span>Плечо {lev}×</span>
            <span>Макс. {levCap}×</span>
          </div>
        )}
        {bracketHint ? <p className={`mb-1 ${kitUi ? "lbl t11" : "text-[10px] text-amber-300/95"}`}>{bracketHint}</p> : null}
        <input
          type="range"
          min={1}
          max={Math.max(1, levCap)}
          value={lev}
          step={1}
          onChange={(e) => applyLeverage(Number(e.target.value))}
          className={kitUi ? "range w-full max-w-full" : "w-full max-w-full"}
          style={
            kitUi
              ? { "--p": `${levCap > 1 ? ((lev - 1) / (levCap - 1)) * 100 : 100}%` }
              : undefined
          }
        />
        <div className={kitUi ? "lev-presets mt-2" : "mt-1 grid grid-cols-5 gap-0.5"}>
          {levPresetsCore.map((v) => (
            <button
              key={v}
              type="button"
              disabled={v > levCap}
              onClick={() => applyLeverage(v)}
              className={
                kitUi
                  ? lev === v
                    ? "on"
                    : ""
                  : `min-h-[44px] rounded py-1 text-[9px] font-semibold ${
                      v > levCap ? "cursor-not-allowed bg-ink/40 text-slate-600" : lev === v ? "bg-accent text-white" : "bg-ink text-slate-500"
                    }`
              }
            >
              {v}×
            </button>
          ))}
        </div>
        {(lev > 50 || lev > 100) && liqMovePct != null && (
          <p className="mt-1 text-[9px] leading-snug text-amber-400/95">
            Высокое плечо: ликвидация при движении цены ≈ {liqMovePct.toFixed(2).replace(".", ",")}%
          </p>
        )}
      </div>

      <div className="mt-2">
        <div className={`mb-1 flex flex-wrap justify-between gap-1 ${kitUi ? "between" : "text-[10px]"}`}>
          <span className={kitUi ? "lbl t14" : "text-slate-500"}>{kitUi ? "Размер" : sizeFieldLabel}</span>
          <div className={kitUi ? "unitsw" : "flex rounded bg-ink p-0.5"}>
            {sizeModes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSizeInputMode(m.id)}
                className={
                  kitUi
                    ? sizeInputMode === m.id
                      ? "on"
                      : ""
                    : `min-h-[32px] rounded px-2 py-0.5 text-[9px] font-semibold ${
                        sizeInputMode === m.id ? "bg-card text-white" : "text-slate-500"
                      }`
                }
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        {kitUi ? (
          <div className="field mt-2">
            <div className="input big">
              <input
                inputMode="decimal"
                placeholder={sizeInputMode === "margin" ? "мин. 5 USDT маржи" : sizeInputMode === "notional" ? "стоимость в USDT" : "0,0000"}
                value={size}
                onChange={(e) => setSize(cleanInput(e.target.value))}
                onFocus={selectAllOnFocus}
                onBlur={() => setSizeTouched(true)}
              />
              <span className="unit">{sizeInputMode === "coin" ? pair.contractBase : "USDT"}</span>
            </div>
            <p className="lbl mt-1 t11">
              Доступно: {money(available)}
              {sizeInputMode === "margin" ? " · мин. 5 USDT маржи" : null}
            </p>
            {show("size") ? <p className="err mt-1">{show("size")}</p> : null}
          </div>
        ) : (
          <Field
            label=""
            inputMode="decimal"
            placeholder={sizeInputMode === "margin" ? "мин. 5 USDT маржи" : sizeInputMode === "notional" ? "стоимость в USDT" : "0,0000"}
            suffix={sizeInputMode === "coin" ? pair.contractBase : "USDT"}
            value={size}
            onChange={(e) => setSize(cleanInput(e.target.value))}
            onBlur={() => setSizeTouched(true)}
            error={show("size")}
            hint={`Доступно: ${money(available)}`}
          />
        )}
        {calc ? (
          <p className={`mt-1 break-words tabular-nums ${kitUi ? "lbl t11" : "text-[9px] leading-snug text-slate-500"}`}>
            ≈ {formatQty(calc.qty, pair.step ?? 0.0001)} {pair.contractBase}
            <br />
            Маржа {money(calc.margin)} · Стоимость {money(calc.notional)}
          </p>
        ) : null}
        <div className={kitUi ? "row gap4 mt-2" : "mt-1 grid grid-cols-4 gap-0.5"}>
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => pickPct(p)}
              className={kitUi ? "btn btn-sec sm" : "rounded bg-ink py-1 text-[9px] font-semibold text-slate-400"}
              style={kitUi ? { flex: 1 } : undefined}
            >
              {p * 100}%
            </button>
          ))}
        </div>
      </div>

      {show("leverage") ? <p className={kitUi ? "err mt-1" : "mt-1 text-[10px] text-down"}>{show("leverage")}</p> : null}
      {show("reduce") ? <p className={kitUi ? "err mt-1" : "mt-1 text-[10px] text-down"}>{show("reduce")}</p> : null}

      {kitUi ? (
        <div className="col gap4 mt-2">
          {orderType === "limit" ? <KitConsent checked={postOnly} onChange={setPostOnly}>{t("postOnly")}</KitConsent> : null}
          <KitConsent
            checked={reduceOnly}
            disabled={!openPos}
            onChange={(v) => {
              setReduceOnly(v);
              if (v) {
                setOrderType("market");
                setTpsl(false);
                setTp("");
                setSl("");
              }
            }}
          >
            {t("reduceOnly")} <span className="lbl t13">— ордер не увеличит позицию</span>
          </KitConsent>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-400">
          {orderType === "limit" ? (
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={postOnly} onChange={(e) => setPostOnly(e.target.checked)} />
              {t("postOnly")}
            </label>
          ) : null}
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
            />
            {t("reduceOnly")}
          </label>
        </div>
      )}

      {kitUi ? (
        <div className="col gap8 mt-2">
          <div className="between">
            <span className="b t14">TP / SL</span>
            <button
              type="button"
              role="switch"
              aria-checked={tpsl}
              className={`toggle${tpsl ? " on" : ""}`}
              onClick={() => {
                const v = !tpsl;
                setTpsl(v);
                if (!v) {
                  setTp("");
                  setSl("");
                }
              }}
            />
          </div>
          {tpsl ? (
            <div className="g2 gap8">
              <div className="field">
                <label className="flabel">TP</label>
                <div className="input">
                  <input
                    inputMode="decimal"
                    value={tp}
                    onChange={(e) => setTp(cleanInput(e.target.value))}
                    onFocus={selectAllOnFocus}
                    onBlur={() => {
                      const n = num(tp);
                      if (n > 0) setTp(formatLimitPriceInput(n, pxTick));
                    }}
                  />
                </div>
                {show("tp") ? <p className="err mt-1">{show("tp")}</p> : null}
              </div>
              <div className="field">
                <label className="flabel">SL</label>
                <div className="input">
                  <input
                    inputMode="decimal"
                    value={sl}
                    onChange={(e) => setSl(cleanInput(e.target.value))}
                    onFocus={selectAllOnFocus}
                    onBlur={() => {
                      const n = num(sl);
                      if (n > 0) setSl(formatLimitPriceInput(n, pxTick));
                    }}
                  />
                </div>
                {show("sl") ? <p className="err mt-1">{show("sl")}</p> : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="mt-2 rounded-md border border-line/50 bg-ink/40 p-2">
          <Switch checked={tpsl} onChange={(v) => { setTpsl(v); if (!v) { setTp(""); setSl(""); } }} label="TP / SL" />
          {tpsl && (
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <Field label="TP" inputMode="decimal" value={tp} onChange={(e) => setTp(cleanInput(e.target.value))} onFocus={selectAllOnFocus} onBlur={() => { const n = num(tp); if (n > 0) setTp(formatLimitPriceInput(n, pxTick)); }} error={show("tp")} />
              <Field label="SL" inputMode="decimal" value={sl} onChange={(e) => setSl(cleanInput(e.target.value))} onFocus={selectAllOnFocus} onBlur={() => { const n = num(sl); if (n > 0) setSl(formatLimitPriceInput(n, pxTick)); }} error={show("sl")} />
            </div>
          )}
        </div>
      )}

      {kitUi ? (
        <div className="inset col gap6 mt-2">
          <KitInsetRow label="Стоимость" value={calc ? money(calc.notional) : "—"} />
          <KitInsetRow label="Маржа" value={calc ? money(calc.margin) : "—"} />
          <KitInsetRow label="Ликвидация ≈" value={calc ? fmtPrice(calc.liq, pxTick) : "—"} valueClass="dn" />
          <KitInsetRow label="Комиссия" value={calc ? money(calc.fee) : "—"} />
        </div>
      ) : (
        <div className="mt-2 space-y-0.5 rounded-md bg-ink/70 px-2 py-1.5">
          <Row label="Стоимость" value={calc ? money(calc.notional) : "—"} />
          <Row label="Маржа" value={calc ? money(calc.margin) : "—"} />
          <Row label="Ликвидация ≈" value={calc ? fmtPrice(calc.liq, pxTick) : "—"} valueClass="text-amber-300/90" />
          <Row label="Комиссия" value={calc ? money(calc.fee) : "—"} />
        </div>
      )}

      {serverError ? (
        <p className={`mt-1 flex items-center gap-1 ${kitUi ? "err" : "text-[10px] text-down"}`}>
          <IconAlert size={11} /> {serverError}
        </p>
      ) : null}

      <div
        className={embedded ? (kitUi ? "mt-3 pt-2" : "mt-3 border-t border-line/40 pt-3") : "mt-2.5"}
        style={
          embedded
            ? {
                position: "sticky",
                bottom: 0,
                zIndex: 2,
                background: "linear-gradient(180deg, transparent, var(--s1) 22%)",
                paddingBottom: kbInset > 40 ? kbInset : undefined,
              }
            : undefined
        }
      >
        {showBlocking ? <p className={kitUi ? "err mb-2" : "mb-2 text-[13px] leading-snug text-down"}>{blockingMsg}</p> : null}
        {kitUi ? (
          <button
            type="button"
            className={`btn ${orderLong ? "btn-long" : "btn-short"} btn-block`}
            onClick={requestSubmit}
            disabled={busy || !canSubmit}
            style={!canSubmit || busy ? { opacity: 0.45, pointerEvents: "none" } : undefined}
          >
            {busy || reduceOnly ? (
              submitLabel
            ) : (
              <>
                <span>{orderLong ? t("openLong") : t("openShort")}</span>
                {calc ? (
                  <small className="num">
                    {orderType === "limit" && num(limitPrice) > 0 ? `лимит ${fmtPrice(num(limitPrice))} · ` : ""}
                    {orderType === "conditional" && num(triggerPrice) > 0 ? `триггер ${fmtPrice(num(triggerPrice))} · ` : ""}
                    {money(calc.margin)} USDT × {lev}
                  </small>
                ) : null}
              </>
            )}
          </button>
        ) : (
          <Button
            variant={orderLong ? "up" : "down"}
            className={`w-full text-sm ${canSubmit && !busy ? "" : "pointer-events-none opacity-45 saturate-50"}`}
            onClick={requestSubmit}
            disabled={busy || !canSubmit}
            aria-disabled={busy || !canSubmit}
          >
            {submitLabel}
          </Button>
        )}
      </div>
      {calc && tpsl && num(tp) > 0 && !errors.tp && (
        <p className="mt-1 text-center text-[9px] text-slate-500">TP ≈ {signed(calc.pnlAt(num(tp)))} USDT</p>
      )}

      {confirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-xl border border-line/60 bg-card p-4 shadow-xl">
            <h3 className="text-sm font-semibold text-white">Подтвердить ордер</h3>
            <div className="mt-2 space-y-1 text-[11px] text-slate-400">
              <Row label="Пара" value={pair.symbol} />
              <Row label="Сторона" value={orderLong ? "Long" : "Short"} />
              <Row label="Тип" value={orderType === "market" ? "Market" : orderType === "limit" ? "Limit" : "Conditional"} />
              <Row label="Плечо" value={`${lev}×`} />
              <Row label="Стоимость" value={calc ? money(calc.notional) : "—"} />
              <Row label="Маржа" value={calc ? money(calc.margin) : "—"} />
              <Row
                label="Вход ≈"
                value={orderType === "market" ? fmtPrice(pair.price) : orderType === "limit" ? fmtPrice(num(limitPrice)) : fmtPrice(num(triggerPrice))}
              />
              <Row label="Ликвидация ≈" value={calc ? fmtPrice(calc.liq, pxTick) : "—"} valueClass="text-amber-300/90" />
              <Row
                label="TP / SL"
                value={tpsl ? `${tp || "—"} / ${sl || "—"}` : "—"}
              />
              <Row label="Комиссия ≈" value={calc ? money(calc.fee) : "—"} />
            </div>
            {orderType === "market" ? (
              <label className="mt-3 flex items-center gap-2 text-[10px] text-slate-500">
                <input
                  type="checkbox"
                  checked={skipConfirmOnce}
                  onChange={(e) => setSkipConfirmOnce(e.target.checked)}
                />
                Больше не спрашивать для рыночных ордеров
              </label>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="secondary" className="py-2.5 text-xs" onClick={() => setConfirmOpen(false)}>
                Отмена
              </Button>
              <Button variant={orderLong ? "up" : "down"} className="py-2.5 text-xs" disabled={busy} onClick={confirmAndSubmit}>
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
              <input type="checkbox" checked={highLevCheck} onChange={(e) => setHighLevCheck(e.target.checked)} />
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
    a.sheetSide === b.sheetSide &&
    a.embedded === b.embedded,
);
