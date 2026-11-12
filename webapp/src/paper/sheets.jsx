// Шторки операций счёта: добавить, убрать, обменять, сбросить.
// Каждая: форма → подтверждение → экран успеха. Никаких сетей, адресов и транзакций.

import { useEffect, useMemo, useState } from "react";
import { Button, Field, Segmented } from "../components/ui";
import { haptic, hapticSuccess } from "../lib/telegram";
import { usePaper } from "./PaperContext";
import {
  MAX_ADD_VALUE_USDT,
  MIN_VALUE_USDT,
  PAPER_ASSETS,
  PaperError,
  SWAP_FEE,
  decimalsOf,
  floorTo,
  parseAmount,
  quoteSwap,
} from "./services";
import { AssetPicker, FormError, PaperTag, Sheet, SuccessView, fmtAmount, fmtUsd } from "./ui";
import { unitPrice } from "../data/markets";

const BASE_SYMBOLS = PAPER_ASSETS.map((a) => a.symbol);
const cleanInput = (s) => s.replace(/[^\d.,]/g, "").replace(/([.,].*)[.,]/g, "$1");
const toInput = (asset, v) => String(floorTo(v, decimalsOf(asset))).replace(".", ",");

/** Общая логика шагов. */
function useSteps(open) {
  const [step, setStep] = useState("form");
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (open) {
      setStep("form");
      setError(null);
      setResult(null);
    }
  }, [open]);
  return { step, setStep, error, setError, result, setResult };
}

function ConfirmBlock({ title, lines, busy, onConfirm, onBack, confirmLabel }) {
  return (
    <div className="space-y-3.5 py-1">
      <div className="rounded-2xl border border-line bg-card p-4 text-center">
        <div className="text-[15px] font-semibold text-slate-900">{title}</div>
        {lines.map((l, i) => (
          <div key={i} className="mt-1.5 text-xs leading-relaxed text-slate-400">
            {l}
          </div>
        ))}
        <div className="mt-3 flex justify-center">
          <PaperTag></PaperTag>
        </div>
      </div>
      <Button className="w-full" onClick={onConfirm} disabled={busy}>
        {busy ? "Выполняется…" : confirmLabel}
      </Button>
      <Button variant="ghost" className="w-full" onClick={onBack} disabled={busy}>
        Назад
      </Button>
    </div>
  );
}

// ---------- Пополнить баланс ----------

export function AddFundsSheet({ open, onClose, initialAsset = "USDT" }) {
  const { run, busy } = usePaper();
  const s = useSteps(open);
  const [asset, setAsset] = useState(initialAsset);
  const [raw, setRaw] = useState("");
  useEffect(() => {
    if (open) {
      setAsset(initialAsset);
      setRaw("");
    }
  }, [open, initialAsset]);

  const parsed = parseAmount(raw, asset);
  const price = unitPrice(asset);
  const value = parsed.value && price ? parsed.value * price : null;
  const formError = raw
    ? parsed.error ||
      (value !== null && value < MIN_VALUE_USDT ? `Минимум — эквивалент ${MIN_VALUE_USDT} USDT` : null) ||
      (value !== null && value > MAX_ADD_VALUE_USDT ? "Слишком большая сумма для одного добавления" : null)
    : null;
  const canNext = raw && !formError;

  const confirm = async () => {
    const r = await run("addFunds", { asset, amount: parsed.value });
    if (r.ignored) return;
    if (!r.ok) {
      haptic("medium");
      s.setError(r.error);
      s.setStep("form");
      return;
    }
    hapticSuccess();
    s.setResult(r.record);
    s.setStep("done");
  };

  return (
    <Sheet open={open} onClose={onClose} title="Пополнить баланс" locked={busy}>
      {s.step === "form" && (
        <>
          <p className="text-xs leading-relaxed text-slate-400">
            Пополнение торгового баланса.
          </p>
          <AssetPicker assets={BASE_SYMBOLS} value={asset} onChange={(v) => { setAsset(v); setRaw(""); s.setError(null); }} />
          <Field
            label="Количество"
            inputMode="decimal"
            placeholder="1 000"
            suffix={asset}
            value={raw}
            onChange={(e) => { setRaw(cleanInput(e.target.value)); s.setError(null); }}
            error={formError || undefined}
            hint={value ? `≈ ${fmtUsd(value)} USDT по текущей цене` : undefined}
          />
          {asset === "USDT" && (
            <div className="grid grid-cols-3 gap-1.5">
              {["100", "1000", "10000"].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => { haptic("light"); setRaw(v); s.setError(null); }}
                  className={`rounded-lg py-2 text-xs font-semibold transition active:scale-95 ${
                    raw === v ? "bg-accent/20 text-accent-soft" : "bg-ink text-slate-500 hover:text-slate-800"
                  }`}
                >
                  +{Number(v).toLocaleString("ru-RU")}
                </button>
              ))}
            </div>
          )}
          {canNext && (
            <div className="rounded-xl bg-ink/60 px-3 py-2.5 text-sm text-slate-600">
              В портфель добавится: <b className="text-slate-900">+{fmtAmount(asset, parsed.value)} {asset}</b>
            </div>
          )}
          <FormError>{s.error}</FormError>
          <Button className="w-full" disabled={!canNext} onClick={() => { haptic("light"); s.setStep("confirm"); }}>
            Продолжить
          </Button>
        </>
      )}
      {s.step === "confirm" && (
        <ConfirmBlock
          title={`Пополнить баланс на +${fmtAmount(asset, parsed.value)} ${asset}?`}
          lines={["Сумма будет на балансе счёта."]}
          busy={busy}
          onConfirm={confirm}
          onBack={() => s.setStep("form")}
          confirmLabel="Пополнить баланс"
        />
      )}
      {s.step === "done" && s.result && (
        <SuccessView
          title="Баланс пополнен"
          lines={[`+${fmtAmount(s.result.asset, s.result.amount)} ${s.result.asset}`, "Зачислено на баланс"]}
          onDone={onClose}
        />
      )}
    </Sheet>
  );
}

