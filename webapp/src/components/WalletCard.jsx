import { useState } from "react";
import { chainInfo } from "../data/markets";
import { useWalletBalance } from "../data/useWalletBalance";
import { copyText, haptic, openExternal } from "../lib/telegram";
import { shortAddress } from "../state/connection";
import { IconCheck, IconCopy, IconExternal, IconLock, IconRefresh, IconWallet } from "./Icons";

const fmtAmount = (v) =>
  v.toLocaleString("ru-RU", { maximumFractionDigits: v === 0 ? 0 : v < 1 ? 6 : 4 });

/** Карточка подключённого кошелька: адрес, сеть, нативный баланс (только чтение). */
export default function WalletCard({ wallet, notify, compact = false }) {
  const chain = chainInfo(wallet.chainId);
  const { amount, loading, error, reload } = useWalletBalance(wallet);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (await copyText(wallet.address)) {
      haptic("light");
      setCopied(true);
      notify?.("Адрес скопирован");
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <section className="wu-card overflow-hidden animate-fade-up">
      <div className="p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent-soft">
            <IconWallet size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900">Мой кошелёк</div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-up" />
              {chain.name} ·{" "}
              {wallet.via === "walletconnect" ? "WalletConnect" : wallet.via === "watch" ? "Только просмотр" : "Браузерный кошелёк"}
            </div>
          </div>
        </div>

        {/* Адрес */}
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-ink px-3 py-2.5">
          <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-slate-700">
            {compact ? shortAddress(wallet.address) : wallet.address}
          </span>
          <button
            type="button"
            onClick={copy}
            aria-label="Скопировать адрес"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
          >
            {copied ? <IconCheck size={16} className="text-up" /> : <IconCopy size={16} />}
          </button>
          {chain.explorer && (
            <button
              type="button"
              onClick={() => openExternal(chain.explorer + wallet.address)}
              aria-label="Открыть в обозревателе"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <IconExternal size={16} />
            </button>
          )}
        </div>

        {/* Нативный баланс */}
        <div className="mt-3 flex items-end justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-500">Баланс {chain.symbol}</div>
            <div className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {loading && amount === null ? (
                <span className="inline-block h-7 w-28 animate-pulse rounded-lg bg-white/5" />
              ) : error ? (
                <span className="text-base font-medium text-slate-500">недоступен</span>
              ) : (
                <>
                  {fmtAmount(amount ?? 0)} <span className="text-sm font-medium text-accent-soft">{chain.symbol}</span>
                </>
              )}
            </div>
            {error && <div className="mt-0.5 text-[11px] text-down/90">{error}</div>}
          </div>
          <button
            type="button"
            onClick={reload}
            aria-label="Обновить баланс"
            className="grid h-9 w-9 place-items-center rounded-xl border border-line text-slate-400 transition hover:border-accent/40 hover:text-slate-800 active:scale-95"
          >
            <IconRefresh size={16} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Главное обещание: кошелёк пользователя, вывести мы не можем */}
      <div className="flex items-start gap-2 border-t border-line/70 bg-up/[0.05] px-4 py-3 text-[11px] leading-relaxed text-emerald-100/85">
        <IconLock size={14} className="mt-0.5 shrink-0 text-up" />
        Это ваш кошелёк. WhaleUnion не может вывести с него средства — мы видим только публичный адрес.
      </div>
    </section>
  );
}
