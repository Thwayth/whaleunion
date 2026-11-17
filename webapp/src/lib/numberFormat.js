/** Единое форматирование чисел (ru-RU). */

const NBSP = "\u00a0";

const nfCache = new Map();

function nfKey(opts) {
  return JSON.stringify(opts);
}

function getFormatter(options) {
  const key = nfKey(options);
  if (!nfCache.has(key)) nfCache.set(key, new Intl.NumberFormat("ru-RU", options));
  return nfCache.get(key);
}

export function decimalsForTick(tickSize) {
  const t = Number(tickSize);
  if (!(t > 0)) return 2;
  if (t >= 1) return 0;
  return Math.min(10, Math.max(0, Math.ceil(-Math.log10(t) - 1e-9)));
}

export function formatPrice(value, tickSize = null) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const d =
    tickSize != null && Number(tickSize) > 0
      ? decimalsForTick(tickSize)
      : n >= 1000
        ? 1
        : n >= 100
          ? 2
          : n >= 1
            ? 3
            : Math.min(10, Math.max(4, -Math.floor(Math.log10(Math.abs(n) || 1)) + 3));
  return getFormatter({ minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
}

export function formatQty(value, stepSize = null) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const d = stepSize != null && Number(stepSize) > 0 ? decimalsForTick(stepSize) : n >= 1 ? 3 : 4;
  return getFormatter({ minimumFractionDigits: 0, maximumFractionDigits: d }).format(n);
}

export function formatCompact(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${getFormatter({ maximumFractionDigits: 2 }).format(n / 1e9)}B`;
  if (abs >= 1e6) return `${getFormatter({ maximumFractionDigits: 2 }).format(n / 1e6)}M`;
  if (abs >= 1e3) return `${getFormatter({ maximumFractionDigits: 2 }).format(n / 1e3)}K`;
  return getFormatter({ maximumFractionDigits: 2 }).format(n);
}

export function formatPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toFixed(2).replace(".", ",")}%`;
}

export function formatUsd(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return getFormatter({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}

/** Число + неразрывный пробел + валюта (например «12 345,67 USDT»). */
export function withCurrency(numStr, currency = "USDT") {
  if (!numStr || numStr === "—") return "—";
  return `${numStr}${NBSP}${currency}`;
}

export function formatUsdt(value, currency = "USDT") {
  return withCurrency(formatUsd(value), currency);
}
