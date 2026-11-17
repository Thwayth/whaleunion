import { TRADE_BAR_HEIGHT } from "../hooks/useTradeTabBar";

/** Всплывающее уведомление внизу экрана. */
export default function Toast({ message, raised = false, tab, tradeChrome, web }) {
  if (!message) return null;
  const onTrade = tab === "trade" && !web;
  const showNav = raised && !web && !(onTrade && !tradeChrome?.tabBarVisible);
  const tradeH = onTrade ? TRADE_BAR_HEIGHT : 0;
  const bottom = showNav
    ? `calc(env(safe-area-inset-bottom) + var(--nav-chrome-height) + ${tradeH}px + 8px)`
    : `calc(env(safe-area-inset-bottom) + ${tradeH}px + 8px)`;
  return (
    <div
      key={message.id}
      role="status"
      className="toast-motion toast-fixed left-1/2 w-[calc(100%-32px)] max-w-sm -translate-x-1/2 rounded-2xl border border-line bg-[var(--s1)] px-4 py-3 text-center text-sm text-[var(--tx)] shadow-2xl backdrop-blur"
      style={{ bottom, position: "fixed", zIndex: "var(--z-toast)" }}
    >
      {message.text}
    </div>
  );
}
