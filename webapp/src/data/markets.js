import { spikePrice } from "../lib/admin";
import { formatPrice as formatPriceUnified } from "../lib/numberFormat.js";

const NAMES = {
  BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", BNB: "BNB", XRP: "XRP",
  DOGE: "Dogecoin", ADA: "Cardano", AVAX: "Avalanche", LINK: "Chainlink", DOT: "Polkadot",
  TON: "Toncoin", LTC: "Litecoin", SUI: "Sui", APT: "Aptos", NEAR: "NEAR Protocol",
  SHIB: "Shiba Inu", PEPE: "Pepe", WIF: "dogwifhat", BONK: "Bonk", FLOKI: "Floki",
  BOME: "Book of Meme", POPCAT: "Popcat", MEW: "cat in a dogs world", TURBO: "Turbo",
  TRX: "Tron", WLD: "Worldcoin", TAO: "Bittensor", XLM: "Stellar", INJ: "Injective",
  ATOM: "Cosmos", FIL: "Filecoin", ICP: "Internet Computer", UNI: "Uniswap", AAVE: "Aave",
  OP: "Optimism", ARB: "Arbitrum", SEI: "Sei", TIA: "Celestia", ENA: "Ethena",
  PENDLE: "Pendle", JUP: "Jupiter", W: "Wormhole", ONDO: "Ondo", FET: "Fetch.ai",
  RENDER: "Render", GRT: "The Graph", IMX: "Immutable", STX: "Stacks", RUNE: "THORChain",
  TRUMP: "Official Trump", PENGU: "Pudgy Penguins", FARTCOIN: "Fartcoin", MOODENG: "Moo Deng",
  GOAT: "Goatseus Maximus", PNUT: "Peanut the Squirrel", ACT: "Act I", NEIRO: "Neiro",
  DOGS: "Dogs", NOT: "Notcoin", HMSTR: "Hamster Kombat", CATI: "Catizen",
  BABYDOGE: "Baby Doge", ELON: "Dogelon Mars", SAMO: "Samoyedcoin", MYRO: "Myro",
  SLERF: "Slerf", BILLY: "Billy", MICHI: "Michi", MOTHER: "Mother Iggy",
  DADDY: "Daddy Tate", TREMP: "Doland Tremp", BODEN: "Jeo Boden", MAGA: "MAGA",
  PEIPEI: "PeiPei", ANDY: "Andy", BRETT: "Brett", TOSHI: "Toshi",
  DEGEN: "Degen", HIGHER: "Higher", MOCHI: "Mochi", PONKE: "Ponke",
  GIGA: "Giga", RETARDIO: "Retardio", LOCKIN: "Lockin", LMEOW: "Lmeow",
  SCF: "Smoking Chicken Fish", FWOG: "Fwog", MANEKI: "Maneki", WEN: "Wen",
  SILLY: "Silly Dragon", ANALOS: "Analos", NUB: "Nubcat", POPDOG: "Popdog",
  CAT: "Simon's Cat", DOG: "Dog", PUPS: "PUPS", RATS: "Rats",
  SNEK: "Snek", KISHU: "Kishu Inu", HOGE: "Hoge Finance", LEASH: "Doge Killer",
  BONE: "Bone ShibaSwap", AKITA: "Akita Inu", HOKK: "Hokkaidu Inu", KLEE: "KleeKai",
  SHIBDOGE: "ShibaDoge", DOBO: "DogeBonk", FLOKI2: "Floki 2.0", PEPE2: "Pepe 2.0",
  WOJAK: "Wojak", CHAD: "Chad", BASED: "Based", MEME: "Memecoin",
  NPC: "Non-Playable Coin", SPX: "SPX6900", USELESS: "Useless Coin", APEPE: "Ape and Pepe",
  TIBBIR: "Ribbita", BILL: "Billions", GENIUS: "Genius", REDO: "Resistance Dog",
  PORK: "PepeFork", TBB: "The Bitcoin Bull", LOFI: "Lofi", KEKIUS: "Kekius Maximus",
  APU: "Apu Apustaja", BOBO: "Bobo", DOGINME: "doginme", ANON: "Hey Anon",
  GBACK: "Giveback", ASTEROID: "Asteroid Shiba", PEPPER: "Pepper", WAAC: "Wrapped AyeAyeCoin",
  DOWGE: "Dowge", BAN: "Ban", COQ: "Coq Inu", MYRIA: "Myria",
  PEPECOIN: "Pepecoin", DOGECOIN2: "Dogecoin 2", SHIBA2: "Shiba 2", FLOKICEO: "Floki CEO",
  PEPEAI: "Pepe AI", DOGEAI: "Doge AI", CATCOIN: "Catcoin", DOGCOIN: "Dogcoin",
  MOON: "Moon", SAFE: "SafeMoon", SAFEMOON: "SafeMoon Classic", BABYSHIB: "Baby Shiba",
  KISHU2: "Kishu 2", HOGE2: "Hoge 2", LEASH2: "Leash 2", BONE2: "Bone 2",
  AKITA2: "Akita 2", HOKK2: "Hokk 2", KLEE2: "Klee 2", SHIBDOGE2: "ShibaDoge 2",
  DOBO2: "DogeBonk 2", WOJAK2: "Wojak 2", CHAD2: "Chad 2", BASED2: "Based 2",
  NPC2: "NPC 2", SPX2: "SPX 2", USELESS2: "Useless 2", APEPE2: "ApePe 2",
  TIBBIR2: "Tibbir 2", BILL2: "Bill 2", GENIUS2: "Genius 2", REDO2: "Redo 2",
  PORK2: "Pork 2", TBB2: "TBB 2", LOFI2: "Lofi 2", KEKIUS2: "Kekius 2",
  APU2: "Apu 2", BOBO2: "Bobo 2", DOGINME2: "doginme 2", ANON2: "Anon 2",
  GBACK2: "Gback 2", ASTEROID2: "Asteroid 2", PEPPER2: "Pepper 2", WAAC2: "WAAC 2",
  DOWGE2: "Dowge 2", BAN2: "Ban 2", COQ2: "Coq 2", MYRIA2: "Myria 2",
  PEPECOIN2: "Pepecoin 2", DOGECOIN22: "Doge 2", SHIBA22: "Shiba 2b", FLOKICEO2: "FlokiCEO 2",
  PEPEAI2: "PepeAI 2", DOGEAI2: "DogeAI 2", CATCOIN2: "Catcoin 2", DOGCOIN2: "Dogcoin 2",
  MOON2: "Moon 2", SAFE2: "Safe 2", SAFEMOON2: "SafeMoon 2", BABYSHIB2: "BabyShib 2",
  KISHU22: "Kishu 2b", HOGE22: "Hoge 2b", LEASH22: "Leash 2b", BONE22: "Bone 2b",
  AKITA22: "Akita 2b", HOKK22: "Hokk 2b", KLEE22: "Klee 2b", SHIBDOGE22: "ShibaDoge 2b",
  DOBO22: "DogeBonk 2b", WOJAK22: "Wojak 2b", CHAD22: "Chad 2b", BASED22: "Based 2b",
  NPC22: "NPC 2b", SPX22: "SPX 2b", USELESS22: "Useless 2b", APEPE22: "ApePe 2b",
  TIBBIR22: "Tibbir 2b", BILL22: "Bill 2b", GENIUS22: "Genius 2b", REDO22: "Redo 2b",
  PORK22: "Pork 2b", TBB22: "TBB 2b", LOFI22: "Lofi 2b", KEKIUS22: "Kekius 2b",
  APU22: "Apu 2b", BOBO22: "Bobo 2b", DOGINME22: "doginme 2b", ANON22: "Anon 2b",
  GBACK22: "Gback 2b", ASTEROID22: "Asteroid 2b", PEPPER22: "Pepper 2b", WAAC22: "WAAC 2b",
  DOWGE22: "Dowge 2b", BAN22: "Ban 2b", COQ22: "Coq 2b", MYRIA22: "Myria 2b",
};

