// Тренировочный портфель (Paper Trading) — блок экрана «Активы».

import { useState } from "react";
import { haptic } from "../lib/telegram";
import { usePaper } from "./PaperContext";
import { PaperHistory, PaperPositions } from "./lists";
import { AddFundsSheet, RemoveSheet, ResetSheet, SwapSheet } from "./sheets";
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

export default function PaperPortfolio({ notify, goTab }) {
  const { total, assetsTotal, margin, unrealized, realized, rows, positions, status, statusMessage, refresh } = usePaper();
  const [sheet, setSheet] = useState(null); // add | swap | remove | reset
  const [sheetAsset, setSheetAsset] = useState(undefined);
  const open = (name, asset) => {
    setSheetAsset(asset);
    setSheet(name);
  };
  const visibleRows = rows.filter((r) => r.amount > 0 || ["USDT", "USDC", "BTC", "ETH", "SOL", "BNB"].includes(r.symbol));

  return (
    <>
      <PaperBanner />
      <PaperStatusNotice status={status} message={statusMessage} onRetry={refresh} />

      {status === "ready" && (
      <>

      {/* Итог портфеля */}
      <section
        className="relative overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-br from-[#1E1B3A] via-card to-card p-5 animate-fade-up"
        style={{ animationDelay: "40ms" }}
      >
        <div className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="relative">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-slate-400">Тренировочный портфель</span>
            <PaperTag>Не реальные средства</PaperTag>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[34px] font-bold leading-none tracking-tight text-white tabular-nums">{fmtUsd(total)}</span>
            <span className="text-sm font-medium text-violet-200">USDT · paper</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-[11px]">
            <div className="rounded-xl bg-ink/50 px-2.5 py-2">
              <div className="text-slate-500">Активы</div>
              <div className="mt-0.5 font-semibold text-slate-200 tabular-nums">{fmtUsd(assetsTotal)}</div>
            </div>
            <div className="rounded-xl bg-ink/50 px-2.5 py-2">
              <div className="text-slate-500">Нереализ. PNL</div>
              <div className={`mt-0.5 font-semibold tabular-nums ${toneOf(unrealized)}`}>{signedUsd(unrealized)}</div>
            </div>
            <div className="rounded-xl bg-ink/50 px-2.5 py-2">
              <div className="text-slate-500">Реализ. PNL</div>
              <div className={`mt-0.5 font-semibold tabular-nums ${toneOf(realized)}`}>{signedUsd(realized)}</div>
            </div>
          </div>
          {margin > 0 && <div className="mt-2 text-[11px] text-slate-500">В позициях (маржа): {fmtUsd(margin)} USDT</div>}
        </div>
      </section>

      {/* Действия */}
      <section className="grid grid-cols-4 gap-1 animate-fade-up" style={{ animationDelay: "80ms" }}>
        <Action label="Пополнить" icon="+" primary onClick={() => open("add")} />
        <Action label="Swap" icon="⇅" onClick={() => open("swap")} />
        <Action label="Убрать" icon="−" onClick={() => open("remove")} />
        <Action label="Сбросить" icon="↺" onClick={() => open("reset")} />
      </section>

      {/* Активы */}
      <section className="wu-card p-2 animate-fade-up" style={{ animationDelay: "120ms" }}>
        <div className="flex items-center justify-between px-2.5 pb-1 pt-2">
          <h2 className="text-[15px] font-semibold text-white">Активы</h2>
          <span className="text-[10px] text-amber-300">по демо-ценам</span>
        </div>
        <ul className="divide-y divide-line/60">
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
                      <span className="text-sm font-semibold text-white">{r.symbol}</span>
                      <span className="text-sm font-semibold text-white tabular-nums">{r.value != null ? `${fmtUsd(r.value)} $` : "нет цены"}</span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">{r.name}</span>
                      <span className="tabular-nums">
                        {fmtAmount(r.symbol, r.amount)} {r.symbol}
                      </span>
                    </span>
                    <span className="mt-2 block h-1 overflow-hidden rounded-full bg-ink">
                      <span className="block h-full rounded-full bg-violet-400/60 transition-all duration-500" style={{ width: `${share}%` }} />
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Позиции */}
      <section className="wu-card p-4 animate-fade-up" style={{ animationDelay: "160ms" }}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-white">Paper-позиции {positions.length ? `· ${positions.length}` : ""}</h2>
          <button type="button" onClick={() => goTab?.("trade")} className="text-xs font-medium text-accent-soft hover:text-white">
            Торговать →
          </button>
        </div>
        <PaperPositions notify={notify} />
      </section>

      {/* История */}
      <section className="wu-card p-4 animate-fade-up" style={{ animationDelay: "200ms" }}>
        <h2 className="mb-3 text-[15px] font-semibold text-white">История</h2>
        <PaperHistory limit={50} />
      </section>

      </>
      )}

      <AddFundsSheet open={sheet === "add"} onClose={() => setSheet(null)} initialAsset={sheetAsset ?? "USDT"} />
      <SwapSheet open={sheet === "swap"} onClose={() => setSheet(null)} initialFrom={sheetAsset && sheetAsset !== "USDT" ? sheetAsset : "BTC"} initialTo="USDT" />
      <RemoveSheet open={sheet === "remove"} onClose={() => setSheet(null)} initialAsset={sheetAsset ?? "USDT"} />
      <ResetSheet open={sheet === "reset"} onClose={() => setSheet(null)} />
    </>
  );
}
