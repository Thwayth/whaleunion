/**
 * Логотипы монет по тикеру. Источники по очереди: Binance static → CoinCap.
 * Если ни один не ответил — компонент показывает текстовый бейдж.
 * Результат (какой URL сработал / «нет лого») кэшируется на сессию, чтобы не дёргать CDN повторно.
 */

const SOURCES = [
  (s) => `https://bin.bnbstatic.com/static/assets/logos/${s.toUpperCase()}.png`,
  (s) => `https://assets.coincap.io/assets/icons/${s.toLowerCase()}@2x.png`,
];

/** Тикеры, у которых лого в CDN лежит под другим именем. */
const ALIAS = { "1000PEPE": "PEPE", "1000SHIB": "SHIB", "1000BONK": "BONK", "1000FLOKI": "FLOKI" };

// symbol -> index источника, который сработал; -1 — ничего не нашли
const resolved = new Map();

export function normalizeLogoSymbol(symbol) {
  let s = String(symbol || "").toUpperCase().trim();
  if (ALIAS[s]) return ALIAS[s];
  if (s.startsWith("1000") && s.length > 4) s = s.slice(4);
  return s;
}

export function logoCandidates(symbol) {
  const s = normalizeLogoSymbol(symbol);
  if (!s) return [];
  return SOURCES.map((fn) => fn(s));
}

export function logoStartIndex(symbol) {
  const i = resolved.get(normalizeLogoSymbol(symbol));
  return i == null ? 0 : i;
}

export function rememberLogoResult(symbol, index) {
  resolved.set(normalizeLogoSymbol(symbol), index);
}
