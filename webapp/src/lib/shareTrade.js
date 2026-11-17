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
  const roe = trade?.pnlPct != null ? Number(trade.pnlPct) : trade?.roe != null ? Number(trade.roe) : null;
  const mode = trade?._shareMode || "both";
  let tail = `PnL ${signed(pnl)} USDT`;
  if (mode === "pct" && roe != null && Number.isFinite(roe)) {
    tail = `ROE ${roe > 0 ? "+" : roe < 0 ? "−" : ""}${Math.abs(roe).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`;
  } else if (roe != null && Number.isFinite(roe)) {
    tail += ` · ROE ${roe > 0 ? "+" : roe < 0 ? "−" : ""}${Math.abs(roe).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`;
  }
  const text = `${symbol}/USDT · ${side} ${lev} · ${tail}`;
  const url = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`;
  try {
    openTelegramLink(url);
  } catch {
    return Promise.reject(new Error("share"));
  }
  return Promise.resolve();
}