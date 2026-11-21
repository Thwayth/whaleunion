import { useEffect, useRef, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { pairPriceTick } from "../../lib/pairPriceTick.js";
import { formatCompact, formatPercent, money, tone } from "../../lib/format";
import { fundingCountdownMs, fmtFundingTimer } from "../../lib/tradeUtils";
import { haptic } from "../../lib/telegram";
import { t } from "../../i18n";
import { IconChevron } from "../Icons";
import PriceFlash from "../motion/PriceFlash";
import AnimatedNumber from "../motion/AnimatedNumber";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";
import { isFavorite, toggleFavorite } from "../../lib/pairFavorites";
import { AssetIcon } from "../../paper/ui";

function Stat({ label, value, valueClass = "text-slate-200", kitUi = false }) {
  if (kitUi) {
    return (
      <div className="min-w-0 px-1 py-1">
        <div className="lbl t11 ellipsis" style={{ textTransform: "uppercase", letterSpacing: ".06em" }}>
          {label}
        </div>
        <div className={`mt-0.5 num t12 b ellipsis${valueClass.includes("text-up") ? " up" : valueClass.includes("text-down") ? " dn" : valueClass.includes("ac") ? " ac" : ""}`}>
          {value}
        </div>
      </div>
    );
  }
  return (
    <div className="min-w-0 px-1 py-1">
      <div className="truncate text-[9px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-0.5 truncate text-[11px] font-semibold tabular-nums ${valueClass}`}>{value}</div>
    </div>
  );
}

const PRICE_DRIFT = 0.018;

export default function InstrumentBar({
  pair,
  isFutures,
  onOpenPicker,
  onAlerts,
  onCyclePair,
  lastPrice,
  markPrice,
  tradeRefPx = 0,
  pairKey,
  kitUi = false,
  alertsCount = 0,
  minimal = false,
}) {
  const touchStart = useRef(null);
  const statsRef = useRef(null);
  const [compact, setCompact] = useState(false);
  const [fundLeft, setFundLeft] = useState(() => fundingCountdownMs());
  const [smoothLast, setSmoothLast] = useState(() => lastPrice ?? 0);
  const [favRev, setFavRev] = useState(0);

  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting), {
      threshold: 0,
      rootMargin: "-72px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const id = setInterval(() => setFundLeft(fundingCountdownMs()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setSmoothLast(0);
  }, [pairKey]);

  const rawLast = Math.max(0, Number(lastPrice ?? pair?.price ?? 0));
  const refPx = tradeRefPx > 0 ? tradeRefPx : rawLast;
  const pricesAlign =
    !isFutures ||
    (rawLast > 0 &&
      refPx > 0 &&
      Math.abs(rawLast - refPx) / Math.max(refPx, 1e-8) <= PRICE_DRIFT);
  const priceReady = Boolean(
    rawLast > 0 &&
      (isFutures ? pair?.fromMexc && (tradeRefPx <= 0 || pricesAlign) : true),
  );
  const targetLast = priceReady ? rawLast : 0;

  useEffect(() => {
    if (!priceReady) return undefined;
    setSmoothLast((p) => (p <= 0 ? targetLast : p));
    const id = setInterval(() => {
      setSmoothLast((p) => {
        const d = targetLast - p;
        if (Math.abs(d) < Math.max(targetLast * 1e-7, 1e-8)) return targetLast;
        return p + d * 0.45;
      });
    }, 120);
    return () => clearInterval(id);
  }, [targetLast, priceReady]);

  if (!pair) return null;
  const pxTick = pairPriceTick(pair);
  const volUsdt = pair.quoteVolume != null ? formatCompact(pair.quoteVolume) : "—";
  const volBase =
    pair.quoteVolume != null && pair.price > 0 ? formatCompact(pair.quoteVolume / pair.price) : "—";
  const fr = Number(pair.fundingRate ?? 0) * 100;
  const mark = markPrice ?? pair.markPrice ?? pair.price;
  const last = smoothLast > 0 ? smoothLast : targetLast;
  const displayChange = isFutures ? Number(pair.change) : Number(pair.change24h ?? pair.change);
  const fav = isFavorite(pair.key);

  const onTouchStart = (e) => {
    if (!onCyclePair) return;
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    if (!onCyclePair || !touchStart.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.current.x;
    const dy = t.clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
    onCyclePair(dx < 0 ? 1 : -1);
  };

  const handleFav = (e) => {
    e.stopPropagation();
    haptic("light");
    toggleFavorite(pair.key);
    setFavRev((v) => v + 1);
  };

  if (kitUi && minimal) {
    const down = displayChange < 0;
    return (
      <header className="pair-head" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <button
          type="button"
          className="pair-pick"
          onClick={() => {
            haptic("light");
            onOpenPicker?.();
          }}
        >
          <span className="coin" style={{ width: 40, height: 40 }}>
            <AssetIcon symbol={pair.contractBase || pair.base} size={40} />
          </span>
          <span className="h t20">{pair.contractBase}/USDT</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mu" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
          {!isFutures ? <span className="chip ac">SPOT</span> : null}
        </button>
        {onAlerts && alertsCount > 0 ? (
          <button
            type="button"
            aria-label={`Алерты: ${alertsCount}`}
            className="ib bare"
            onClick={() => {
              haptic("light");
              onAlerts();
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5h4" />
            </svg>
          </button>
        ) : null}
        <div className="pair-px num">
          {priceReady ? (
            <PriceFlash value={last} className={`h t24 ${down ? "dn" : "up"}`}>
              <AnimatedNumber value={last} format={(v) => fmtPrice(v, pxTick)} />
            </PriceFlash>
          ) : (
            <div className="sk ml-auto h-7 w-24 rounded" aria-hidden />
          )}
          <div className={`t13 b ${down ? "dn" : "up"}`}>{formatPercent(displayChange)}</div>
        </div>
      </header>
    );
  }

  return (
    <>
    {compact && !kitUi ? (
      <div
        className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b px-3 py-2 text-[11px] tabular-nums"
        style={{ background: TERMINAL.bg, ...terminalBorderStyle, borderBottomWidth: 1 }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <button
          type="button"
          onClick={() => {
            haptic("light");
            onOpenPicker?.();
          }}
          className="flex min-w-0 items-center gap-0.5 text-left"
        >
          <span className={kitUi ? "b t13" : "font-semibold text-white"}>{pair.contractBase}/USDT</span>
          <IconChevron size={12} className="shrink-0 rotate-90 text-slate-500" />
        </button>
        {priceReady ? (
          <PriceFlash value={last} className="font-bold text-white">
            {fmtPrice(last, pxTick)}
          </PriceFlash>
        ) : (
          <span className="sk inline-block h-4 w-16 rounded" aria-hidden />
        )}
        <span className={`font-semibold ${tone(displayChange)}`}>{formatPercent(displayChange)}</span>
      </div>
    ) : null}
    <header
      className={`border-b ${compact && !kitUi ? "hidden" : ""}`}
      style={{ background: TERMINAL.bg, ...terminalBorderStyle, borderBottomWidth: 1 }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="flex items-start justify-between gap-2 px-3 py-2.5">
        <div className="flex min-w-0 items-start gap-2">
        <button
          type="button"
          onClick={() => {
            haptic("light");
            onOpenPicker?.();
          }}
          className="min-w-0 text-left"
        >
          <div className="flex items-center gap-1">
            <span className={kitUi ? "h t16" : "text-base font-bold text-white"}>{pair.contractBase}/USDT</span>
            <IconChevron size={14} className="rotate-90 text-slate-500" />
            {!isFutures && kitUi && <span className="chip ac">SPOT</span>}
          </div>
          {isFutures && <span className="text-[10px] text-slate-500">Бессрочный</span>}
        </button>
        {onAlerts && alertsCount > 0 ? (
          <button
            type="button"
            aria-label="Алерты"
            className={kitUi ? "ib bare" : "rounded-lg bg-ink px-2 py-1 text-sm"}
            style={kitUi ? { color: "var(--tx)" } : undefined}
            onClick={() => {
              haptic("light");
              onAlerts();
            }}
          >
            🔔
          </button>
        ) : null}
        </div>
        <div className="flex items-center gap-2 text-right">
          <div>
            {priceReady ? (
              <PriceFlash value={last} className="text-xl font-bold tabular-nums text-white">
                <AnimatedNumber value={last} format={(v) => fmtPrice(v, pxTick)} />
              </PriceFlash>
            ) : (
              <div className="sk ml-auto h-7 w-24 rounded" aria-hidden />
            )}
            <div className="text-[10px] text-slate-500">
              {isFutures ? t("last") : "24ч"} ·{" "}
              <span className={`text-xs font-semibold tabular-nums ${tone(displayChange)}`}>{formatPercent(displayChange)}</span>
            </div>
          </div>
          {kitUi && (
            <button
              type="button"
              aria-label={fav ? "Убрать из избранного" : "В избранное"}
              className="ib bare text-lg"
              style={{ color: fav ? "var(--gold)" : "var(--mu)" }}
              onClick={handleFav}
            >
              {fav ? "★" : "☆"}
            </button>
          )}
        </div>
      </div>
      {isFutures && (
        <div
          ref={statsRef}
          className="grid grid-cols-3 gap-x-1 border-t px-2 pb-2 pt-1"
          style={{ ...terminalBorderStyle, borderTopWidth: 1 }}
        >
          <Stat kitUi={kitUi} label="Макс. 24ч" value={priceReady ? fmtPrice(pair.high24 ?? pair.price, pxTick) : "—"} />
          <Stat kitUi={kitUi} label="Мин. 24ч" value={priceReady ? fmtPrice(pair.low24 ?? pair.price, pxTick) : "—"} />
          <Stat kitUi={kitUi} label={`Объём 24ч, USDT`} value={volUsdt} />
          <Stat kitUi={kitUi} label={`Объём, ${pair.contractBase}`} value={volBase} />
          <Stat
            kitUi={kitUi}
            label={kitUi ? "маркировка" : "Mark"}
            value={priceReady ? fmtPrice(mark, pxTick) : "—"}
            valueClass="text-accent-soft"
          />
          <Stat
            kitUi={kitUi}
            label={`Фандинг · ${fmtFundingTimer(fundLeft)}`}
            value={formatPercent(fr)}
            valueClass={fr >= 0 ? "text-up" : "text-down"}
          />
        </div>
      )}
    </header>
    </>
  );
}