// Цены-заглушки для мемов (реальные будут с фида)
const memePrice = (seed) => {
  const r = (seed * 9301 + 49297) % 233280 / 233280;
  return r < 0.3 ? 0.000001 + r * 0.00001 : r < 0.7 ? 0.001 + r * 0.1 : 0.1 + r * 2;
};

const QUOTES = {
  BTC: [83500, 0.16], ETH: [2510, -1.8], SOL: [107, -3.9], BNB: [740, -1.3],
  XRP: [1.36, -2.9], DOGE: [0.084, -3.7], ADA: [0.235, -6.3], AVAX: [10.4, -6.0],
  LINK: [12.9, -3.0], DOT: [1.18, -6.2], TON: [1.39, -4.7], LTC: [62, -5.3],
  SUI: [1.07, -4.5], APT: [8.2, -2.1], NEAR: [5.2, -10.4], SHIB: [0.0000051, -4.8],
  PEPE: [0.0000062, 2.1], WIF: [1.42, -3.2], BONK: [0.000012, 1.4], FLOKI: [0.000026, -5.0],
  BOME: [0.0042, -2.8], POPCAT: [0.68, 4.2], MEW: [0.0038, -1.5], TURBO: [0.0034, 2.1],
  TRX: [0.33, -0.6], WLD: [0.51, -2.4], TAO: [280, -1.8], XLM: [0.19, -4.5],
  INJ: [8.0, -3.1], ATOM: [1.83, -1.6], FIL: [1.17, -6.0], ICP: [3.17, -9.3],
  UNI: [7.4, -2.7], AAVE: [145, -1.2], OP: [1.42, -3.8], ARB: [0.52, -4.1],
  SEI: [0.28, -5.2], TIA: [4.1, -3.5], ENA: [0.21, -2.8], PENDLE: [3.6, -1.9],
  JUP: [0.72, -2.1], W: [0.18, -4.4], ONDO: [0.47, -3.2], FET: [1.05, -2.6],
  RENDER: [4.8, -1.7], GRT: [0.14, -5.1], IMX: [1.12, -2.9], STX: [1.45, -3.4],
  RUNE: [3.8, -2.2],
};

