import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PairSheet from "../components/PairSheet";
import FuturesTerminal from "../components/terminal/FuturesTerminal";
import InstrumentBar from "../components/terminal/InstrumentBar";
import MarketCenter from "../components/terminal/MarketCenter";
import BottomDock from "../components/terminal/BottomDock";
import { IconAlert, IconLink, IconLock, IconShield } from "../components/Icons";
import { Button, Field, Notice, ScreenHeader, Segmented } from "../components/ui";
import { KitScreen, KitSeg } from "../components/kit/layout";
import { DEMO_AVAILABLE_USDT, FUTURES_PAIRS, SPOT_PAIRS, fmtPrice, livePair } from "../data/markets";
import { useChartPair } from "../lib/chartPair";
import { useMexcBook } from "../hooks/useMexcBook";
import { useMexcMarkets } from "../hooks/useMexcMarkets";
import { money, signed } from "../lib/format";
import { haptic, hapticSuccess } from "../lib/telegram";
import { usePaper } from "../paper/PaperContext";
import { walletApi } from "../lib/walletApi";
import { FUTURES_FEE, SPOT_FEE } from "../paper/services";
import { PaperStatusNotice, fmtAmount } from "../paper/ui";
import { AddFundsSheet } from "../paper/sheets";
import { useConnections } from "../state/connection";
import { useTradeChrome } from "../context/TradeChromeContext.jsx";
import { BUILD_LABEL } from "../lib/buildInfo.js";
import { allMarketPairs, findPairByKey } from "../lib/marketPool.js";
import { useIsWebDesktop } from "../hooks/useIsWebDesktop.js";

// ---------- Вспомогательное ----------

const num = (v) => {
  const n = parseFloat(String(v).replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
const stepDecimals = (step) => Math.max(0, Math.round(-Math.log10(step)));
const fmtQty = (v, step) => v.toLocaleString("ru-RU", { maximumFractionDigits: stepDecimals(step) });
/** Только цифры и одна запятая/точка. */
const cleanInput = (s) => s.replace(/[^\d.,]/g, "").replace(/([.,].*)[.,]/g, "$1");
/** Не больше `d` знаков после запятой. */
const tooManyDecimals = (raw, d) => (String(raw).replace(",", ".").split(".")[1] ?? "").length > d;
const findPair = findPairByKey;

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between py-1 text-sm font-medium text-slate-200"
    >
      {label}
      <span className={`relative h-6 w-11 rounded-full transition-colors duration-200 ${checked ? "bg-accent" : "bg-line"}`}>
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
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-500">{label}</span>
      <span className={`font-medium ${valueClass}`}>{value}</span>
    </div>
  );
}

function PercentButtons({ onPick }) {
  return (
    <div className="mt-2 grid grid-cols-4 gap-1.5">
      {[0.25, 0.5, 0.75, 1].map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => {
            haptic("light");
            onPick(p);
          }}
          className="rounded-lg bg-ink py-1.5 text-xs font-semibold text-slate-400 transition hover:text-white active:scale-95"
        >
          {p * 100}%
        </button>
      ))}
    </div>
  );
}

/**
 * Кнопка ордера.
 *  • Paper — исполняется в симуляции по демо-цене, на биржу ничего не уходит.
 *  • Биржа не подключена — кнопка неактивна, рядом ссылка на подключение.
 *  • Биржа подключена — форма проверяется, но ордер пока не отправляется (ключ не проверен сервером).
 */
