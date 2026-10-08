import { useMemo, useState } from "react";
import { IconAlert, IconLink, IconLock } from "../components/Icons";
import { Button, DemoBadge, Field, Notice, ScreenHeader, Segmented } from "../components/ui";
import { DEMO_AVAILABLE_USDT, FUTURES_PAIRS, SPOT_PAIRS } from "../data/markets";
import { money, pct, signed, tone } from "../lib/format";
import { haptic } from "../lib/telegram";
import { useConnections } from "../state/connection";

// ---------- Вспомогательное ----------

const num = (v) => {
  const n = parseFloat(String(v).replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
const fmtPrice = (v) => v.toLocaleString("ru-RU", { maximumFractionDigits: v < 1 ? 4 : 2 });
const fmtQty = (v, step) => {
  const decimals = Math.max(0, Math.round(-Math.log10(step)));
  return v.toLocaleString("ru-RU", { maximumFractionDigits: decimals });
};
/** Только цифры и одна запятая/точка. */
const cleanInput = (s) => s.replace(/[^\d.,]/g, "").replace(/([.,].*)[.,]/g, "$1");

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
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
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

/** Горизонтальный выбор пары с ценой и изменением. */
function PairPicker({ pairs, value, onChange }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex gap-2">
        {pairs.map((p) => {
          const active = p.symbol === value;
          return (
            <button
              key={p.symbol}
              type="button"
              onClick={() => {
                haptic("light");
                onChange(p.symbol);
              }}
              className={`shrink-0 rounded-xl border px-3 py-2 text-left transition duration-200 active:scale-95 ${
                active ? "border-accent/60 bg-accent/10" : "border-line bg-card hover:border-accent/30"
              }`}
            >
              <div className={`text-xs font-semibold ${active ? "text-white" : "text-slate-300"}`}>{p.base}/USDT</div>
              <div className={`text-[11px] font-medium ${tone(p.change)}`}>{pct(p.change)}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Карточка цены выбранной пары. */
function PriceHeader({ pair, kind }) {
  return (
    <div className="flex items-end justify-between">
      <div>
        <div className="text-xs text-slate-500">
          {pair.symbol} · {kind === "futures" ? "Бессрочный" : "Спот"}
        </div>
        <div className="mt-0.5 text-[26px] font-bold leading-none tracking-tight text-white">{fmtPrice(pair.price)}</div>
      </div>
      <div className="text-right">
        <div className={`text-sm font-semibold ${tone(pair.change)}`}>{pct(pair.change)}</div>
        <div className="text-[10px] text-slate-500">за 24 ч</div>
      </div>
    </div>
  );
}

/** Кнопка ордера: без биржи ведёт на подключение, с биржей — проверка формы. */
function SubmitButton({ exchange, label, variant, onSubmit, openScreen }) {
  if (!exchange) {
    return (
      <Button variant="secondary" className="w-full" onClick={() => openScreen("exchange")}>
        <IconLock size={17} /> Сначала подключите биржу
      </Button>
    );
  }
  return (
    <Button variant={variant} className="w-full" onClick={onSubmit}>
      {label}
    </Button>
  );
}

// ---------- Фьючерсы ----------

function FuturesForm({ exchange, openScreen, notify }) {
  const [symbol, setSymbol] = useState(FUTURES_PAIRS[0].symbol);
  const pair = FUTURES_PAIRS.find((p) => p.symbol === symbol);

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
    // Ориентировочная цена ликвидации (изолированная маржа, без учёта комиссий и ставки финансирования)
    const mmr = 0.004;
    const liq = long ? entry * (1 - 1 / lev + mmr) : entry * (1 + 1 / lev - mmr);
    const pnlAt = (price) => (long ? price - entry : entry - price) * qty;
    return { m, notional, qty, liq, pnlAt };
  }, [margin, lev, entry, long]);

  // Валидация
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
    else if (t > 0 && (long ? t <= entry : t >= entry)) errors.tp = long ? "TP должен быть выше цены входа" : "TP должен быть ниже цены входа";
    if (sl && !(s > 0)) errors.sl = "Неверная цена";
    else if (s > 0 && (long ? s >= entry : s <= entry)) errors.sl = long ? "SL должен быть ниже цены входа" : "SL должен быть выше цены входа";
    else if (s > 0 && calc && (long ? s <= calc.liq : s >= calc.liq)) errors.sl = "SL за ценой ликвидации";
    if (!tp && !sl) errors.tp = "Укажите TP или SL";
  }
  const valid = Object.keys(errors).length === 0;
  const show = (k) => (touched ? errors[k] : undefined);

  const setPercent = (p) => {
    haptic("light");
    setMargin(String(Math.floor(DEMO_AVAILABLE_USDT * p * 100) / 100).replace(".", ","));
  };

  const submit = () => {
    setTouched(true);
    if (!valid) {
      haptic("medium");
      return;
    }
    haptic("light");
    notify("Ордер проверен, но не отправлен: исполнение на бирже включим на следующем этапе");
  };

  return (
    <div className="space-y-3">
      <PairPicker pairs={FUTURES_PAIRS} value={symbol} onChange={setSymbol} />

      <section className="wu-card space-y-4 p-4 animate-fade-up">
        <PriceHeader pair={pair} kind="futures" />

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
            {[1, 5, 10, 20, 50].filter((v) => v <= maxLev).map((v) => (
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
            ))}
          </div>
          {lev >= 20 && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-300/90">
              <IconAlert size={13} /> Высокое плечо: ликвидация при небольшом движении цены
            </p>
          )}
        </div>

        {/* Размер (маржа) */}
        <div>
          <Field
            label="Маржа"
            inputMode="decimal"
            placeholder="0,00"
            suffix="USDT"
            value={margin}
            onChange={(e) => setMargin(cleanInput(e.target.value))}
            error={show("margin")}
            hint={`Доступно: ${money(DEMO_AVAILABLE_USDT)} USDT (демо)`}
          />
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {[0.25, 0.5, 0.75, 1].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPercent(p)}
                className="rounded-lg bg-ink py-1.5 text-xs font-semibold text-slate-400 transition hover:text-white active:scale-95"
              >
                {p * 100}%
              </button>
            ))}
          </div>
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
          <Row label="Количество" value={calc ? `${fmtQty(calc.qty, pair.step)} ${pair.base}` : "—"} />
          <Row
            label="Цена ликвидации ≈"
            value={calc ? fmtPrice(calc.liq) : "—"}
            valueClass={calc ? "text-amber-300" : "text-slate-200"}
          />
        </div>

        <SubmitButton
          exchange={exchange}
          openScreen={openScreen}
          onSubmit={submit}
          variant={long ? "up" : "down"}
          label={`${long ? "Открыть Long" : "Открыть Short"} · ${pair.base}`}
        />
      </section>
    </div>
  );
}