// Добавляем цены для всех мемов
Object.keys(NAMES).forEach((k, i) => {
  if (!QUOTES[k]) QUOTES[k] = [memePrice(i + 1), (i % 7 - 3) * 0.8];
});

const MAX_LEVERAGE = {
  BTC: 500, ETH: 500,
  SOL: 300, XRP: 300, DOGE: 300, ADA: 300, SUI: 300, WLD: 300,
  PEPE: 300, LINK: 300, TAO: 300, XLM: 300, DOT: 300, INJ: 300, SHIB: 300,
  BNB: 200, AVAX: 200, TON: 200, LTC: 200, TRX: 200, ATOM: 200,
  APT: 150, NEAR: 150, FIL: 150, ICP: 150, UNI: 150, OP: 150, ARB: 150,
  SEI: 100, TIA: 100, ENA: 100, PENDLE: 100, JUP: 100, W: 100, ONDO: 100,
  FET: 100, RENDER: 100, GRT: 100, IMX: 100, STX: 100, RUNE: 100,
  WIF: 100, BONK: 100, FLOKI: 100, BOME: 75, POPCAT: 75, MEW: 75, TURBO: 75,
  TRUMP: 50, PENGU: 125, FARTCOIN: 100, MOODENG: 50,
};

function hashString(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

export function unitPrice(asset, now = Date.now()) {
  if (asset === "USDT" || asset === "USDC") return 1;
  const q = QUOTES[asset]; if (!q) return null;
  const phase = (hashString(asset) % 1000) / 1000; const t = now / 1000;
  const wave = 0.0045 * Math.sin(2 * Math.PI * (t / 97 + phase)) + 0.0025 * Math.sin(2 * Math.PI * (t / 23 + phase * 3));
  return spikePrice(asset, q[0] * (1 + wave), now);
}

export const hasPrice = (asset) => asset === "USDT" || asset === "USDC" || Boolean(QUOTES[asset]);

export const FUTURES_MAJOR = [
  "BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "DOT",
  "TON", "LTC", "SUI", "APT", "NEAR", "TRX", "WLD", "TAO", "XLM", "INJ",
  "ATOM", "FIL", "ICP", "UNI", "AAVE", "OP", "ARB", "SEI", "TIA", "ENA",
  "PENDLE", "JUP", "W", "ONDO", "FET", "RENDER", "GRT", "IMX", "STX", "RUNE",
];

export const FUTURES_MEME = Object.keys(NAMES).filter((k) => !FUTURES_MAJOR.includes(k) || ["DOGE", "SHIB", "PEPE"].includes(k));

/** Пары, доступные торговому боту (whitelist, без мусора MEXC). */
export const BOT_CURATED_MEMES = [
  "SHIB", "PEPE", "WIF", "BONK", "FLOKI", "BOME", "POPCAT", "MEW", "TURBO",
  "TRUMP", "PENGU", "FARTCOIN", "MOODENG", "GOAT", "PNUT", "NOT", "DOGS", "NEIRO",
  "BABYDOGE", "MYRO", "BRETT", "MEME", "ORDI", "CATI", "HMSTR", "ACT", "ELON",
  "SAMO", "WEN", "TOSHI", "DEGEN", "PONKE", "GIGA", "FWOG",
];
export const BOT_POOL_BASES = new Set([...FUTURES_MAJOR, ...BOT_CURATED_MEMES]);

const THOUSAND_CONTRACT = new Set(["SHIB", "PEPE", "BONK", "FLOKI", "BABYDOGE"]);

function qtyStep(price) {
  if (price >= 10000) return 0.001;
  if (price >= 100) return 0.01;
  if (price >= 1) return 0.1;
  if (price >= 0.01) return 1;
  return 1000;
}

/** Шаг цены (USDT) для оси и котировок — не путать с qty step. */
export function priceTick(price) {
  const p = Number(price);
  if (!(p > 0)) return 0.01;
  if (p >= 10000) return 0.1;
  if (p >= 100) return 0.01;
  if (p >= 1) return 0.001;
  if (p >= 0.01) return 0.0001;
  return 0.0000001;
}

export function priceDecimals(p) {
  if (p >= 1000) return 1;
  if (p >= 100) return 2;
  if (p >= 1) return 3;
  return Math.min(10, Math.max(4, -Math.floor(Math.log10(p)) + 3));
}

export const fmtPrice = (p, tick = null) => formatPriceUnified(p, tick);

export function makePair(base, kind) {
  const quote = QUOTES[base] || [0.001, 0];
  const thousand = kind === "futures" && THOUSAND_CONTRACT.has(base);
  const mult = thousand ? 1000 : 1;
  const price = quote[0] * mult;
  const contractBase = thousand ? `1000${base}` : base;
  const group = FUTURES_MAJOR.includes(base) && !["DOGE", "SHIB", "PEPE"].includes(base) ? "major" : "meme";
  return {
    key: `${kind}:${base}`, kind, base, contractBase, mult,
    symbol: `${contractBase}USDT`, name: NAMES[base] || base, group,
    price, change: quote[1],
    priceTick: priceTick(price),
    step: kind === "spot" ? qtyStep(price) / 100 : qtyStep(price),
    maxLeverage: kind === "futures" ? (MAX_LEVERAGE[base] ?? 50) : 1,
  };
}

export function livePair(pair, now = Date.now()) {
  if (!pair) return null;
  if (pair.fromMexc) {
    const px = pair.price;
    return px > 0 ? { ...pair, priceTick: pair.priceTick ?? priceTick(px) } : pair;
  }
  const p = unitPrice(pair.base, now);
  if (!p) return pair;
  const price = p * pair.mult;
  return { ...pair, price, priceTick: priceTick(price) };
}

export const FUTURES_PAIRS = {
  major: FUTURES_MAJOR.map((b) => makePair(b, "futures")),
  meme: FUTURES_MEME.map((b) => makePair(b, "futures")),
};

export const SPOT_PAIRS = {
  major: FUTURES_MAJOR.map((b) => makePair(b, "spot")),
  meme: FUTURES_MEME.map((b) => makePair(b, "spot")),
};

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
  { id: "1m", label: "1м", ms: 60e3, vol: 0.0018 },
  { id: "3m", label: "3м", ms: 3 * 60e3, vol: 0.002 },
  { id: "5m", label: "5м", ms: 5 * 60e3, vol: 0.0025 },
  { id: "15m", label: "15м", ms: 15 * 60e3, vol: 0.0035 },
  { id: "30m", label: "30м", ms: 30 * 60e3, vol: 0.0045 },
  { id: "1h", label: "1ч", ms: 60 * 60e3, vol: 0.007 },
  { id: "2h", label: "2ч", ms: 2 * 60 * 60e3, vol: 0.009 },
  { id: "4h", label: "4ч", ms: 4 * 60 * 60e3, vol: 0.014 },
  { id: "6h", label: "6ч", ms: 6 * 60 * 60e3, vol: 0.016 },
  { id: "12h", label: "12ч", ms: 12 * 60 * 60e3, vol: 0.022 },
  { id: "1d", label: "1Д", ms: 24 * 60 * 60e3, vol: 0.03 },
  { id: "1w", label: "1Н", ms: 7 * 24 * 60 * 60e3, vol: 0.05 },
];