function OrderFooter({ account, exchange, label, variant, onSubmit, openScreen, busy }) {
  if (account === "paper" || account === "account") {
    return (
      <div className="space-y-2.5">
        <Button variant={variant} className="w-full" onClick={onSubmit} disabled={busy}>
          {busy ? "Исполняется…" : label}
        </Button>
        <p className="text-[11px] leading-relaxed text-slate-500">Ордер исполняется по текущей цене счёта.</p>
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      {exchange ? (
        <Button variant={variant} className="w-full" onClick={onSubmit}>
          {label}
        </Button>
      ) : (
        <>
          <Button variant={variant} className="w-full" disabled>
            <IconLock size={17} /> {label}
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => openScreen("exchange")}>
            <IconLink size={17} /> Сначала подключите биржу
          </Button>
        </>
      )}
      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
        <IconShield size={13} className="mt-0.5 shrink-0 text-accent-soft" />
        Ордер уйдёт только на ваш аккаунт биржи. API-ключ — без права вывода средств.
      </p>
    </div>
  );
}

const notSentText = "Ордер проверен, но не отправлен: исполнение на бирже включим после проверки ключа на сервере";

// ---------- Фьючерсы ----------

function FuturesForm({ pair, account, exchange, openScreen, notify }) {
  const paperCtx = usePaper();
  const paper = account === "paper";
  const available = Math.max(paperCtx.holdings.USDT ?? 0, 0);

  const [side, setSide] = useState("long");
  const [typeRaw, setType] = useState("market");
  const type = paper ? "market" : typeRaw; // в Paper фьючерсы открываются по рынку
  const [limitPrice, setLimitPrice] = useState("");
  const [leverage, setLeverage] = useState(10);
  const [margin, setMargin] = useState("");
  const [tpsl, setTpsl] = useState(false);
  const [tp, setTp] = useState("");
  const [sl, setSl] = useState("");
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState(null);

  const maxLev = pair.maxLeverage || 50;
  const lev = Math.min(leverage, maxLev);
  const long = side === "long";
  const entry = type === "limit" ? num(limitPrice) : pair.price;

  const calc = useMemo(() => {
    const m = num(margin);
    if (!(m > 0) || !(entry > 0)) return null;
    const notional = m * lev;
    const qty = notional / entry;
    const mmr = 0.004;
    const liq = long ? entry * (1 - 1 / lev + mmr) : entry * (1 + 1 / lev - mmr);
    const pnlAt = (price) => (long ? price - entry : entry - price) * qty;
    return { notional, qty, liq, pnlAt, fee: notional * FUTURES_FEE };
  }, [margin, lev, entry, long]);

  const errors = {};
  const m = num(margin);
  if (type === "limit" && !(num(limitPrice) > 0)) errors.limitPrice = "Укажите цену";
  if (!(m > 0)) errors.margin = "Укажите сумму больше нуля";
  else if (tooManyDecimals(margin, 2)) errors.margin = "Не больше 2 знаков после запятой";
  else if (m < 5) errors.margin = "Минимум 5 USDT";
  else if (m + (calc?.fee ?? 0) > available + 1e-9) errors.margin = "Недостаточно USDT";
  if (tpsl && entry > 0) {
    const t = num(tp);
    const s = num(sl);
    if (tp && !(t > 0)) errors.tp = "Неверная цена";
    else if (t > 0 && (long ? t <= entry : t >= entry)) errors.tp = long ? "TP выше цены входа" : "TP ниже цены входа";
    if (sl && !(s > 0)) errors.sl = "Неверная цена";
    else if (s > 0 && (long ? s >= entry : s <= entry)) errors.sl = long ? "SL ниже цены входа" : "SL выше цены входа";
    else if (s > 0 && calc && (long ? s <= calc.liq : s >= calc.liq)) errors.sl = "SL за ценой ликвидации";
    if (!tp && !sl) errors.tp = "Укажите TP или SL";
  }
  const valid = Object.keys(errors).length === 0;
  const show = (k) => (touched ? errors[k] : undefined);

  const submit = async () => {
    setTouched(true);
    setServerError(null);
    if (!valid) return haptic("medium");
    if (!paper) {
      haptic("light");
      return notify(notSentText);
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
      return setServerError(r.error);
    }
    hapticSuccess();
    notify(`${pair.symbol} ${long ? "Long" : "Short"} ${lev}× открыта по ${fmtPrice(r.record.entry)}`);
    setMargin("");
    setTp("");
    setSl("");
    setTouched(false);
  };

  return (
    <section className="wu-card space-y-4 p-4 animate-fade-up" style={{ animationDelay: "60ms" }}>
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

      {paper ? (
        <div className="rounded-xl bg-ink px-3 py-2 text-center text-xs text-slate-400">
          Рыночный ордер · позиция открывается по текущей цене
        </div>
      ) : (
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { id: "market", label: "Рыночный" },
            { id: "limit", label: "Лимитный" },
          ]}
        />
      )}

      {type === "limit" && (
        <Field
          label="Цена входа"
          inputMode="decimal"
          placeholder={fmtPrice(pair.price)}
          suffix="USDT"
          value={limitPrice}
          onChange={(e) => setLimitPrice(cleanInput(e.target.value))}
          error={show("limitPrice")}
        />
      )}

      {/* Плечо */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">Плечо</span>
          <span className="rounded-lg bg-accent/15 px-2 py-0.5 text-sm font-bold text-accent-soft">{lev}×</span>
        </div>
        <input
          type="range"
          min={1}
          max={maxLev}
          value={lev}
          onChange={(e) => setLeverage(Number(e.target.value))}
          className="w-full"
          aria-label="Плечо"
        />
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {(() => {
            const presets = [1, 5, 10, 20, 50, 100, 200, 300, 500].filter((v) => v <= maxLev);
            const shown = presets.slice(0, 5);
            if (!shown.includes(maxLev) && maxLev > 1) shown[shown.length - 1] = maxLev;
            return shown.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  haptic("light");
                  setLeverage(v);
                }}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  lev === v ? "bg-accent text-white" : "bg-ink text-slate-400 hover:text-white"
                }`}
              >
                {v}×
              </button>
            ));
          })()}
        </div>
        {lev >= 20 && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-300/90">
            <IconAlert size={13} /> Высокое плечо: ликвидация при небольшом движении цены
          </p>
        )}
      </div>

      {/* Маржа */}
      <div>
        <Field
          label="Маржа"
          inputMode="decimal"
          placeholder="0,00"
          suffix="USDT"
          value={margin}
          onChange={(e) => {
            setMargin(cleanInput(e.target.value));
            setServerError(null);
          }}
          error={show("margin")}
          hint={
            paper
              ? `Доступно: ${money(available)}`
              : `Доступно: ${money(available)}`
          }
        />
        <PercentButtons
          onPick={(p) => {
            // с запасом под комиссию открытия
            const usable = (available * p) / (1 + lev * FUTURES_FEE);
            setMargin(String(Math.floor(usable * 100) / 100).replace(".", ","));
          }}
        />
      </div>

      {/* TP / SL */}
      <div className="rounded-xl border border-line/80 p-3">
        <Switch checked={tpsl} onChange={setTpsl} label="Тейк-профит / Стоп-лосс" />
        {tpsl && (
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <Field
              label="Take Profit"
              inputMode="decimal"
              placeholder="Цена"
              value={tp}
              onChange={(e) => setTp(cleanInput(e.target.value))}
              error={show("tp")}
              hint={calc && num(tp) > 0 && !errors.tp ? `≈ ${signed(calc.pnlAt(num(tp)))} USDT` : undefined}
            />
            <Field
              label="Stop Loss"
              inputMode="decimal"
              placeholder="Цена"
              value={sl}
              onChange={(e) => setSl(cleanInput(e.target.value))}
              error={show("sl")}
              hint={calc && num(sl) > 0 && !errors.sl ? `≈ ${signed(calc.pnlAt(num(sl)))} USDT` : undefined}
            />
          </div>
        )}
      </div>

      {/* Расчёт */}
      <div className="space-y-1.5 rounded-xl bg-ink/60 px-3 py-2.5">
        <Row label="Объём позиции" value={calc ? money(calc.notional) : "—"} />
        <Row label="Количество" value={calc ? `${fmtQty(calc.qty, pair.step)} ${pair.contractBase}` : "—"} />
        <Row label="Цена ликвидации ≈" value={calc ? fmtPrice(calc.liq) : "—"} valueClass={calc ? "text-amber-300" : "text-slate-200"} />
        {paper && <Row label="Комиссия" value={calc ? money(calc.fee) : "—"} />}
      </div>

      {serverError && (
        <p className="flex items-center gap-1.5 text-xs text-down">
          <IconAlert size={13} /> {serverError}
        </p>
      )}

      <OrderFooter
        account={account}
        exchange={exchange}
        openScreen={openScreen}
        onSubmit={submit}
        busy={paperCtx.busy}
        variant={long ? "up" : "down"}
        label={`${long ? "Открыть Long" : "Открыть Short"} · ${pair.contractBase}`}
      />
    </section>
  );
}

// ---------- Спот ----------

function SpotForm({ pair, account, exchange, openScreen, notify, kitUi = false }) {
  const paperCtx = usePaper();
  const ledger = account === "paper" || account === "account";
  const usdtAvailable = ledger ? paperCtx.holdings.USDT ?? 0 : DEMO_AVAILABLE_USDT;
  const baseAvailable = ledger ? paperCtx.holdings[pair.base] ?? 0 : null;

  const [side, setSide] = useState("buy");
  const [type, setType] = useState("market");
  const [limitPrice, setLimitPrice] = useState("");
  const [unit, setUnit] = useState("coin"); // coin | usdt
  const [amount, setAmount] = useState("");
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState(null);

  const buy = side === "buy";
  const price = type === "limit" ? num(limitPrice) : pair.price;
  const a = num(amount);
  const rawQty = a > 0 && price > 0 ? (unit === "coin" ? a : a / price) : null;
  // Количество в монете округляем вниз до шага пары
  const qty = rawQty !== null ? Math.floor(rawQty / pair.step + 1e-9) * pair.step : null;
  const total = qty !== null ? qty * price : null;
  const fee = total !== null ? total * SPOT_FEE : 0;

  const errors = {};
  if (type === "limit" && !(num(limitPrice) > 0)) errors.limitPrice = "Укажите цену";
  if (!(a > 0)) errors.amount = "Укажите количество больше нуля";
  else if (unit === "coin" && tooManyDecimals(amount, stepDecimals(pair.step))) errors.amount = `Не больше ${stepDecimals(pair.step)} знаков после запятой`;
  else if (unit === "usdt" && tooManyDecimals(amount, 2)) errors.amount = "Не больше 2 знаков после запятой";
  else if (!(qty > 0)) errors.amount = "Слишком маленькое количество";
  else if (total < 5) errors.amount = "Минимальная сумма ордера — 5 USDT";
  else if (buy && total + (ledger ? fee : 0) > usdtAvailable + 1e-9) errors.amount = "Недостаточно USDT";
  else if (!buy && ledger && qty > baseAvailable + 1e-12) errors.amount = `Недостаточно ${pair.base} на счёте`;
  const valid = Object.keys(errors).length === 0;
  const show = (k) => (touched ? errors[k] : undefined);

  const pickPercent = (p) => {
    if (!(price > 0)) return;
    if (!buy && ledger) {
      const q = Math.floor(((baseAvailable ?? 0) * p) / pair.step + 1e-9) * pair.step;
      setUnit("coin");
      return setAmount(fmtQty(q, pair.step).replace(/\s/g, ""));
    }
    const usdt = Math.floor(((usdtAvailable * p) / (1 + (ledger ? SPOT_FEE : 0))) * 100) / 100;
    if (unit === "usdt") setAmount(String(usdt).replace(".", ","));
    else {
      const stepped = Math.floor(usdt / price / pair.step) * pair.step;
      setAmount(fmtQty(stepped, pair.step).replace(/\s/g, ""));
    }
  };

  const switchUnit = (next) => {
    if (next === unit) return;
    if (a > 0 && price > 0) {
      const v = next === "usdt" ? a * price : a / price;
      setAmount(next === "usdt" ? (Math.floor(v * 100) / 100).toString().replace(".", ",") : fmtQty(v, pair.step).replace(/\s/g, ""));
    }
    setUnit(next);
  };

  const submit = async () => {
    setTouched(true);
    setServerError(null);
    if (!valid) return haptic("medium");
    if (!ledger) {
      haptic("light");
      return notify(notSentText);
    }
    const r = await paperCtx.run("spotOrder", {
      side,
      base: pair.base,
      qty,
      limitPrice: type === "limit" ? num(limitPrice) : null,
    });
    if (r.ignored) return;
    if (!r.ok) {
      haptic("medium");
      return setServerError(r.error);
    }
    hapticSuccess();
    notify(`${buy ? "Куплено" : "Продано"} ${fmtAmount(pair.base, r.record.amount)} ${pair.base} по ${fmtPrice(r.record.price)}`);
    setAmount("");
    setTouched(false);
  };

  return (
    <section
      className={kitUi ? "card col gap12" : "wu-card space-y-4 p-4 animate-fade-up"}
      style={kitUi ? { padding: 16, margin: "0 0 12px" } : { animationDelay: "60ms" }}
    >
      {kitUi ? (
        <div className="side">
          {[
            { id: "buy", label: "Купить", cls: "long" },
            { id: "sell", label: "Продать", cls: "short" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`${opt.cls} ${side === opt.id ? "on" : ""}`}
              onClick={() => {
                haptic("light");
                setSide(opt.id);
                setServerError(null);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : (
        <Segmented
          size="lg"
          value={side}
          onChange={(v) => {
            haptic("light");
            setSide(v);
            setServerError(null);
          }}
          options={[
            { id: "buy", label: "Купить", tone: "up" },
            { id: "sell", label: "Продать", tone: "down" },
          ]}
        />
      )}

      {kitUi ? (
        <div className="seg sm">
          {[
            { id: "market", label: "Рыночный" },
            { id: "limit", label: "Лимитный" },
          ].map((opt) => (
            <button key={opt.id} type="button" className={type === opt.id ? "on" : ""} onClick={() => setType(opt.id)}>
              {opt.label}
            </button>
          ))}
        </div>
      ) : (
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { id: "market", label: "Рыночный" },
            { id: "limit", label: "Лимитный" },
          ]}
        />
      )}

      {type === "limit" && (
        <Field
          label="Цена"
          inputMode="decimal"
          placeholder={fmtPrice(pair.price)}
          suffix="USDT"
          value={limitPrice}
          onChange={(e) => setLimitPrice(cleanInput(e.target.value))}
          error={show("limitPrice")}
          hint={ledger ? "Лимитный ордер исполняется, когда цена достигнута" : undefined}
        />
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">{unit === "coin" ? "Количество" : "Сумма"}</span>
          <div className="flex rounded-lg bg-ink p-0.5">
            {[
              { id: "coin", label: pair.base },
              { id: "usdt", label: "USDT" },
            ].map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => switchUnit(u.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  unit === u.id ? "bg-card text-white shadow" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                в {u.label}
              </button>
            ))}
          </div>
        </div>
        <Field
          inputMode="decimal"
          placeholder="0"
          suffix={unit === "coin" ? pair.base : "USDT"}
          value={amount}
          onChange={(e) => {
            setAmount(cleanInput(e.target.value));
            setServerError(null);
          }}
          error={show("amount")}
          hint={
            ledger
              ? buy
                ? `Доступно: ${money(usdtAvailable)}`
                : `На счёте: ${fmtAmount(pair.base, baseAvailable ?? 0)} ${pair.base}`
              : buy
                ? `Доступно: ${money(usdtAvailable)}`
                : undefined
          }
        />
        {(buy || ledger) && <PercentButtons onPick={pickPercent} />}
      </div>

      <div className="space-y-1.5 rounded-xl bg-ink/60 px-3 py-2.5">
        <Row label="Цена" value={price > 0 ? `${fmtPrice(price)} USDT` : "—"} />
        <Row label="Количество" value={qty ? `${fmtQty(qty, pair.step)} ${pair.base}` : "—"} />
        <Row label={buy ? "Сумма к оплате ≈" : "Получите ≈"} value={total ? money(buy ? total + (ledger ? fee : 0) : total - (ledger ? fee : 0)) : "—"} />
        {ledger && <Row label="Комиссия" value={total ? money(fee) : "—"} />}
      </div>

      {serverError && (
        <p className="flex items-center gap-1.5 text-xs text-down">
          <IconAlert size={13} /> {serverError}
        </p>
      )}

      <OrderFooter
        account={account}
        exchange={exchange}
        openScreen={openScreen}
        onSubmit={submit}
        busy={paperCtx.busy}
        variant={buy ? "up" : "down"}
        label={`${buy ? "Купить" : "Продать"} ${pair.base}`}
      />
    </section>
  );
}

// ---------- Экран ----------

export default function TradeScreen({ openScreen, notify, goTab, kitUi = false }) {
  const { exchange } = useConnections();
  const { prefHide, setHideTradeTabBar } = useTradeChrome();
  const desktop = useIsWebDesktop();
  const { now, positions, status, statusMessage, refresh, holdings } = usePaper();
  const { futures: mexcFutures, spot: mexcSpot, source: mexcSource } = useMexcMarkets();
  const [addOpen, setAddOpen] = useState(false);
  const [account, setAccount] = useState("account"); // account | paper | exchange
  const [market, setMarket] = useState("futures");
  const [futuresKey, setFuturesKey] = useState(FUTURES_PAIRS.major[0].key);
  const [spotKey, setSpotKey] = useState(SPOT_PAIRS.major[0].key);
  const [pickerOpen, setPickerOpen] = useState(false);
  const isFutures = market === "futures";
  const pairs = isFutures ? mexcFutures : mexcSpot;
  const selectedKey = isFutures ? futuresKey : spotKey;
  const basePair =
    findPair(pairs, selectedKey) ||
    findPair(isFutures ? mexcFutures : mexcSpot, selectedKey) ||
    pairs.major?.[0] ||
    allMarketPairs(pairs)[0] ||
    null;
  const pair = useMemo(() => {
    if (!basePair) return null;
    if (isFutures) return basePair;
    return livePair(basePair, now);
  }, [basePair, isFutures, now]);
  const spotChart = useChartPair(isFutures ? null : pair, "spot");
  const spotBookPair = !isFutures && pair?.base ? pair : null;
  const spotBook = useMexcBook(spotBookPair, "spot");
  const spotLivePx = spotBook.mark > 0 ? spotBook.mark : pair?.price ?? 0;
  const openPositions = Array.isArray(positions) ? positions : [];
  const useLedger = account === "account";

  const pairRing = useMemo(() => allMarketPairs(pairs), [pairs]);

  const cyclePair = useCallback(
    (dir) => {
      const key = isFutures ? futuresKey : spotKey;
      const idx = pairRing.findIndex((p) => p.key === key);
      if (idx < 0 || !pairRing.length) return;
      const next = pairRing[(idx + dir + pairRing.length) % pairRing.length];
      haptic("light");
      if (isFutures) setFuturesKey(next.key);
      else setSpotKey(next.key);
    },
    [pairRing, isFutures, futuresKey, spotKey],
  );

  const futuresKeyRef = useRef(futuresKey);
  futuresKeyRef.current = futuresKey;
  const spotKeyRef = useRef(spotKey);
  spotKeyRef.current = spotKey;

  useEffect(() => {
    const ring = allMarketPairs(pairs);
    if (!ring.length) return;
    const key = isFutures ? futuresKeyRef.current : spotKeyRef.current;
    if (findPair(pairs, key)) return;
    if (isFutures) setFuturesKey(ring[0].key);
    else setSpotKey(ring[0].key);
  }, [pairs, isFutures]);

  const pickPair = useCallback(
    (key) => {
      haptic("light");
      setPickerOpen(false);
      // Сначала закрываем шторку и снимаем body lock — иначе в Telegram WebView
      // chart.remove() и scroll restore гоняются и дают «Object is disposed».
      window.setTimeout(() => {
        if (isFutures) setFuturesKey(key);
        else setSpotKey(key);
      }, 320);
    },
    [isFutures],
  );

  const marketSeg = (
    <Segmented
      size={desktop ? "sm" : "lg"}
      value={market}
      onChange={(v) => {
        haptic("light");
        setMarket(v);
      }}
      options={[
        { id: "futures", label: "Фьючерсы" },
        { id: "spot", label: "Спот" },
      ]}
    />
  );

  const marketKitSeg = (
    <KitSeg
      value={market}
      onChange={(v) => {
        haptic("light");
        setMarket(v);
      }}
      options={[
        { id: "futures", label: "Фьючерсы" },
        { id: "spot", label: "Спот" },
      ]}
    />
  );

  if (desktop && useLedger && isFutures && pair) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line/80 bg-[#0B1120] px-3 py-1.5">
          {kitUi ? marketKitSeg : marketSeg}
          <div className="flex items-center gap-3">
            {status === "ready" ? (
              <span className="text-xs text-slate-400">
                Баланс: <b className="text-slate-100">{money(holdings.USDT ?? 0)}</b>
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => {
                haptic("light");
                openScreen("usdt");
              }}
              className="rounded-md bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent-soft"
            >
              + Пополнить
            </button>
          </div>
        </div>
        {status !== "ready" ? (
          <div className="p-3">
            <PaperStatusNotice status={status} message={statusMessage} onRetry={refresh} />
          </div>
        ) : null}
        <div className="min-h-0 flex-1">
          <FuturesTerminal
            pair={pair}
            positions={openPositions}
            onOpenPicker={() => setPickerOpen(true)}
            onCyclePair={cyclePair}
            notify={notify}
            kitUi={kitUi}
          />
        </div>
        <PairSheet
          key={market}
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          pairs={pairs}
          value={selectedKey}
          onSelect={pickPair}
          kind={market}
          exchange={exchange}
          kitUi={kitUi}
        />
      </div>
    );
  }

  const tradeMain = (
    <main className={`${desktop ? "mt-0" : kitUi ? "" : "mt-3"} space-y-0`}>
      {useLedger && <PaperStatusNotice status={status} message={statusMessage} onRetry={refresh} />}
      {useLedger && status === "ready" && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-line/80 bg-card px-3.5 py-2.5 animate-fade-up">
          <span className="text-xs text-slate-400">
            Баланс: <b className="text-slate-100">{money(holdings.USDT ?? 0)}</b>
          </span>
          <button
            type="button"
            onClick={() => {
              haptic("light");
              openScreen("usdt");
            }}
            className="rounded-lg bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-100"
          >
            + Пополнить
          </button>
        </div>
      )}

      {kitUi && desktop ? <div className="pb-2">{marketKitSeg}</div> : null}
      {!kitUi ? <div className="animate-fade-up flex flex-wrap items-center gap-2 px-0 pb-2">{marketSeg}</div> : null}

      {!useLedger && !exchange && (
        <Notice icon={IconLink} className="animate-fade-up mx-0 mt-2">
          Ордера исполняются только на вашем аккаунте биржи. Подключите биржу по API-ключу без права вывода —
          после проверки ключа кнопка ордера станет активной.
        </Notice>
      )}

      {pair && useLedger && isFutures && (
        <FuturesTerminal
          pair={pair}
          positions={openPositions}
          onOpenPicker={() => setPickerOpen(true)}
          onCyclePair={cyclePair}
          notify={notify}
          kitUi={kitUi}
        />
      )}

      {pair && useLedger && !isFutures && (
        <div
          className={
            kitUi
              ? `term-kit col gap0${desktop ? "" : " term-m -mx-4"}`
              : "-mx-4 bg-[#0B0E11] pb-[calc(7.5rem+env(safe-area-inset-bottom))]"
          }
        >
          <InstrumentBar
            pair={pair}
            isFutures={false}
            kitUi={kitUi}
            minimal={kitUi && !desktop}
            onOpenPicker={() => setPickerOpen(true)}
            lastPrice={spotLivePx}
            pairKey={pair?.key}
          />
          <MarketCenter
            pair={{ ...pair, price: spotLivePx > 0 ? spotLivePx : pair.price }}
            pairKey={spotChart.pairKey}
            pairSnapshot={spotChart.snapshot}
            isFutures={false}
            levels={[]}
            kitUi={kitUi}
            liveMark={spotLivePx}
          />
          <div className={kitUi ? (desktop ? "px-0" : "spot-form-wrap") : "p-3"}>
            <SpotForm pair={pair} account="account" exchange={exchange} openScreen={openScreen} notify={notify} kitUi={kitUi} />
          </div>
          <BottomDock notify={notify} kitUi={kitUi} />
        </div>
      )}

      {pair && !useLedger && (
        <div className="mt-3 space-y-3">
          {isFutures ? (
            <FuturesForm pair={pair} account={account} exchange={exchange} openScreen={openScreen} notify={notify} />
          ) : (
            <SpotForm pair={pair} account={account} exchange={exchange} openScreen={openScreen} notify={notify} kitUi={kitUi} />
          )}
        </div>
      )}
    </main>
  );

  return (
    <>
      {kitUi ? (
        <KitScreen className={desktop ? "!px-0" : ""} style={desktop ? { paddingBottom: 28 } : undefined}>
          {!desktop ? (
            <div className="row gap10">
              <div className="grow">{marketKitSeg}</div>
              <button
                type="button"
                title={`${prefHide ? "Показывать нижнее меню" : "Скрыть меню"} · ${BUILD_LABEL}`}
                aria-label={prefHide ? "Показывать нижнее меню" : "Скрыть меню"}
                className="ib"
                onClick={() => {
                  haptic("light");
                  setHideTradeTabBar(!prefHide);
                }}
              >
                {prefHide ? "⤒" : "⤓"}
              </button>
              <button
                type="button"
                className="ib"
                aria-label="Пополнить"
                onClick={() => {
                  haptic("light");
                  openScreen("usdt");
                }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            </div>
          ) : null}
          {tradeMain}
        </KitScreen>
      ) : (
        <>
          {!desktop ? (
            <ScreenHeader
              title="Торговля"
              right={
                <button
                  type="button"
                  title={`${prefHide ? "Показывать нижнее меню" : "Скрыть меню"} · ${BUILD_LABEL}`}
                  aria-label={prefHide ? "Показывать нижнее меню" : "Скрыть меню"}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-card text-base text-slate-300"
                  onClick={() => {
                    haptic("light");
                    setHideTradeTabBar(!prefHide);
                  }}
                >
                  {prefHide ? "⤒" : "⤓"}
                </button>
              }
            />
          ) : null}
          {tradeMain}
        </>
      )}

      <AddFundsSheet open={false} onClose={() => setAddOpen(false)} initialAsset="USDT" />
      <PairSheet
        key={market}
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        pairs={pairs}
        value={selectedKey}
        onSelect={pickPair}
        kind={market}
        exchange={exchange}
        kitUi={kitUi}
      />
    </>
  );
}
