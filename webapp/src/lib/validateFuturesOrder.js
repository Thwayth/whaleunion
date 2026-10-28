import { FUTURES_FEE } from "../paper/services.js";
import { estimateLiquidation, maxLeverageForNotional } from "./leverageBrackets.js";
import { limitPriceBandError, limitWouldTakeLiquidity } from "./priceBand.js";
import { pairPriceTick } from "./pairPriceTick.js";
import { money } from "./format.js";
import { num, tooManyDecimals, stepDecimals } from "./tradeUtils.js";
import { closingSideForPosition, positionQty } from "./perpPosition.js";

/**
 * @returns {{ ok: boolean, errors: Record<string, string> }}
 */
export function validateFuturesOrder(ctx) {
  const errors = {};
  const {
    pair,
    side,
    orderType,
    limitPrice,
    triggerPrice,
    size,
    sizeInputMode,
    margin,
    lev,
    leverage,
    maxLev,
    calc,
    entry,
    long,
    reduceOnly,
    openPos,
    postOnly,
    tpsl,
    tp,
    sl,
    available,
    markRef,
  } = ctx;

  const limitPx = num(limitPrice);
  if (orderType === "limit") {
    const bandErr = limitPriceBandError(limitPx, markRef, pairPriceTick(pair));
    if (bandErr) errors.limitPrice = bandErr;
  }
  if (orderType === "conditional" && !(num(triggerPrice) > 0)) {
    errors.triggerPrice = "Укажите цену срабатывания";
  }

  const m = margin;
  if (!(num(size) > 0)) errors.size = "Введите размер";
  else if (!(m > 0)) errors.size = "—";
  else if (tooManyDecimals(size, sizeInputMode === "coin" ? stepDecimals(pair.step) : 2)) {
    errors.size = "Точность";
  } else if (!reduceOnly && m < 5) errors.size = "Мин. 5 USDT";
  else if (!reduceOnly && m + (calc?.fee ?? 0) > available + 1e-9) {
    errors.size = `Недостаточно маржи (нужно ${money(m + (calc?.fee ?? 0))} с учётом комиссии)`;
  }

  if (reduceOnly) {
    if (!openPos) errors.reduce = "Нет открытой позиции по паре";
    else {
      const need = closingSideForPosition(openPos);
      if (side !== need) errors.reduce = need === "long" ? "Reduce: выберите Long" : "Reduce: выберите Short";
      const closeQ =
        calc && entry > 0
          ? sizeInputMode === "coin"
            ? num(size)
            : (m * lev) / entry
          : 0;
      if (closeQ > positionQty(openPos) * (1 + 1e-6)) {
        errors.size = `Макс. ${positionQty(openPos).toFixed(4)} ${pair.contractBase}`;
      }
    }
    if (orderType !== "market") errors.reduce = errors.reduce || "Reduce-only: только Market";
    if (tpsl) errors.reduce = errors.reduce || "TP/SL недоступны при reduce-only";
  }

  if (postOnly && orderType === "limit" && limitPx > 0) {
    const ref = pair.price;
    if (long && limitPx >= ref) errors.limitPrice = "Post-only: цена ниже рынка";
    if (!long && limitPx <= ref) errors.limitPrice = "Post-only: цена выше рынка";
  }

  if (leverage > maxLev) errors.leverage = `Плечо выше max (${maxLev}×) для ${pair.contractBase}`;

  if (calc?.notional > 0) {
    const bracketMax = maxLeverageForNotional(calc.notional);
    if (lev > bracketMax) {
      errors.leverage = `Для позиции ${money(calc.notional)} USDT максимум ${bracketMax}×`;
    }
  }

  if (calc && entry > 0 && Number.isFinite(calc.liq) && lev > 0) {
    const mark = Number(markRef) > 0 ? Number(markRef) : entry;
    const tol = Math.max(entry * 0.0002, 1e-12);
    const liq = calc.liq;
    if (long) {
      if (liq >= entry - tol) {
        errors.liq = "Позиция будет ликвидирована сразу после открытия. Уменьшите плечо или размер.";
      } else if (mark <= liq + tol) {
        errors.liq = "Mark уже у цены ликвидации — уменьшите плечо или размер.";
      }
    } else if (liq <= entry + tol) {
      errors.liq = "Позиция будет ликвидирована сразу после открытия. Уменьшите плечо или размер.";
    } else if (mark >= liq - tol) {
      errors.liq = "Mark уже у цены ликвидации — уменьшите плечо или размер.";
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
    } else if (s > 0 && calc && (long ? s <= calc.liq : s >= calc.liq)) {
      errors.sl = "SL за ценой ликвидации";
    }
  }

  return { ok: Object.keys(errors).length === 0, errors };
}

export function primaryOrderError(errors) {
  const order = ["liq", "leverage", "size", "limitPrice", "triggerPrice", "reduce", "tp", "sl"];
  for (const k of order) {
    if (errors[k]) return errors[k];
  }
  return null;
}

export { limitWouldTakeLiquidity, estimateLiquidation, FUTURES_FEE };
