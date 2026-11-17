import { signed } from "./format";
import { openTelegramLink } from "./telegram";

const DEFAULT_SHARE_URL = "https://t.me/WhaleUniobot";

/** Шаринг сделки в Telegram — всегда возвращает Promise (для .then после share). */
export function shareTradeInTelegram(trade, shareUrl = DEFAULT_SHARE_URL) {
  const symbol = String(trade?.symbol || trade?.asset || "—").replace(/USDT$/i, "");
  const long = String(trade?.side || "").toUpperCase() === "LONG";
  const side = long ? "LONG" : "SHORT";
  const lev = trade.leverage != null ? `${trade.leverage}×` : "—";
  const pnl = Number(trade?.pnl) || 0;
  const text = `${symbol}/USDT · ${side} ${lev} · PnL ${signed(pnl)} USDT`;
  const url = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`;
  try {
    openTelegramLink(url);
  } catch {
    return Promise.reject(new Error("share"));
  }
  return Promise.resolve();
}