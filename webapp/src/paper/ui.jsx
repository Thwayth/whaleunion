// UI-примитивы счёта: иконки активов, шторка, экран успеха.

import { useEffect, useState } from "react";
import { IconCheck, IconAlert } from "../components/Icons";
import { logoCandidates, logoStartIndex, rememberLogoResult } from "../lib/coinLogo";
import { decimalsOf } from "./services";

/** Форматирование количества актива по его точности (без хвостовых нулей). */
export function fmtAmount(asset, v) {
  if (v == null || !Number.isFinite(v)) return "—";
  const d = decimalsOf(asset);
  return v.toLocaleString("ru-RU", { maximumFractionDigits: v !== 0 && Math.abs(v) < 1 ? d : Math.min(d, 4) });
}
export const fmtUsd = (v) =>
  v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function PaperTag() {
  return null;
}

export function PaperBanner() {
  return null;
}

const TINT = {
  USDT: "text-emerald-700 bg-emerald-400/15 border-emerald-400/30",
  USDC: "text-sky-700 bg-sky-400/15 border-sky-400/30",
  BTC: "text-amber-700 bg-amber-400/15 border-amber-400/30",
  ETH: "text-indigo-700 bg-indigo-400/15 border-indigo-400/30",
  SOL: "text-fuchsia-700 bg-fuchsia-400/15 border-fuchsia-400/30",
  BNB: "text-yellow-700 bg-yellow-400/15 border-yellow-400/30",
};

/** Логотип монеты (CDN) с запасным текстовым бейджем, если картинки нет. */
export function AssetIcon({ symbol, size = 40 }) {
  const candidates = logoCandidates(symbol);
  const [idx, setIdx] = useState(() => logoStartIndex(symbol));
  const src = idx >= 0 && idx < candidates.length ? candidates[idx] : null;

  if (src) {
    return (
      <span
        className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100"
        style={{ width: size, height: size }}
      >
        <img
          src={src}
          alt={symbol}
          width={size}
          height={size}
          loading="lazy"
          draggable={false}
          className="h-full w-full object-contain"
          onLoad={() => rememberLogoResult(symbol, idx)}
          onError={() => {
            const next = idx + 1 < candidates.length ? idx + 1 : -1;
            rememberLogoResult(symbol, next);
            setIdx(next);
          }}
        />
      </span>
    );
  }

  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full border font-bold ${TINT[symbol] ?? "border-line bg-ink text-slate-600"}`}
      style={{ width: size, height: size, fontSize: size < 34 ? 9 : 11 }}
    >
      {String(symbol || "").slice(0, 4)}
    </span>
  );
}

/** Горизонтальный выбор актива. disabledSymbol — например, тот же актив в обмене. */
export function AssetPicker({ assets, value, onChange, disabledSymbol, balances }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex gap-2">
        {assets.map((s) => {
          const active = s === value;
          const disabled = s === disabledSymbol;
          return (
            <button
              key={s}
              type="button"
              disabled={disabled}
              onClick={() => onChange(s)}
              className={`flex shrink-0 items-center gap-2 rounded-xl border py-1.5 pl-1.5 pr-3 transition duration-200 active:scale-95 disabled:opacity-30 ${
                active ? "border-accent/60 bg-accent/10" : "border-line bg-card hover:border-accent/30"
              }`}
            >
              <AssetIcon symbol={s} size={28} />
              <span className="text-left">
                <span className={`block text-xs font-semibold ${active ? "text-slate-900" : "text-slate-600"}`}>{s}</span>
                {balances && <span className="block text-[10px] text-slate-500">{fmtAmount(s, balances[s] ?? 0)}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Нижняя шторка. */
export function Sheet({ open, onClose, title, children, locked = false }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        aria-label="Закрыть"
        onClick={locked ? undefined : onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px] animate-[fade-up_0.2s_ease-out_both]"
      />
      <div className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[90vh] max-w-md flex-col rounded-t-3xl border-t border-line bg-white pb-[calc(env(safe-area-inset-bottom)+12px)] animate-sheet-in shadow-2xl">
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-slate-300" />
        <div className="flex items-center justify-between px-4 pb-2 pt-3">
          <h2 className="text-[17px] font-semibold text-slate-900">{title}</h2>
          {!locked && (
            <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-800">
              Закрыть
            </button>
          )}
        </div>
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 pb-2">{children}</div>
      </div>
    </div>
  );
}

export function SuccessView({ title, lines = [], onDone, doneLabel = "Готово" }) {
  return (
    <div className="py-4 text-center">
      <div className="relative mx-auto grid h-20 w-20 place-items-center">
        <span className="absolute inset-0 rounded-full bg-up/20 blur-xl" />
        <span className="relative grid h-20 w-20 place-items-center rounded-full border border-up/40 bg-up/15 text-up animate-pop">
          <IconCheck size={38} />
        </span>
      </div>
      <div className="mt-4 text-lg font-semibold text-slate-900">{title}</div>
      {lines.map((l, i) => (
        <div key={i} className={i === 0 ? "mt-1 text-[15px] font-medium text-slate-700" : "mt-1 text-xs text-slate-500"}>
          {l}
        </div>
      ))}
      <button
        type="button"
        onClick={onDone}
        className="mt-6 w-full rounded-2xl border border-line bg-card px-4 py-3.5 text-sm font-semibold text-slate-800 transition hover:border-accent/40 active:scale-[0.98]"
      >
        {doneLabel}
      </button>
    </div>
  );
}

/** Ошибка формы. */
export function FormError({ children }) {
  if (!children) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-down/30 bg-down/[0.07] px-3 py-2.5 text-xs text-red-700">
      <IconAlert size={14} className="mt-0.5 shrink-0 text-down" />
      {children}
    </div>
  );
}

/** Состояние связи со счётом: загрузка, вне Telegram, ошибка. */
export function PaperStatusNotice({ status, message, onRetry }) {
  if (status === "ready") return null;
  if (status === "loading") {
    return (
      <div className="wu-card flex items-center gap-3 px-4 py-3.5 text-sm text-slate-400 animate-fade-up">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet-300/30 border-t-violet-300" />
        Загружаем счёт…
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] px-4 py-3.5 text-sm text-amber-100/90 animate-fade-up">
      <div className="font-semibold">{status === "unauthenticated" ? "Нужен вход через Telegram" : "Сервер недоступен"}</div>
      <div className="mt-1 text-xs leading-relaxed text-amber-100/70">
        {message || "Не удалось загрузить счёт."}
      </div>
      {status === "error" && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2.5 rounded-lg border border-amber-300/30 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-300/10"
        >
          Повторить
        </button>
      )}
    </div>
  );
}
