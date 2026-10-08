// Рыночные данные терминала.
//
// ВАЖНО: всё в этом файле — ДЕМО. Цены, свечи и стакан сгенерированы, чтобы показать
// интерфейс. На следующем шаге они заменятся данными подключённой биржи
// (публичные котировки + список инструментов, в т.ч. проверка наличия мем-пар).
// В интерфейсе такие данные всегда помечены бейджем «Демо-цены».

// ---------- Справочник тикеров ----------

const NAMES = {
  BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", BNB: "BNB", XRP: "XRP", DOGE: "Dogecoin",
  ADA: "Cardano", AVAX: "Avalanche", LINK: "Chainlink", DOT: "Polkadot", TON: "Toncoin",
  LTC: "Litecoin", SUI: "Sui", APT: "Aptos", NEAR: "NEAR Protocol",
  SHIB: "Shiba Inu", PEPE: "Pepe", WIF: "dogwifhat", BONK: "Bonk", FLOKI: "Floki",
  BOME: "Book of Meme", POPCAT: "Popcat", MEW: "cat in a dogs world", TURBO: "Turbo",
};

// Демо-цены за 1 монету (USDT) и изменение за 24 ч, %
const DEMO_QUOTES = {
  BTC: [62180.4, 1.84], ETH: [2455.6, -0.62], SOL: [143.18, 3.21], BNB: [570.2, 0.48],
  XRP: [0.5342, -1.15], DOGE: [0.10842, 2.06], ADA: [0.3521, -0.84], AVAX: [26.41, 1.12],
  LINK: [11.24, 0.95], DOT: [4.352, -1.4], TON: [5.214, 2.4], LTC: [66.82, 0.31],
  SUI: [1.842, 4.7], APT: [8.61, -2.05], NEAR: [4.905, 1.66],
  SHIB: [0.00001724, 1.9], PEPE: [0.00000941, 5.3], WIF: [1.921, -3.4], BONK: [0.00002052, 6.1],
  FLOKI: [0.0001318, 2.7], BOME: [0.007132, -4.2], POPCAT: [0.9214, 8.4], MEW: [0.006421, -1.8],
  TURBO: [0.005812, 3.3],
};

/**
 * Демо-цена 1 единицы актива в USDT в момент `now` — ЕДИНЫЙ источник для графика,
 * стакана, торговых форм и Paper-портфеля. Стейблкоины = 1. Нет цены — null.
 *
 * Небольшая детерминированная «жизнь» рынка (±~0,7 %, без сети и WebSocket):
 * сумма двух синусоид со своей фазой для каждой монеты. Одинаковая в любом месте
 * приложения для одного и того же `now`, поэтому цены на экранах не расходятся.
 */
export function unitPrice(asset, now = Date.now()) {
  if (asset === "USDT" || asset === "USDC") return 1;
  const q = DEMO_QUOTES[asset];
  if (!q) return null;
  const phase = (hashString(asset) % 1000) / 1000;
  const t = now / 1000;
  const wave = 0.0045 * Math.sin(2 * Math.PI * (t / 97 + phase)) + 0.0025 * Math.sin(2 * Math.PI * (t / 23 + phase * 3));
  return q[0] * (1 + wave);
}

/** Есть ли демо-цена у актива. */
export const hasPrice = (asset) => asset === "USDT" || asset === "USDC" || Boolean(DEMO_QUOTES[asset]);

export const FUTURES_MAJOR = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "DOT", "TON", "LTC", "SUI", "APT", "NEAR"];
export const FUTURES_MEME = ["DOGE", "SHIB", "PEPE", "WIF", "BONK", "FLOKI", "BOME", "POPCAT", "MEW", "TURBO"];

// Монеты с очень маленькой ценой торгуются на фьючерсах контрактом на 1000 монет
// (например, 1000PEPEUSDT). Точное имя контракта возьмём из списка инструментов биржи.
const THOUSAND_CONTRACT = new Set(["SHIB", "PEPE", "BONK", "FLOKI"]);

const MAX_LEVERAGE = { BTC: 125, ETH: 100 };

/** Шаг количества по цене единицы. */
function qtyStep(price) {
  if (price >= 10000) return 0.001;
  if (price >= 100) return 0.01;
  if (price >= 1) return 0.1;
  if (price >= 0.01) return 1;
  return 1000;
}

/** Сколько знаков после запятой показывать у цены. */
export function priceDecimals(p) {
  if (p >= 1000) return 1;
  if (p >= 100) return 2;
  if (p >= 1) return 3;
  return Math.min(10, Math.max(4, -Math.floor(Math.log10(p)) + 3));
}

export const fmtPrice = (p) =>
  p.toLocaleString("ru-RU", { minimumFractionDigits: priceDecimals(p), maximumFractionDigits: priceDecimals(p) });