export const TIMEFRAMES_MAIN = ["1m", "5m", "15m", "1h", "4h", "1d"];
export const TIMEFRAMES_EXTRA = ["3m", "30m", "2h", "6h", "12h", "1w"];

export function basePrice(asset, now = Date.now()) {
  if (asset === "USDT" || asset === "USDC") return 1;
  const q = QUOTES[asset]; if (!q) return null;
  const phase = (hashString(asset) % 1000) / 1000; const t = now / 1000;
  const wave = 0.0045 * Math.sin(2 * Math.PI * (t / 97 + phase)) + 0.0025 * Math.sin(2 * Math.PI * (t / 23 + phase * 3));
  return q[0] * (1 + wave);
}

export function demoCandles(pair, tfId, count = 64) {
  const tf = TIMEFRAMES.find((t) => t.id === tfId) ?? TIMEFRAMES[1];
  const rnd = mulberry32(hashString(`${pair.symbol}:${tf.id}`));
  const vol = tf.vol * (pair.group === "meme" ? 1.8 : 1);
  const closes = [1];
  for (let i = 1; i < count; i++) closes.push(closes[i - 1] * (1 + (rnd() - 0.48) * vol * 2));
  const now = Math.floor(Date.now() / tf.ms) * tf.ms;
  const natural = (pair.fromMexc ? pair.price : (basePrice(pair.base) || pair.price)) * (pair.mult || 1);
  const live = pair.fromMexc
    ? pair.price
    : (unitPrice(pair.base) || natural) * (pair.mult || 1);
  const scale = natural / closes[closes.length - 1];
  const candles = [];
  let prevClose = closes[0] * scale;
  for (let i = 0; i < count; i++) {
    const c = closes[i] * scale;
    const o = prevClose;
    candles.push({ t: now - (count - 1 - i) * tf.ms, o, h: Math.max(o, c) * (1 + rnd() * vol * 0.7), l: Math.min(o, c) * (1 - rnd() * vol * 0.7), c, v: 0.4 + rnd() });
    prevClose = c;
  }
  if (Math.abs(live - natural) / natural > 0.004 && live > 0) {
    const last = candles[candles.length - 1];
    const floor = Math.min(last.o, last.c) * 0.985;
    last.c = live;
    last.h = Math.max(last.h, last.o, live);
    last.l = Math.max(floor, Math.min(last.l, last.o, live));
  }
  return candles;
}

export function demoOrderBook(pair, levels = 6) {
  const rnd = mulberry32(hashString(`book:${pair.symbol}`));
  const tick = pair.price * 0.00015;
  const asks = []; const bids = [];
  for (let i = 0; i < levels; i++) {
    asks.push({ price: pair.price + tick * (i + 1), size: 0.2 + rnd() * 2 });
    bids.push({ price: pair.price - tick * (i + 1), size: 0.2 + rnd() * 2 });
  }
  return { asks: asks.reverse(), bids };
}

export const DEMO_AVAILABLE_USDT = 8420.5;
export const CHAINS = { 1: { name: "Ethereum", symbol: "ETH", explorer: "https://etherscan.io/address/" }, 56: { name: "BNB Chain", symbol: "BNB", explorer: "https://bscscan.com/address/" } };
export const chainInfo = (id) => CHAINS[id] ?? { name: `Сеть ${id}`, symbol: "ETH", explorer: null };
