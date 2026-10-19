import { useEffect, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { formatCompact, formatPercent, money, tone } from "../../lib/format";
import { fundingCountdownMs, fmtFundingTimer } from "../../lib/tradeUtils";
import { haptic } from "../../lib/telegram";
import { t } from "../../i18n";
import { IconChevron } from "../Icons";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";

function Stat({ label, value, valueClass = "text-slate-200" }) {
  return (
    <div className="min-w-0 px-1 py-1">
      <div className="truncate text-[9px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-0.5 truncate text-[11px] font-semibold tabular-nums ${valueClass}`}>{value}</div>
    </div>
  );
}

export default function InstrumentBar({ pair, isFutures, onOpenPicker, lastPrice, markPrice }) {
  const [fundLeft, setFundLeft] = useState(() => fundingCountdownMs());
  const [smoothLast, setSmoothLast] = useState(() => lastPrice ?? pair?.price ?? 0);

  useEffect(() => {
    const id = setInterval(() => setFundLeft(fundingCountdownMs()), 1000);
    return () => clearInterval(id);
  }, []);

  const targetLast = lastPrice ?? pair?.price ?? 0;
  useEffect(() => {
    const id = setInterval(() => {
      setSmoothLast((p) => {
        const d = targetLast - p;
        if (Math.abs(d) < Math.max(targetLast * 1e-7, 1e-8)) return targetLast;
        return p + d * 0.35;
      });
    }, 120);
    return () => clearInterval(id);
  }, [targetLast]);

  if (!pair) return null;
  const volUsdt = pair.quoteVolume != null ? formatCompact(pair.quoteVolume) : "—";
  const volBase =
    pair.quoteVolume != null && pair.price > 0 ? formatCompact(pair.quoteVolume / pair.price) : "—";
  const fr = Number(pair.fundingRate ?? 0) * 100;
  const mark = markPrice ?? pair.markPrice ?? pair.price;
  const last = smoothLast > 0 ? smoothLast : targetLast;

  return (
    <header className="border-b" style={{ background: TERMINAL.bg, ...terminalBorderStyle, borderBottomWidth: 1 }}>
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
          <span className="text-[10px] text-slate-500">{isFutures ? "Perpetual" : "Spot"}</span>
        </button>
        <div className="text-right">
          <div className="text-xl font-bold tabular-nums text-white transition-colors duration-150">{fmtPrice(last)}</div>
          <div className="text-[10px] text-slate-500">
            {t("last")} · <span className={`text-xs font-semibold tabular-nums ${tone(pair.change)}`}>{formatPercent(pair.change)}</span>
          </div>
        </div>
      </div>
      <div
        className="grid grid-cols-3 gap-x-1 border-t px-2 pb-2 pt-1"
        style={{ ...terminalBorderStyle, borderTopWidth: 1 }}
      >
        <Stat label={t("high24")} value={fmtPrice(pair.high24 ?? pair.price)} />
        <Stat label={t("low24")} value={fmtPrice(pair.low24 ?? pair.price)} />
        <Stat label={`${t("vol24")} USDT`} value={volUsdt} />
        <Stat label={`Vol ${pair.contractBase}`} value={volBase} />
        {isFutures && (
          <>
            <Stat label={t("mark")} value={fmtPrice(mark)} valueClass="text-accent-soft" />
            <Stat
              label={`${t("funding")} · ${fmtFundingTimer(fundLeft)}`}
              value={formatPercent(fr)}
              valueClass={fr >= 0 ? "text-up" : "text-down"}
            />
          </>
        )}
      </div>
    </header>
  );
}
