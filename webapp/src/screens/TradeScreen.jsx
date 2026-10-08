import { useMemo, useState } from "react";
import MarketCard from "../components/MarketCard";
import PairSheet from "../components/PairSheet";
import { IconAlert, IconLink, IconLock, IconShield } from "../components/Icons";
import { Button, Field, Notice, ScreenHeader, Segmented } from "../components/ui";
import { DEMO_AVAILABLE_USDT, FUTURES_PAIRS, SPOT_PAIRS, fmtPrice } from "../data/markets";
import { money, signed } from "../lib/format";
import { haptic } from "../lib/telegram";
import { useConnections } from "../state/connection";

// ---------- Вспомогательное ----------

const num = (v) => {
  const n = parseFloat(String(v).replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
const decimalsOf = (step) => Math.max(0, Math.round(-Math.log10(step)));
const fmtQty = (v, step) => v.toLocaleString("ru-RU", { maximumFractionDigits: decimalsOf(step) });
/** Только цифры и одна запятая/точка. */
const cleanInput = (s) => s.replace(/[^\d.,]/g, "").replace(/([.,].*)[.,]/g, "$1");
const findPair = (pairs, key) => [...pairs.major, ...pairs.meme].find((p) => p.key === key);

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
 *  • Биржа не подключена — кнопка неактивна, рядом ссылка на подключение.
 *  • Подключена — форма проверяется, но ордер пока не отправляется (ключ не проверен сервером).
 * Под кнопкой — всегда напоминание о модели: ордер только на аккаунт пользователя, ключ без вывода.
 */
function OrderFooter({ exchange, label, variant, onSubmit, openScreen }) {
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

function FuturesForm({ pair, exchange, openScreen, notify }) {
  const [side, setSide] = useState("long");
  const [type, setType] = useState("market");
  const [limitPrice, setLimitPrice] = useState("");
  const [leverage, setLeverage] = useState(10);
  const [margin, setMargin] = useState("");
  const [tpsl, setTpsl] = useState(false);
  const [tp, setTp] = useState("");
  const [sl, setSl] = useState("");
  const [touched, setTouched] = useState(false);

  const maxLev = Math.min(50, pair.maxLeverage);
  const lev = Math.min(leverage, maxLev);
  const long = side === "long";
  const entry = type === "limit" ? num(limitPrice) : pair.price;

  const calc = useMemo(() => {
    const m = num(margin);
    if (!(m > 0) || !(entry > 0)) return null;
    const notional = m * lev;
    const qty = notional / entry;
    // Ориентировочная цена ликвидации (изолированная маржа, без комиссий и фандинга)
    const mmr = 0.004;
    const liq = long ? entry * (1 - 1 / lev + mmr) : entry * (1 + 1 / lev - mmr);
    const pnlAt = (price) => (long ? price - entry : entry - price) * qty;
    return { notional, qty, liq, pnlAt };
  }, [margin, lev, entry, long]);

  const errors = {};
  const m = num(margin);
  if (type === "limit" && !(num(limitPrice) > 0)) errors.limitPrice = "Укажите цену";
  if (!(m > 0)) errors.margin = "Укажите сумму";
  else if (m > DEMO_AVAILABLE_USDT) errors.margin = "Больше доступного баланса";
  else if (m < 5) errors.margin = "Минимум 5 USDT";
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

  const submit = () => {
    setTouched(true);
    haptic(valid ? "light" : "medium");
    if (valid) notify(notSentText);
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

      <Segmented
        value={type}
        onChange={setType}
        options={[
          { id: "market", label: "Рыночный" },
          { id: "limit", label: "Лимитный" },
        ]}
      />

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
          className="w-full accent-[#3B82F6]"
          aria-label="Плечо"
        />
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {[1, 5, 10, 20, 50].map((v) => (
            <button
              key={v}
              type="button"
              disabled={v > maxLev}
              onClick={() => {
                haptic("light");
                setLeverage(v);
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold transition disabled:opacity-30 ${
                lev === v ? "bg-accent text-white" : "bg-ink text-slate-400 hover:text-white"
              }`}
            >
              {v}×
            </button>
          ))}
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
          onChange={(e) => setMargin(cleanInput(e.target.value))}
          error={show("margin")}
          hint={`Доступно: ${money(DEMO_AVAILABLE_USDT)} USDT · демо, не реальный баланс`}
        />
        <PercentButtons onPick={(p) => setMargin(String(Math.floor(DEMO_AVAILABLE_USDT * p * 100) / 100).replace(".", ","))} />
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
        <Row label="Объём позиции" value={calc ? `${money(calc.notional)} USDT` : "—"} />
        <Row label="Количество" value={calc ? `${fmtQty(calc.qty, pair.step)} ${pair.contractBase}` : "—"} />
        <Row label="Цена ликвидации ≈" value={calc ? fmtPrice(calc.liq) : "—"} valueClass={calc ? "text-amber-300" : "text-slate-200"} />
      </div>

      <OrderFooter
        exchange={exchange}
        openScreen={openScreen}
        onSubmit={submit}
        variant={long ? "up" : "down"}
        label={`${long ? "Открыть Long" : "Открыть Short"} · ${pair.contractBase}`}
      />
    </section>
  );
}

// ---------- Спот ----------

function SpotForm({ pair, exchange, openScreen, notify }) {
  const [side, setSide] = useState("buy");
  const [type, setType] = useState("market");
  const [limitPrice, setLimitPrice] = useState("");
  const [unit, setUnit] = useState("coin"); // coin | usdt — в чём вводим количество
  const [amount, setAmount] = useState("");
  const [touched, setTouched] = useState(false);

  const buy = side === "buy";
  const price = type === "limit" ? num(limitPrice) : pair.price;
  const a = num(amount);
  // Пересчёт: количество в монете и сумма в USDT
  const qty = a > 0 && price > 0 ? (unit === "coin" ? a : a / price) : null;
  const total = a > 0 && price > 0 ? (unit === "coin" ? a * price : a) : null;

  const errors = {};
  if (type === "limit" && !(num(limitPrice) > 0)) errors.limitPrice = "Укажите цену";
  if (!(a > 0)) errors.amount = "Укажите количество";
  else if (total !== null && total < 5) errors.amount = "Минимальная сумма ордера — 5 USDT";
  else if (buy && total !== null && total > DEMO_AVAILABLE_USDT) errors.amount = "Больше доступного баланса";
  const valid = Object.keys(errors).length === 0;
  const show = (k) => (touched ? errors[k] : undefined);

  const pickPercent = (p) => {
    if (!(price > 0)) return;
    const usdt = Math.floor(DEMO_AVAILABLE_USDT * p * 100) / 100;
    if (unit === "usdt") setAmount(String(usdt).replace(".", ","));
    else {
      const stepped = Math.floor(usdt / price / pair.step) * pair.step;
      setAmount(fmtQty(stepped, pair.step).replace(/\s/g, ""));
    }
  };

  // При смене единицы пересчитываем введённое значение, чтобы не терять ввод
  const switchUnit = (next) => {
    if (next === unit) return;
    if (a > 0 && price > 0) {
      const v = next === "usdt" ? a * price : a / price;
      setAmount(next === "usdt" ? (Math.round(v * 100) / 100).toString().replace(".", ",") : fmtQty(v, pair.step).replace(/\s/g, ""));
    }
    setUnit(next);
  };

  const submit = () => {
    setTouched(true);
    haptic(valid ? "light" : "medium");
    if (valid) notify(notSentText);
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
          { id: "buy", label: "Купить", tone: "up" },
          { id: "sell", label: "Продать", tone: "down" },
        ]}
      />

      <Segmented
        value={type}
        onChange={setType}
        options={[
          { id: "market", label: "Рыночный" },
          { id: "limit", label: "Лимитный" },
        ]}
      />

      {type === "limit" && (
        <Field
          label="Цена"
          inputMode="decimal"
          placeholder={fmtPrice(pair.price)}
          suffix="USDT"
          value={limitPrice}
          onChange={(e) => setLimitPrice(cleanInput(e.target.value))}
          error={show("limitPrice")}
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
          onChange={(e) => setAmount(cleanInput(e.target.value))}
          error={show("amount")}
          hint={buy ? `Доступно: ${money(DEMO_AVAILABLE_USDT)} USDT · демо, не реальный баланс` : undefined}
        />
        {buy && <PercentButtons onPick={pickPercent} />}
      </div>

      <div className="space-y-1.5 rounded-xl bg-ink/60 px-3 py-2.5">
        <Row label="Цена" value={price > 0 ? `${fmtPrice(price)} USDT` : "—"} />
        <Row label="Количество" value={qty !== null ? `${fmtQty(qty, pair.step)} ${pair.base}` : "—"} />
        <Row label={buy ? "Сумма к оплате ≈" : "Получите ≈"} value={total !== null ? `${money(total)} USDT` : "—"} />
      </div>

      <OrderFooter
        exchange={exchange}
        openScreen={openScreen}
        onSubmit={submit}
        variant={buy ? "up" : "down"}
        label={`${buy ? "Купить" : "Продать"} ${pair.base}`}
      />
    </section>
  );
}

// ---------- Экран ----------

export default function TradeScreen({ openScreen, notify }) {
  const { exchange } = useConnections();
  const [market, setMarket] = useState("futures");
  const [futuresKey, setFuturesKey] = useState(FUTURES_PAIRS.major[0].key);
  const [spotKey, setSpotKey] = useState(SPOT_PAIRS.major[0].key);
  const [pickerOpen, setPickerOpen] = useState(false);

  const isFutures = market === "futures";
  const pairs = isFutures ? FUTURES_PAIRS : SPOT_PAIRS;
  const pair = findPair(pairs, isFutures ? futuresKey : spotKey);

  return (
    <>
      <ScreenHeader
        title="Торговля"
        subtitle={
          exchange
            ? `${exchange.name}${exchange.testnet ? " · testnet" : ""} · ключ ${exchange.keyMasked} ожидает проверки`
            : "Биржа не подключена"
        }
      />

      <main className="mt-5 space-y-3">
        <div className="animate-fade-up">
          <Segmented
            size="lg"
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
        </div>

        <MarketCard key={pair.key} pair={pair} exchange={exchange} onOpenPicker={() => setPickerOpen(true)} />

        {!exchange && (
          <Notice icon={IconLink} className="animate-fade-up">
            Ордера исполняются только на вашем аккаунте биржи. Подключите биржу по API-ключу без права вывода —
            после проверки ключа кнопка ордера станет активной.
          </Notice>
        )}

        <div key={`${market}:${pair.key}`}>
          {isFutures ? (
            <FuturesForm pair={pair} exchange={exchange} openScreen={openScreen} notify={notify} />
          ) : (
            <SpotForm pair={pair} exchange={exchange} openScreen={openScreen} notify={notify} />
          )}
        </div>
      </main>

      <PairSheet
        key={market}
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        pairs={pairs}
        value={pair.key}
        onSelect={isFutures ? setFuturesKey : setSpotKey}
        kind={market}
        exchange={exchange}
      />
    </>
  );
}