// ---------- Убрать актив (корректировка портфеля) ----------

export function RemoveSheet({ open, onClose, initialAsset = "USDT" }) {
  const { run, busy, holdings } = usePaper();
  const s = useSteps(open);
  const symbols = useMemo(() => Object.keys(holdings).filter((k) => holdings[k] > 0), [holdings]);
  const [asset, setAsset] = useState(initialAsset);
  const [raw, setRaw] = useState("");
  useEffect(() => {
    if (open) {
      setAsset(holdings[initialAsset] > 0 ? initialAsset : symbols[0] ?? "USDT");
      setRaw("");
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const have = holdings[asset] ?? 0;
  const parsed = parseAmount(raw, asset);
  const formError = raw ? parsed.error || (parsed.value > have + 1e-12 ? `Больше, чем есть в портфеле (${fmtAmount(asset, have)} ${asset})` : null) : null;
  const canNext = raw && !formError;

  const confirm = async () => {
    const r = await run("removeFunds", { asset, amount: parsed.value });
    if (r.ignored) return;
    if (!r.ok) {
      haptic("medium");
      s.setError(r.error);
      s.setStep("form");
      return;
    }
    hapticSuccess();
    s.setResult(r.record);
    s.setStep("done");
  };

  return (
    <Sheet open={open} onClose={onClose} title="Убрать из портфеля" locked={busy}>
      {s.step === "form" && (
        <>
          <p className="text-xs leading-relaxed text-slate-400">
            Часть актива убирается с баланса. Средства никуда не переводятся.
          </p>
          {symbols.length ? (
            <>
              <AssetPicker assets={symbols} value={asset} onChange={(v) => { setAsset(v); setRaw(""); s.setError(null); }} balances={holdings} />
              <Field
                label="Количество"
                inputMode="decimal"
                placeholder="0"
                suffix={asset}
                value={raw}
                onChange={(e) => { setRaw(cleanInput(e.target.value)); s.setError(null); }}
                error={formError || undefined}
                hint={`В портфеле: ${fmtAmount(asset, have)} ${asset}`}
                right={
                  <button type="button" onClick={() => setRaw(toInput(asset, have))} className="rounded-md bg-accent/15 px-2 py-1 text-[11px] font-semibold text-accent-soft">
                    Всё
                  </button>
                }
              />
              {canNext && (
                <div className="rounded-xl bg-ink/60 px-3 py-2.5 text-sm text-slate-600">
                  Останется: <b className="text-slate-900">{fmtAmount(asset, Math.max(0, have - parsed.value))} {asset}</b>
                </div>
              )}
              <FormError>{s.error}</FormError>
              <Button className="w-full" disabled={!canNext} onClick={() => { haptic("light"); s.setStep("confirm"); }}>
                Продолжить
              </Button>
            </>
          ) : (
            <div className="py-8 text-center text-sm text-slate-500">В портфеле нет активов</div>
          )}
        </>
      )}
      {s.step === "confirm" && (
        <ConfirmBlock
          title={`Убрать ${fmtAmount(asset, parsed.value)} ${asset} из портфеля?`}
          lines={["Это корректировка портфеля.", "Никакой перевод не создаётся."]}
          busy={busy}
          onConfirm={confirm}
          onBack={() => s.setStep("form")}
          confirmLabel="Убрать из портфеля"
        />
      )}
      {s.step === "done" && s.result && (
        <SuccessView
          title="Портфель скорректирован"
          lines={[`−${fmtAmount(s.result.asset, s.result.amount)} ${s.result.asset}`, `В портфеле: ${fmtAmount(s.result.asset, holdings[s.result.asset] ?? 0)} ${s.result.asset}`]}
          onDone={onClose}
        />
      )}
    </Sheet>
  );
}

// ---------- Paper Swap ----------

export function SwapSheet({ open, onClose, initialFrom = "BTC", initialTo = "USDT" }) {
  const { run, busy, holdings, now } = usePaper();
  const s = useSteps(open);
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [raw, setRaw] = useState("");
  const [locked, setLocked] = useState(null); // котировка, зафиксированная на подтверждении
  useEffect(() => {
    if (open) {
      setFrom(initialFrom);
      setTo(initialTo === initialFrom ? "USDT" : initialTo);
      setRaw("");
      setLocked(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const symbols = useMemo(() => [...new Set([...BASE_SYMBOLS, ...Object.keys(holdings).filter((k) => holdings[k] > 0)])], [holdings]);
  const have = holdings[from] ?? 0;
  const parsed = parseAmount(raw, from);

  let quote = null;
  let quoteError = null;
  try {
    quote = quoteSwap({ fromAsset: from, toAsset: to, amount: parsed.value || 0, now });
  } catch (e) {
    quoteError = e instanceof PaperError ? e.message : "Расчёт недоступен";
  }

  const formError =
    quoteError ||
    (raw
      ? parsed.error ||
        (parsed.value > have + 1e-12 ? `Недостаточно ${from}: в портфеле ${fmtAmount(from, have)}` : null) ||
        (quote && parsed.value < quote.minFrom ? `Минимум — ${fmtAmount(from, quote.minFrom)} ${from}` : null)
      : null);
  const canNext = raw && !formError && quote?.toAmount > 0;

  const flip = () => {
    haptic("light");
    setFrom(to);
    setTo(from);
    setRaw("");
    s.setError(null);
  };

  const confirm = async () => {
    const r = await run("swap", { fromAsset: from, toAsset: to, amount: parsed.value });
    if (r.ignored) return;
    if (!r.ok) {
      haptic("medium");
      s.setError(r.error);
      s.setStep("form");
      return;
    }
    hapticSuccess();
    s.setResult(r.record);
    s.setStep("done");
  };

  return (
    <Sheet open={open} onClose={onClose} title="Обмен" locked={busy}>
      {s.step === "form" && (
        <>
          {/* Отдаёте */}
          <div className="rounded-2xl border border-line bg-card p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-slate-400">Отдаёте</span>
              <span className="text-slate-500">В портфеле: {fmtAmount(from, have)} {from}</span>
            </div>
            <AssetPicker assets={symbols} value={from} onChange={(v) => { if (v === to) setTo(from); setFrom(v); setRaw(""); s.setError(null); }} />
            <div className="mt-3 flex items-center gap-2">
              <input
                inputMode="decimal"
                placeholder="0"
                value={raw}
                onChange={(e) => { setRaw(cleanInput(e.target.value)); s.setError(null); }}
                className="h-12 min-w-0 flex-1 bg-transparent text-2xl font-semibold text-slate-900 placeholder:text-slate-700 focus:outline-none"
                aria-label={`Количество ${from}`}
              />
              <button type="button" onClick={() => setRaw(toInput(from, have))} className="rounded-lg bg-accent/15 px-2.5 py-1.5 text-xs font-semibold text-accent-soft hover:bg-accent/25">
                Макс
              </button>
            </div>
          </div>

          {/* Переключатель направления */}
          <div className="relative -my-1 flex justify-center">
            <button
              type="button"
              onClick={flip}
              aria-label="Поменять местами"
              className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-lg text-accent-soft transition hover:rotate-180 hover:border-accent/50 active:scale-90"
              style={{ transitionDuration: "300ms" }}
            >
              ⇅
            </button>
          </div>

          {/* Получаете */}
          <div className="rounded-2xl border border-line bg-card p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-slate-400">Получаете ≈</span>
              <span className="text-slate-500">В портфеле: {fmtAmount(to, holdings[to] ?? 0)} {to}</span>
            </div>
            <AssetPicker assets={symbols} value={to} onChange={(v) => { if (v === from) setFrom(to); setTo(v); s.setError(null); }} />
            <div className="mt-3 h-12 text-2xl font-semibold leading-[48px] text-slate-800">
              {quote && parsed.value ? fmtAmount(to, quote.toAmount) : <span className="text-slate-700">0</span>}
            </div>
          </div>

          {/* Детали */}
          <div className="space-y-1.5 rounded-xl bg-ink/60 px-3 py-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Курс</span>
              <span className="font-medium text-slate-800">{quote ? `1 ${from} ≈ ${fmtAmount(to, quote.rate)} ${to}` : "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Источник курса</span>
              <span className="font-medium text-amber-700">Цена</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Комиссия</span>
              <span className="font-medium text-slate-800">{(SWAP_FEE * 100).toFixed(2).replace(".", ",")}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Минимум</span>
              <span className="font-medium text-slate-800">{quote ? `${fmtAmount(from, quote.minFrom)} ${from}` : "—"}</span>
            </div>
          </div>

          <FormError>{formError || s.error}</FormError>
          <Button
            className="w-full"
            disabled={!canNext}
            onClick={() => {
              haptic("light");
              setLocked(quote);
              s.setStep("confirm");
            }}
          >
            Обменять
          </Button>
        </>
      )}
      {s.step === "confirm" && locked && (
        <ConfirmBlock
          title={`Обменять ${fmtAmount(from, parsed.value)} ${from} на ≈ ${fmtAmount(to, locked.toAmount)} ${to}?`}
          lines={["Изменятся только активы портфеля.", "Итог пересчитается по текущей цене в момент подтверждения."]}
          busy={busy}
          onConfirm={confirm}
          onBack={() => s.setStep("form")}
          confirmLabel="Подтвердить обмен"
        />
      )}
      {s.step === "done" && s.result && (
        <SuccessView
          title="Обмен выполнен"
          lines={[
            `${fmtAmount(s.result.fromAsset, s.result.fromAmount)} ${s.result.fromAsset} → ${fmtAmount(s.result.toAsset, s.result.toAmount)} ${s.result.toAsset}`,
            "Изменён только портфель",
          ]}
          onDone={onClose}
        />
      )}
    </Sheet>
  );
}

// ---------- Купить / продать на споте (USDT ↔ монета) ----------

const BUY_COINS = PAPER_ASSETS.map((a) => a.symbol).filter((s) => s !== "USDT");

export function BuySheet({ open, onClose, initialCoin = "BTC", initialSide = "buy" }) {
  const { run, busy, holdings, now } = usePaper();
  const s = useSteps(open);
  const [side, setSide] = useState(initialSide);
  const [coin, setCoin] = useState(initialCoin === "USDT" ? "BTC" : initialCoin);
  const [raw, setRaw] = useState("");

  useEffect(() => {
    if (open) {
      setSide(initialSide);
      setCoin(initialCoin === "USDT" ? "BTC" : initialCoin);
      setRaw("");
    }
  }, [open, initialCoin, initialSide]);

  const from = side === "buy" ? "USDT" : coin;
  const to = side === "buy" ? coin : "USDT";
  const have = holdings[from] ?? 0;
  const parsed = parseAmount(raw, from);

  let quote = null;
  let quoteError = null;
  try {
    quote = quoteSwap({ fromAsset: from, toAsset: to, amount: parsed.value || 0, now });
  } catch (e) {
    quoteError = e instanceof PaperError ? e.message : "Расчёт недоступен";
  }

  const formError =
    quoteError ||
    (raw
      ? parsed.error ||
        (parsed.value > have + 1e-12 ? `Недостаточно ${from}: доступно ${fmtAmount(from, have)}` : null) ||
        (quote && parsed.value < quote.minFrom ? `Минимум — ${fmtAmount(from, quote.minFrom)} ${from}` : null)
      : null);
  const canNext = raw && !formError && quote?.toAmount > 0;

  const confirm = async () => {
    const r = await run("swap", { fromAsset: from, toAsset: to, amount: parsed.value });
    if (r.ignored) return;
    if (!r.ok) {
      haptic("medium");
      s.setError(r.error);
      s.setStep("form");
      return;
    }
    hapticSuccess();
    s.setResult(r.record);
    s.setStep("done");
  };

  return (
    <Sheet open={open} onClose={onClose} title={side === "buy" ? "Купить" : "Продать"} locked={busy}>
      {s.step === "form" && (
        <>
          <Segmented
            options={[
              { id: "buy", label: "Купить", tone: "up" },
              { id: "sell", label: "Продать", tone: "down" },
            ]}
            value={side}
            onChange={(id) => {
              setSide(id);
              setRaw("");
              s.setError(null);
            }}
          />
          <AssetPicker
            assets={BUY_COINS}
            value={coin}
            onChange={(v) => {
              setCoin(v);
              setRaw("");
              s.setError(null);
            }}
            balances={holdings}
          />
          <Field
            label={side === "buy" ? "Потратить USDT" : `Продать ${coin}`}
            inputMode="decimal"
            placeholder="0"
            suffix={from}
            value={raw}
            onChange={(e) => {
              setRaw(cleanInput(e.target.value));
              s.setError(null);
            }}
            error={formError || undefined}
            hint={`Доступно ${fmtAmount(from, have)} ${from}`}
            right={
              <button
                type="button"
                onClick={() => setRaw(toInput(from, have))}
                className="text-xs font-semibold text-accent-soft"
              >
                Макс
              </button>
            }
          />
          <div className="rounded-xl bg-ink/60 px-3 py-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Получите ≈</span>
              <span className="font-semibold text-slate-900">
                {quote && parsed.value ? `${fmtAmount(to, quote.toAmount)} ${to}` : `0 ${to}`}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between">
              <span className="text-slate-500">Курс</span>
              <span className="text-slate-800">{quote ? `1 ${coin} ≈ ${fmtUsd(unitPrice(coin, now))} USDT` : "—"}</span>
            </div>
            <div className="mt-1.5 flex justify-between">
              <span className="text-slate-500">Комиссия</span>
              <span className="text-slate-800">{(SWAP_FEE * 100).toFixed(2).replace(".", ",")}%</span>
            </div>
          </div>
          <FormError>{s.error}</FormError>
          <Button
            className="w-full"
            disabled={!canNext}
            onClick={() => {
              haptic("light");
              s.setStep("confirm");
            }}
          >
            {side === "buy" ? "Купить" : "Продать"}
          </Button>
        </>
      )}
      {s.step === "confirm" && quote && (
        <ConfirmBlock
          title={
            side === "buy"
              ? `Купить ≈ ${fmtAmount(to, quote.toAmount)} ${to} за ${fmtAmount(from, parsed.value)} USDT?`
              : `Продать ${fmtAmount(from, parsed.value)} ${from} за ≈ ${fmtAmount(to, quote.toAmount)} USDT?`
          }
          lines={["Монета сразу появится на спотовом балансе.", "Курс пересчитается в момент подтверждения."]}
          busy={busy}
          onConfirm={confirm}
          onBack={() => s.setStep("form")}
          confirmLabel={side === "buy" ? "Подтвердить покупку" : "Подтвердить продажу"}
        />
      )}
      {s.step === "done" && s.result && (
        <SuccessView
          title={side === "buy" ? "Куплено" : "Продано"}
          lines={[
            `${fmtAmount(s.result.fromAsset, s.result.fromAmount)} ${s.result.fromAsset} → ${fmtAmount(s.result.toAsset, s.result.toAmount)} ${s.result.toAsset}`,
            "Баланс спота обновлён",
          ]}
          onDone={onClose}
        />
      )}
    </Sheet>
  );
}

// ---------- Сброс ----------

export function ResetSheet({ open, onClose }) {
  const { run, busy, positions } = usePaper();
  const s = useSteps(open);

  const confirm = async () => {
    const r = await run("reset", {});
    if (r.ignored) return;
    if (!r.ok) {
      s.setError(r.error);
      return;
    }
    hapticSuccess();
    s.setStep("done");
  };

  return (
    <Sheet open={open} onClose={onClose} title="Сбросить портфель" locked={busy}>
      {s.step !== "done" ? (
        <>
          <ConfirmBlock
            title="Вернуть стартовый портфель?"
            lines={[
              "10 000 USDT · 2 500 USDC · 0,15 BTC · 1,8 ETH · 25 SOL · 3 BNB",
              positions.length ? `Открытые позиции (${positions.length}) будут закрыты.` : "История операций будет очищена.",
            ]}
            busy={busy}
            onConfirm={confirm}
            onBack={onClose}
            confirmLabel="Сбросить портфель"
          />
          <FormError>{s.error}</FormError>
        </>
      ) : (
        <SuccessView title="Портфель сброшен" lines={["Стартовый портфель восстановлен"]} onDone={onClose} />
      )}
    </Sheet>
  );
}