// ---------- Спот ----------

function SpotForm({ exchange, openScreen, notify }) {
  const [symbol, setSymbol] = useState(SPOT_PAIRS[0].symbol);
  const pair = SPOT_PAIRS.find((p) => p.symbol === symbol);
  const [side, setSide] = useState("buy");
  const [type, setType] = useState("market");
  const [limitPrice, setLimitPrice] = useState("");
  const [qty, setQty] = useState("");
  const [touched, setTouched] = useState(false);

  const buy = side === "buy";
  const price = type === "limit" ? num(limitPrice) : pair.price;
  const q = num(qty);
  const total = q > 0 && price > 0 ? q * price : null;

  const errors = {};
  if (type === "limit" && !(num(limitPrice) > 0)) errors.limitPrice = "Укажите цену";
  if (!(q > 0)) errors.qty = "Укажите количество";
  else if (total !== null && total < 5) errors.qty = "Минимальная сумма ордера — 5 USDT";
  else if (buy && total !== null && total > DEMO_AVAILABLE_USDT) errors.qty = "Больше доступного баланса";
  const valid = Object.keys(errors).length === 0;
  const show = (k) => (touched ? errors[k] : undefined);

  const setPercent = (p) => {
    haptic("light");
    if (!(price > 0)) return;
    const raw = (DEMO_AVAILABLE_USDT * p) / price;
    const stepped = Math.floor(raw / pair.step) * pair.step;
    setQty(fmtQty(stepped, pair.step).replace(/\s/g, ""));
  };

  const submit = () => {
    setTouched(true);
    if (!valid) {
      haptic("medium");
      return;
    }
    haptic("light");
    notify("Ордер проверен, но не отправлен: исполнение на бирже включим на следующем этапе");
  };

  return (
    <div className="space-y-3">
      <PairPicker pairs={SPOT_PAIRS} value={symbol} onChange={setSymbol} />

      <section className="wu-card space-y-4 p-4 animate-fade-up">
        <PriceHeader pair={pair} kind="spot" />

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
          <Field
            label="Количество"
            inputMode="decimal"
            placeholder="0"
            suffix={pair.base}
            value={qty}
            onChange={(e) => setQty(cleanInput(e.target.value))}
            error={show("qty")}
            hint={buy ? `Доступно: ${money(DEMO_AVAILABLE_USDT)} USDT (демо)` : undefined}
          />
          {buy && (
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {[0.25, 0.5, 0.75, 1].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPercent(p)}
                  className="rounded-lg bg-ink py-1.5 text-xs font-semibold text-slate-400 transition hover:text-white active:scale-95"
                >
                  {p * 100}%
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5 rounded-xl bg-ink/60 px-3 py-2.5">
          <Row label="Цена" value={price > 0 ? `${fmtPrice(price)} USDT` : "—"} />
          <Row label={buy ? "Сумма к оплате ≈" : "Получите ≈"} value={total !== null ? `${money(total)} USDT` : "—"} />
        </div>

        <SubmitButton
          exchange={exchange}
          openScreen={openScreen}
          onSubmit={submit}
          variant={buy ? "up" : "down"}
          label={`${buy ? "Купить" : "Продать"} ${pair.base}`}
        />
      </section>
    </div>
  );
}

// ---------- Экран ----------

export default function TradeScreen({ openScreen, notify }) {
  const { exchange } = useConnections();
  const [market, setMarket] = useState("futures");

  return (
    <>
      <ScreenHeader
        title="Торговля"
        subtitle={exchange ? `${exchange.name}${exchange.testnet ? " · testnet" : ""} · ключ ${exchange.keyMasked}` : "Биржа не подключена"}
        right={<DemoBadge>Демо-цены</DemoBadge>}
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

        {!exchange && (
          <Notice icon={IconLink} className="animate-fade-up">
            Ордера исполняются только на вашем аккаунте биржи. Подключите биржу по API-ключу без права
            вывода — тогда кнопка ордера станет активной.
          </Notice>
        )}

        <div key={market}>
          {market === "futures" ? (
            <FuturesForm exchange={exchange} openScreen={openScreen} notify={notify} />
          ) : (
            <SpotForm exchange={exchange} openScreen={openScreen} notify={notify} />
          )}
        </div>
      </main>
    </>
  );
}
