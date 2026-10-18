/** Закрытые сделки терминала и санитизация PnL из server history (отсекаем битые записи). */

import { closeMarginFromHistory } from "./historyMargin";

export function sanitizeClosePnl(h) {
  if (!h || h.type !== "fut_close") return null;
  const pnl = Number(h.pnl);
  if (!Number.isFinite(pnl)) return null;
  const margin = closeMarginFromHistory(h);
  const maxAbs = margin > 0 ? Math.max(margin * 20, 500) : 100_000;
  if (Math.abs(pnl) > maxAbs) return null;
  return pnl;
}

export function realizedFromHistory(history, botSessions = []) {
  let sum = 0;
  for (const h of history ?? []) {
    const p = sanitizeClosePnl(h);
    if (p != null) sum += p;
  }
  for (const s of botSessions ?? []) {
    const p = Number(s.pnl);
    if (Number.isFinite(p) && Math.abs(p) <= 50_000) sum += p;
  }
  return sum;
}

export function closedTradesFromHistory(history, limit = 10) {
  return (history ?? [])
    .filter((h) => sanitizeClosePnl(h) != null)
    .slice(0, limit)
    .map((h) => ({
      id: h.id,
      symbol: h.symbol,
      side: h.side === "long" ? "LONG" : "SHORT",
      leverage: h.leverage,
      entry: h.entry,
      exit: h.exit,
      pnl: sanitizeClosePnl(h),
      margin: closeMarginFromHistory(h),
      closedAt: h.timestamp,
    }));
}

export function changeLast24h(history, now = Date.now()) {
  const since = now - 86_400_000;
  let sum = 0;
  for (const h of history ?? []) {
    if (h.type !== "fut_close") continue;
    const ts = new Date(h.timestamp).getTime();
    if (!Number.isFinite(ts) || ts < since) continue;
    const p = sanitizeClosePnl(h);
    if (p != null) sum += p;
  }
  return sum;
}

export const ORDER_HIST_LABEL = {
  fut_open: "Market",
  fut_close: "Закрытие",
  fut_limit_place: "Лимит",
  fut_limit_cancel: "Отмена лимита",
  fut_limit_fill: "Лимит исполнен",
  fut_conditional_place: "Условный",
  fut_conditional_cancel: "Отмена условного",
  fut_conditional_fill: "Условный исполнен",
  spot_buy: "Spot покупка",
  spot_sell: "Spot продажа",
};
