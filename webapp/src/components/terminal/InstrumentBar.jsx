import { useEffect, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { money, pct, tone } from "../../lib/format";
import { fundingCountdownMs, fmtFundingTimer } from "../../lib/tradeUtils";
import { haptic } from "../../lib/telegram";
import { IconChevron } from "../Icons";

function Stat({ label, value, valueClass = "text-slate-200" }) {
  return (
    <div className="shrink-0 px-2.5 py-1">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-0.5 text-xs font-semibold tabular-nums ${valueClass}`}>{value}</div>
    </div>
  );
}

export default function InstrumentBar({ pair, isFutures, onOpenPicker }) {
  const [fundLeft, setFundLeft] = useState(() => fundingCountdownMs());

  useEffect(() => {
    const id = setInterval(() => setFundLeft(fundingCountdownMs()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!pair) return null;
  const vol = pair.quoteVolume != null ? money(pair.quoteVolume) : "—";
  const fr = Number(pair.fundingRate ?? 0) * 100;
  const mark = pair.markPrice ?? pair.price;

  return (
    <header className="border-b border-line/40 bg-[#0B0E11]">
      <div className="flex items-start justify-between gap-2 px-3 py-2.5">
        <button
          type="button"
          onClick={() => {
            haptic("light");
            onOpenPicker?.();
          }}
          className="min-w-0 text-left"
        >
          <div className="flex items-center gap-1">
            <span className="text-base font-bold text-white">{pair.contractBase}/USDT</span>
            <IconChevron size={14} className="rotate-90 text-slate-500" />
          </div>
          <span className="text-[10px] text-slate-500">{isFutures ? "Perpetual · MEXC" : "Spot · MEXC"}</span>
        </button>
        <div className="text-right">
          <div className="text-lg font-bold tabular-nums text-white">{fmtPrice(pair.price)}</div>
          <div className={`text-xs font-semibold tabular-nums ${tone(pair.change)}`}>{pct(pair.change)}</div>
        </div>
      </div>
      <div className="flex gap-0 overflow-x-auto pb-2 scrollbar-none">
        <Stat label="24h High" value={fmtPrice(pair.high24 ?? pair.price)} />
        <Stat label="24h Low" value={fmtPrice(pair.low24 ?? pair.price)} />
        <Stat label="Vol 24h" value={`${vol} USDT`} />
        {isFutures && (
          <>
            <Stat label="Mark" value={fmtPrice(mark)} valueClass="text-slate-100" />
            <Stat
              label="Funding"
              value={`${fr >= 0 ? "+" : ""}${fr.toFixed(4)}%`}
              valueClass={fr >= 0 ? "text-up" : "text-down"}
            />
            <Stat label="До funding" value={fmtFundingTimer(fundLeft)} valueClass="text-slate-300" />
          </>
        )}
      </div>
    </header>
  );
}
