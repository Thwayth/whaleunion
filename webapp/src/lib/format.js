// Форматирование чисел и дат для интерфейса.

const nf = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 12345.6 -> "12 345,60" */
export const money = (v) => nf.format(v);

/** PNL со знаком: "+124,50" / "−32,10" (настоящий минус, а не дефис). */
export const signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + nf.format(Math.abs(v));

/** Процент со знаком. */
export const pct = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%";

/** Цвет текста по знаку. */
export const tone = (v) => (v > 0 ? "text-up" : v < 0 ? "text-down" : "text-slate-400");

/** "Сегодня, 14:32" / "Вчера, 09:10" / "6 окт, 18:05" */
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

/** Секунды -> "04:12" или "1:04:12" */
export function duration(totalSec) {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
