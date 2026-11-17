import { formatPrice, signed, formatPercent } from "../../lib/format";
import { pairPriceTick } from "../../lib/pairPriceTick.js";
import { positionPnl } from "../../paper/services";
import { haptic } from "../../lib/telegram";
import { t } from "../../i18n";
import { TAB_BAR_TRANSITION_MS, TRADE_BAR_HEIGHT } from "../../hooks/useTradeTabBar";
import ChromePortal from "../ChromePortal";

const UP = "#1FC77E";
const DOWN = "#F0475A";

function BestPrice({ side, price, step, loading }) {
  if (loading) {
    return <span className="sk mt-0.5 inline-block h-3 w-14 rounded" aria-hidden />;
  }
  const txt = price > 0 ? formatPrice(price, step ?? 0.1) : "—";
  return (
    <span className="mt-0.5 flex items-center gap-1 text-[12px] font-medium tabular-nums text-white/90">
      {side === "long" ? (
        <>
          {txt}
          <span aria-hidden>▲</span>
        </>
      ) : (
        <>
          <span aria-hidden>▼</span>
          {txt}
        </>
      )}
    </span>
  );
}

function TradeBtn({ side, label, price, step, onClick, disabled }) {
  const isLong = side === "long";
  const base = isLong ? UP : DOWN;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        haptic("medium");
        onClick();
      }}
      className="flex min-h-[52px] flex-1 flex-col items-center justify-center rounded-[14px] px-2 py-2 text-white active:scale-[0.97] active:brightness-95 disabled:pointer-events-none disabled:opacity-50"
      style={{
        background: `linear-gradient(180deg, color-mix(in srgb, ${base} 94%, white) 0%, ${base} 100%)`,
        touchAction: "manipulation",
      }}
    >
      <span className="text-[16px] font-semibold leading-tight">{label}</span>
      <BestPrice side={side} price={price} step={step} loading={disabled} />
    </button>
  );
}

export default function StickyTradeBar({
  bestAsk,
  bestBid,
  step,
  onLong,
  onShort,
  bottomOffset = 0,
  hidden = false,
  openPosition,
  onOpenPositions,
  kitUi = false,
  priceReady = true,
}) {
  if (hidden) return null;

  const posLine = !kitUi && openPosition ? (() => {
    const { pnl, roe } = positionPnl(openPosition);
    const side = openPosition.side === "long" ? t("long") : t("short");
    return (
      <button
        type="button"
        onClick={() => {
          haptic("light");
          onOpenPositions?.();
        }}
        className="mb-2 flex w-full items-center justify-between rounded-lg bg-white/[0.06] px-3 py-1.5 text-[11px] tabular-nums text-slate-200 active:bg-white/10"
      >
        <span>
          {side} {openPosition.leverage}× · PnL {signed(pnl)} ({formatPercent(roe)})
        </span>
        <span className="text-slate-500">›</span>
      </button>
    );
  })() : null;

  const bar = kitUi ? (
    <div
      className="trade-bar trade-bar-fixed inset-x-0 z-[45] mx-auto max-w-md"
      style={{
        bottom: bottomOffset
          ? `calc(var(--nav-chrome-height) + env(safe-area-inset-bottom))`
          : `calc(env(safe-area-inset-bottom))`,
        minHeight: TRADE_BAR_HEIGHT,
        transition: `bottom ${TAB_BAR_TRANSITION_MS}ms ease-out`,
        position: "fixed",
      }}
    >
      {posLine}
      <button type="button" className="btn btn-long" disabled={!priceReady} onClick={() => { if (!priceReady) return; haptic("medium"); onLong(); }}>
        <span className="t16">{t("long")}</span>
        <BestPrice side="long" price={bestAsk} step={step} loading={!priceReady} />
      </button>
      <button type="button" className="btn btn-short" disabled={!priceReady} onClick={() => { if (!priceReady) return; haptic("medium"); onShort(); }}>
        <span className="t16">{t("short")}</span>
        <BestPrice side="short" price={bestBid} step={step} loading={!priceReady} />
      </button>
    </div>
  ) : (
    <div
      className="inset-x-0 z-[45] mx-auto max-w-md px-3 pt-2"
      style={{
        bottom: bottomOffset
          ? `calc(var(--nav-chrome-height) + env(safe-area-inset-bottom))`
          : `calc(env(safe-area-inset-bottom))`,
        minHeight: TRADE_BAR_HEIGHT,
        transition: `bottom ${TAB_BAR_TRANSITION_MS}ms ease-out`,
        position: "fixed",
      }}
    >
      <div
        className="rounded-t-xl border-t border-white/[0.06] px-3 pb-2 pt-2 backdrop-blur-[12px]"
        style={{ background: "rgba(11, 17, 32, 0.85)" }}
      >
        {posLine}
        <div className="flex gap-2">
          <TradeBtn side="long" label={t("long")} price={bestAsk} step={step} onClick={onLong} disabled={!priceReady} />
          <TradeBtn side="short" label={t("short")} price={bestBid} step={step} onClick={onShort} disabled={!priceReady} />
        </div>
      </div>
    </div>
  );

  return <ChromePortal>{bar}</ChromePortal>;
}
