// Портфель — блок экрана «Активы».

import { useEffect, useState } from "react";
import { fetchBotHistory } from "../lib/botApi";
import { fetchWhaleListState, setWhaleListEnabled } from "../lib/whaleListApi";
import { realizedFromHistory } from "../lib/tradeHistory";
import { haptic } from "../lib/telegram";
import { usePaper } from "./PaperContext";
import { PaperHistory, PaperPositions } from "./lists";
import { AddFundsSheet, SwapSheet } from "./sheets";
import { AssetIcon, PaperBanner, PaperStatusNotice, PaperTag, fmtAmount, fmtUsd } from "./ui";

const signedUsd = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmtUsd(Math.abs(v));
const toneOf = (v) => (v > 0 ? "text-up" : v < 0 ? "text-down" : "text-slate-400");

function Action({ label, icon, onClick, primary }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic("light");
        onClick();
      }}
      className="group flex flex-col items-center gap-1.5 rounded-2xl py-1 transition active:scale-95"
    >
      <span
        className={`grid h-12 w-12 place-items-center rounded-2xl text-lg font-semibold transition duration-200 group-hover:-translate-y-0.5 ${
          primary ? "bg-accent text-white shadow-glow" : "border border-line bg-card text-accent-soft group-hover:border-accent/40"
        }`}
      >
        {icon}
      </span>
      <span className="text-[11px] font-medium text-slate-300">{label}</span>
    </button>
  );
}

function WhaleIcon() {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-300">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
        <path d="M3 10c0-1.1.9-2 2-2h1c.6 0 1-.4 1-1V6c0-.6.4-1 1-1h2c.6 0 1 .4 1 1v1c0 .6.4 1 1 1h4c1.1 0 2 .9 2 2v2c0 1.1-.9 2-2 2h-1c-.6 0-1 .4-1 1v1c0 .6-.4 1-1 1h-2c-.6 0-1-.4-1-1v-1c0-.6-.4-1-1-1H5c-1.1 0-2-.9-2-2v-2z" />
        <path d="M18 8c.8.5 1.5 1.2 2 2l-1.5 1C18 10.5 17.5 10 17 9.5L18 8z" />
        <circle cx="8" cy="10" r="0.8" fill="#0f172a" />
      </svg>
    </span>
  );
}

