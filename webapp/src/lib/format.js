// Форматирование чисел и дат для интерфейса.

import { formatCompact, formatPercent, formatUsd, formatUsdt, withCurrency } from "./numberFormat.js";

export { formatCompact, formatPercent, formatPrice, formatQty, formatUsd, formatUsdt, withCurrency } from "./numberFormat.js";

/** 12345.6 -> "12 345,60 USDT" */
export const money = (v) => formatUsdt(v);

/** PNL со знаком: "+124,50" / "−32,10" (настоящий минус, а не дефис). */
export const signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + formatUsd(Math.abs(v));

/** PnL со знаком и валютой. */
export const signedMoney = (v) => withCurrency(signed(v), "USDT");

/** Процент со знаком. */
export const pct = (v) => formatPercent(v);

/** Цвет текста по знаку. */
export const tone = (v) => (v > 0 ? "text-up" : v < 0 ? "text-down" : "text-slate-400");

/** "Сегодня, 14:32" / "Вчера, 09:10" / "6 окт, 18:05" */
/** «1 сделка», «3 сделки», «21 сделка», «5 сделок». */
export function tradesCount(n) {
  const m10 = n % 10;
  const m100 = n % 100;
  const word = m10 === 1 && m100 !== 11 ? "сделка" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "сделки" : "сделок";
  return `${n} ${word}`;
}

export function tradeTime(date) {
  const d = new Date(date);
  const now = new Date();
  const time = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  const startOfDay = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (diffDays === 0) return `Сегодня, ${time}`;
  if (diffDays === 1) return `Вчера, ${time}`;
  const day = d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
  return `${day}, ${time}`;
}

/** Длительность для линейки графика: «15 мин», «1 ч 30 мин», «2 д 4 ч». */
export function chartSpanDuration(totalSec) {
  const sec = Math.max(0, Math.round(totalSec));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const parts = [];
  if (d > 0) parts.push(`${d} д`);
  if (h > 0) parts.push(`${h} ч`);
  if (m > 0 || parts.length === 0) parts.push(`${m} мин`);
  return parts.join(" ");
}

/** Секунды -> "04:12" или "1:04:12" */
export function duration(totalSec) {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
