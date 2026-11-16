import { useEffect, useMemo, useState } from "react";
import { IconChevron, IconEye, IconEyeOff, IconShield } from "../../components/Icons";
import { Field, Notice, ScreenHeader } from "../../components/ui";
import { checkServerAdmin } from "../../lib/admin";
import { haptic } from "../../lib/telegram";
import { usePaper } from "../../paper/PaperContext";
import { BuySheet, SwapSheet } from "../../paper/sheets";
import { PaperHistory } from "../../paper/lists";
import { AssetIcon, PaperStatusNotice, fmtAmount, fmtUsd } from "../../paper/ui";
import { PAPER_ASSETS } from "../../paper/services";

function Action({ label, icon, onClick, primary }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic("light");
        onClick();
      }}
      className="flex flex-col items-center gap-1.5 py-1 active:scale-95"
    >
      <span
        className={`grid h-12 w-12 place-items-center rounded-2xl text-lg font-semibold ${
          primary ? "bg-accent text-white" : "border border-line bg-card text-accent-soft"
        }`}
      >
        {icon}
      </span>
      <span className="text-[11px] font-medium text-slate-300">{label}</span>
    </button>
  );
}

function CoinSheet({ row, onClose, onBuy, onSell, onConvert }) {
  if (!row) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
      <button type="button" aria-label="Закрыть" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 mx-auto max-w-md rounded-t-3xl border-t border-line bg-[#0F172A] px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
        <div className="mx-auto h-1 w-10 rounded-full bg-slate-700" />
        <div className="mt-4 flex items-center gap-3">
          <AssetIcon symbol={row.symbol} />
          <div className="min-w-0 flex-1">
            <div className="text-[17px] font-semibold text-white">{row.symbol}</div>
            <div className="text-xs text-slate-500">{row.name}</div>
          </div>
          <button type="button" className="text-sm text-slate-400" onClick={onClose}>
            Закрыть
          </button>
        </div>
        <div className="mt-4 rounded-2xl border border-line bg-card px-4 py-3">
          <div className="text-[11px] text-slate-500">На споте</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-white">
            {fmtAmount(row.symbol, row.amount)} <span className="text-base text-slate-500">{row.symbol}</span>
          </div>
          <div className="mt-1 text-sm text-slate-400">{row.value != null ? `≈ ${fmtUsd(row.value)} USDT` : "нет цены"}</div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" className="rounded-2xl bg-up py-3 text-sm font-semibold text-ink" onClick={onBuy}>
            Купить
          </button>
          <button type="button" className="rounded-2xl bg-down py-3 text-sm font-semibold text-white" onClick={onSell}>
            Продать
          </button>
          <button type="button" className="rounded-2xl border border-line bg-card py-3 text-sm font-semibold text-white" onClick={onConvert}>
            Конверт.
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AssetsScreen({ openScreen, notify, goTab }) {
  const paper = usePaper();
  const { total, rows, holdings, status, statusMessage, refresh } = paper;
  const [admin, setAdmin] = useState(false);
  const [hideSmall, setHideSmall] = useState(true);
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState(null);
  const [coin, setCoin] = useState("BTC");
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    checkServerAdmin().then(setAdmin);
  }, []);

  const cash = holdings?.USDT ?? 0;
  const listed = useMemo(() => {
    const q = query.trim().toUpperCase();
    return rows.filter((r) => {
      if (q && !r.symbol.includes(q) && !String(r.name || "").toUpperCase().includes(q)) return false;
      if (hideSmall && r.symbol !== "USDT" && (r.value == null || r.value < 1) && r.amount <= 0) return false;
      return PAPER_ASSETS.some((a) => a.symbol === r.symbol) || r.amount > 0;
    });
  }, [rows, query, hideSmall]);

  const openBuy = (symbol, side = "buy") => {
    setCoin(symbol === "USDT" ? "BTC" : symbol);
    setDetail(null);
    setSheet(side === "sell" ? "sell" : "buy");
  };

  return (
    <>
      <ScreenHeader title="Спот" subtitle="Кэш и монеты на балансе" />

      <main className="mt-5 space-y-3">
        <PaperStatusNotice status={status} message={statusMessage} onRetry={refresh} />

        <section className="rounded-3xl border border-line bg-card p-5">
          <div className="text-sm text-slate-400">Всего на споте</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[34px] font-bold leading-none tracking-tight text-white tabular-nums">{fmtUsd(total)}</span>
            <span className="text-sm text-slate-500">USDT</span>
          </div>
          <div className="mt-3 text-sm text-slate-400">
            Кэш: <span className="font-semibold tabular-nums text-white">{fmtAmount("USDT", cash)} USDT</span>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-1">
            <Action label="Пополнить" icon="+" primary onClick={() => openScreen("usdt")} />
            <Action label="Вывести" icon="↑" onClick={() => openScreen("usdt")} />
            <Action label="Купить" icon="↓" onClick={() => openBuy("BTC", "buy")} />
            <Action label="Конверт." icon="⇅" onClick={() => setSheet("swap")} />
          </div>
        </section>

        <section className="wu-card p-3">
          <div className="flex items-center gap-2 px-1 pb-2">
            <Field
              className="min-w-0 flex-1"
              placeholder="BTC, ETH…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setHideSmall((v) => !v)}
              className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line text-slate-400"
              aria-label={hideSmall ? "Показать мелкие балансы" : "Скрыть мелкие балансы"}
            >
              {hideSmall ? <IconEyeOff size={18} /> : <IconEye size={18} />}
            </button>
          </div>
          <ul className="divide-y divide-line/60">
            {listed.map((r) => (
              <li key={r.symbol}>
                <button
                  type="button"
                  onClick={() => {
                    haptic("light");
                    setDetail(r);
                  }}
                  className="flex w-full items-center gap-3 px-2 py-3 text-left"
                >
                  <AssetIcon symbol={r.symbol} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{r.symbol}</span>
                      <span className="text-sm font-semibold tabular-nums text-white">
                        {fmtAmount(r.symbol, r.amount)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">{r.name}</span>
                      <span className="tabular-nums">{r.value != null ? `${fmtUsd(r.value)} $` : "—"}</span>
                    </span>
                  </span>
                  <IconChevron size={16} className="text-slate-600" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="wu-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-white">История спота</h2>
            <button type="button" onClick={() => goTab?.("trade")} className="text-xs font-medium text-accent-soft">
              Торговать фьючерсы →
            </button>
          </div>
          <PaperHistory limit={20} />
        </section>

        {admin && (
          <button
            type="button"
            onClick={() => openScreen("admin")}
            className="wu-card w-full px-3.5 py-3 text-left text-sm font-semibold text-slate-100"
          >
            Админ
          </button>
        )}

        <Notice icon={IconShield}>
          Кэш — USDT с пополнения. Купленные монеты лежат на споте и не идут в фьючерсную маржу, пока вы сами не
          сконвертируете их обратно в USDT.
        </Notice>
      </main>

      <BuySheet
        open={sheet === "buy" || sheet === "sell"}
        onClose={() => setSheet(null)}
        initialCoin={coin}
        initialSide={sheet === "sell" ? "sell" : "buy"}
      />
      <SwapSheet
        open={sheet === "swap"}
        onClose={() => setSheet(null)}
        initialFrom={coin !== "USDT" ? coin : "BTC"}
        initialTo="USDT"
      />
      {detail && (
        <CoinSheet
          row={detail}
          onClose={() => setDetail(null)}
          onBuy={() => openBuy(detail.symbol, "buy")}
          onSell={() => openBuy(detail.symbol, "sell")}
          onConvert={() => {
            setCoin(detail.symbol);
            setDetail(null);
            setSheet("swap");
          }}
        />
      )}
    </>
  );
}