export default function PaperPortfolio({ notify, goTab, openScreen }) {
  const { total, margin, unrealized, rows, positions, status, statusMessage, refresh, history } = usePaper();
  const realTotal = total;
  const [botSessions, setBotSessions] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [sheetAsset, setSheetAsset] = useState(undefined);
  const [listingsEnabled, setListingsEnabled] = useState(false);

  useEffect(() => {
    fetchWhaleListState()
      .then((s) => setListingsEnabled(s.whaleListEnabled))
      .catch(() => setListingsEnabled(false));
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    fetchBotHistory().then(setBotSessions).catch(() => setBotSessions([]));
  }, [status, history?.[0]?.id]);

  const realizedTotal = realizedFromHistory(history, botSessions);

  const open = (name, asset) => {
    setSheetAsset(asset);
    setSheet(name);
  };

  const toggleListings = async () => {
    haptic("medium");
    const next = !listingsEnabled;
    try {
      await setWhaleListEnabled(next);
      setListingsEnabled(next);
      notify(next ? "WhaleList включён" : "WhaleList выключён");
    } catch (e) {
      notify(e.message || "Не удалось сохранить настройку");
    }
  };

  const visibleRows = rows.filter((r) => r.amount > 0 || ["USDT", "BTC", "ETH", "SOL", "TRX", "BNB"].includes(r.symbol));

  return (
    <>
      <PaperBanner />
      <PaperStatusNotice status={status} message={statusMessage} onRetry={refresh} />

      {status === "loading" && (
        <section className="space-y-3 animate-pulse">
          <div className="h-40 rounded-3xl bg-card/80" />
          <div className="h-24 rounded-2xl bg-card/60" />
          <div className="h-32 rounded-2xl bg-card/60" />
        </section>
      )}

      {status === "ready" && (
      <>

      <section
        className="relative overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-br from-[#1E1B3A] via-card to-card p-5 animate-fade-up"
        style={{ animationDelay: "40ms" }}
      >
        <div className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="relative">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-slate-400">Портфель</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[34px] font-bold leading-none tracking-tight text-slate-900 tabular-nums">{fmtUsd(realTotal)}</span>
            <span className="text-sm font-medium text-violet-200">USDT</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-[11px]">
            <div className="rounded-xl bg-slate-100 px-2.5 py-2">
              <div className="text-slate-500">Активы</div>
              <div className="mt-0.5 font-semibold text-slate-700 tabular-nums">{fmtUsd(realTotal)}</div>
            </div>
            <div className="rounded-xl bg-slate-100 px-2.5 py-2">
              <div className="text-slate-500">Нереализ. PNL</div>
              <div className={`mt-0.5 font-semibold tabular-nums ${toneOf(unrealized)}`}>{signedUsd(unrealized)}</div>
            </div>
            <div className="rounded-xl bg-slate-100 px-2.5 py-2">
              <div className="text-slate-500">Реализ. PNL</div>
              <div className={`mt-0.5 font-semibold tabular-nums ${toneOf(realizedTotal)}`}>{signedUsd(realizedTotal)}</div>
            </div>
          </div>
          {margin > 0 && <div className="mt-2 text-[11px] text-slate-500">В позициях (маржа): {fmtUsd(margin)} USDT</div>}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-1 animate-fade-up" style={{ animationDelay: "80ms" }}>
        <Action label="Пополнить" icon="+" primary onClick={() => (openScreen ? openScreen("usdt") : open("add"))} />
        <Action label="Swap" icon="⇅" onClick={() => open("swap")} />
      </section>

      <section className="wu-card p-2 animate-fade-up" style={{ animationDelay: "120ms" }}>
        <div className="flex items-center justify-between px-2.5 pb-1 pt-2">
          <h2 className="text-[15px] font-semibold text-slate-900">Активы</h2>
          <span className="text-[10px] text-slate-500">по текущим ценам</span>
        </div>
        <ul className="divide-y divide-line/60">
          <li>
            <button
              type="button"
              onClick={toggleListings}
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-3 text-left transition-colors hover:bg-white/[0.03]"
            >
              <WhaleIcon />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">WhaleList</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    listingsEnabled ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-700 text-slate-400"
                  }`}>
                    {listingsEnabled ? "Включён" : "Выключен"}
                  </span>
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  Скрытые листинги · пассивный доход
                </span>
                <span className="mt-2 block h-1 overflow-hidden rounded-full bg-slate-100">
                  <span
                    className={`block h-full rounded-full transition-all duration-500 ${
                      listingsEnabled ? "bg-sky-400" : "bg-slate-600"
                    }`}
                    style={{ width: listingsEnabled ? "100%" : "0%" }}
                  />
                </span>
              </span>
            </button>
          </li>

          {visibleRows.map((r) => {
            const share = total > 0 && r.value ? (r.value / total) * 100 : 0;
            return (
              <li key={r.symbol}>
                <button
                  type="button"
                  onClick={() => open(r.symbol === "USDT" ? "add" : "swap", r.symbol)}
                  className="flex w-full items-center gap-3 rounded-xl px-2.5 py-3 text-left transition-colors hover:bg-white/[0.03]"
                >
                  <AssetIcon symbol={r.symbol} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{r.symbol}</span>
                      <span className="text-sm font-semibold text-slate-900 tabular-nums">{r.value != null ? `${fmtUsd(r.value)} $` : "нет цены"}</span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">{r.networks?.length ? r.networks.join(" · ") : r.name}</span>
                      <span className="tabular-nums">
                        {fmtAmount(r.symbol, r.amount)} {r.symbol}
                      </span>
                    </span>
                    <span className="mt-2 block h-1 overflow-hidden rounded-full bg-slate-100">
                      <span className="block h-full rounded-full bg-violet-400/60 transition-all duration-500" style={{ width: `${share}%` }} />
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="wu-card p-4 animate-fade-up" style={{ animationDelay: "160ms" }}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-slate-900">Позиции {positions.length ? `· ${positions.length}` : ""}</h2>
          <button type="button" onClick={() => goTab?.("trade")} className="text-xs font-medium text-accent-soft hover:text-slate-900">
            Торговать →
          </button>
        </div>
        <PaperPositions notify={notify} />
      </section>

      <section className="wu-card p-4 animate-fade-up" style={{ animationDelay: "200ms" }}>
        <h2 className="mb-3 text-[15px] font-semibold text-slate-900">История</h2>
        <PaperHistory limit={300} />
      </section>

      </>
      )}

      <AddFundsSheet open={sheet === "add"} onClose={() => setSheet(null)} initialAsset={sheetAsset ?? "USDT"} />
      <SwapSheet open={sheet === "swap"} onClose={() => setSheet(null)} initialFrom={sheetAsset && sheetAsset !== "USDT" ? sheetAsset : "BTC"} initialTo="USDT" />
      
    </>
  );
}