/** Собрать описание пары. kind: futures | spot */
export function makePair(base, kind) {
  const [unitPrice, change] = DEMO_QUOTES[base];
  const thousand = kind === "futures" && THOUSAND_CONTRACT.has(base);
  const mult = thousand ? 1000 : 1;
  const price = unitPrice * mult; // цена контракта
  const contractBase = thousand ? `1000${base}` : base;
  const group = FUTURES_MAJOR.includes(base) ? "major" : "meme";
  return {
    key: `${kind}:${base}`,
    kind,
    base, // тикер монеты
    contractBase, // как называется база контракта (1000PEPE)
    mult, // сколько монет в одном контракте (1 или 1000)
    symbol: `${contractBase}USDT`,
    name: NAMES[base],
    group,
    price,
    change,
    // На споте шаг количества мельче (как у бирж: BTC — 0,00001)
    step: kind === "spot" ? qtyStep(price) / 100 : qtyStep(price),
    maxLeverage: kind === "futures" ? MAX_LEVERAGE[base] ?? (group === "meme" ? 50 : 75) : 1,
  };
}

/** Пара с ценой на момент `now` (единый источник цен). */
export function livePair(pair, now = Date.now()) {
  const p = unitPrice(pair.base, now);
  return p ? { ...pair, price: p * pair.mult } : pair;
}

export const FUTURES_PAIRS = {
  major: FUTURES_MAJOR.map((b) => makePair(b, "futures")),
  meme: FUTURES_MEME.map((b) => makePair(b, "futures")),
};

// Спот: те же тикеры, без плеча и без «1000»-контрактов
export const SPOT_PAIRS = {
  major: FUTURES_MAJOR.map((b) => makePair(b, "spot")),
  meme: FUTURES_MEME.map((b) => makePair(b, "spot")),
};

// ---------- Демо-генераторы (детерминированные, чтобы график не «прыгал») ----------

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TIMEFRAMES = [
  { id: "15m", label: "15м", ms: 15 * 60e3, vol: 0.0035 },
  { id: "1h", label: "1ч", ms: 60 * 60e3, vol: 0.007 },
  { id: "4h", label: "4ч", ms: 4 * 60 * 60e3, vol: 0.014 },
  { id: "1d", label: "1Д", ms: 24 * 60 * 60e3, vol: 0.03 },
];

/**
 * Демо-свечи: случайное блуждание, последняя свеча закрывается по текущей цене пары.
 * Возвращает [{ t, o, h, l, c, v }]
 */
export function demoCandles(pair, tfId, count = 64) {
  const tf = TIMEFRAMES.find((t) => t.id === tfId) ?? TIMEFRAMES[1];
  const rnd = mulberry32(hashString(`${pair.symbol}:${tf.id}`));
  const memeBoost = pair.group === "meme" ? 1.8 : 1;
  const vol = tf.vol * memeBoost;

  // Строим относительную траекторию закрытий
  const closes = [1];
  for (let i = 1; i < count; i++) {
    const drift = (rnd() - 0.48) * vol * 2;
    closes.push(closes[i - 1] * (1 + drift));
  }
  const scale = pair.price / closes[closes.length - 1];

  const now = Math.floor(Date.now() / tf.ms) * tf.ms;
  const candles = [];
  let prevClose = closes[0] * scale * (1 - (rnd() - 0.5) * vol);
  for (let i = 0; i < count; i++) {
    const c = closes[i] * scale;
    const o = prevClose;
    const h = Math.max(o, c) * (1 + rnd() * vol * 0.7);
    const l = Math.min(o, c) * (1 - rnd() * vol * 0.7);
    const v = (0.4 + rnd()) * (1 + Math.abs(c - o) / (o * vol));
    candles.push({ t: now - (count - 1 - i) * tf.ms, o, h, l, c, v });
    prevClose = c;
  }
  return candles;
}

/** Демо-стакан: 6 уровней продаж и покупок вокруг цены. */
export function demoOrderBook(pair, levels = 6) {
  const rnd = mulberry32(hashString(`book:${pair.symbol}`));
  const tick = pair.price * 0.00015;
  const asks = [];
  const bids = [];
  for (let i = 0; i < levels; i++) {
    asks.push({ price: pair.price + tick * (i + 1), size: (0.2 + rnd() * 2.8) * (1 + i * 0.35) });
    bids.push({ price: pair.price - tick * (i + 1), size: (0.2 + rnd() * 2.8) * (1 + i * 0.35) });
  }
  return { asks: asks.reverse(), bids };
}

// ---------- Прочее ----------

// Демо-баланс фьючерсного кошелька (используется для % от доступного)
export const DEMO_AVAILABLE_USDT = 8420.5;

// Сети для кошелька: нативная монета и публичный обозреватель
export const CHAINS = {
  1: { name: "Ethereum", symbol: "ETH", explorer: "https://etherscan.io/address/" },
  56: { name: "BNB Chain", symbol: "BNB", explorer: "https://bscscan.com/address/" },
  137: { name: "Polygon", symbol: "POL", explorer: "https://polygonscan.com/address/" },
  42161: { name: "Arbitrum One", symbol: "ETH", explorer: "https://arbiscan.io/address/" },
  8453: { name: "Base", symbol: "ETH", explorer: "https://basescan.org/address/" },
};

export const chainInfo = (id) => CHAINS[id] ?? { name: `Сеть ${id}`, symbol: "ETH", explorer: null };
