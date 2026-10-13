import { spikePrice } from "../lib/admin";
const NAMES = { BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", BNB: "BNB", XRP: "XRP", DOGE: "Dogecoin", ADA: "Cardano", AVAX: "Avalanche", LINK: "Chainlink", DOT: "Polkadot", TON: "Toncoin", LTC: "Litecoin", SUI: "Sui", APT: "Aptos", NEAR: "NEAR Protocol", SHIB: "Shiba Inu", PEPE: "Pepe", WIF: "dogwifhat", BONK: "Bonk", FLOKI: "Floki", BOME: "Book of Meme", POPCAT: "Popcat", MEW: "cat in a dogs world", TURBO: "Turbo", TRX: "Tron" };
const QUOTES = { BTC: [62180.4, 1.84], ETH: [2455.6, -0.62], SOL: [143.18, 3.21], BNB: [570.2, 0.48], XRP: [0.5342, -1.15], DOGE: [0.10842, 2.06], ADA: [0.3521, -0.84], AVAX: [26.41, 1.12], LINK: [11.24, 0.95], DOT: [4.352, -1.4], TON: [5.214, 2.4], LTC: [66.82, 0.31], SUI: [1.842, 4.7], APT: [8.61, -2.05], NEAR: [4.905, 1.66], SHIB: [0.00001724, 1.9], PEPE: [0.00000941, 5.3], WIF: [1.921, -3.4], BONK: [0.00002052, 6.1], FLOKI: [0.0001318, 2.7], BOME: [0.007132, -4.2], POPCAT: [0.9214, 8.4], MEW: [0.006421, -1.8], TURBO: [0.005812, 3.3], TRX: [0.1523, 1.1] };
function hashString(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function unitPrice(asset, now = Date.now()) {
  if (asset === "USDT" || asset === "USDC") return 1;
  const q = QUOTES[asset]; if (!q) return null;
  const phase = (hashString(asset) % 1000) / 1000; const t = now / 1000;
  const wave = 0.0045 * Math.sin(2 * Math.PI * (t / 97 + phase)) + 0.0025 * Math.sin(2 * Math.PI * (t / 23 + phase * 3));
  return spikePrice(asset, q[0] * (1 + wave), now);
}
export const hasPrice = (asset) => asset === "USDT" || asset === "USDC" || Boolean(QUOTES[asset]);
export const FUTURES_MAJOR = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "DOT", "TON", "LTC", "SUI", "APT", "NEAR", "TRX"];
export const FUTURES_MEME = ["DOGE", "SHIB", "PEPE", "WIF", "BONK", "FLOKI", "BOME", "POPCAT", "MEW", "TURBO"];
const THOUSAND_CONTRACT = new Set(["SHIB", "PEPE", "BONK", "FLOKI"]);
const MAX_LEVERAGE = { BTC: 125, ETH: 100 };
function qtyStep(price) { if (price >= 10000) return 0.001; if (price >= 100) return 0.01; if (price >= 1) return 0.1; if (price >= 0.01) return 1; return 1000; }
export function priceDecimals(p) { if (p >= 1000) return 1; if (p >= 100) return 2; if (p >= 1) return 3; return Math.min(10, Math.max(4, -Math.floor(Math.log10(p)) + 3)); }
export const fmtPrice = (p) => p.toLocaleString("ru-RU", { minimumFractionDigits: priceDecimals(p), maximumFractionDigits: priceDecimals(p) });
export function makePair(base, kind) { const quote = QUOTES[base]; const thousand = kind === "futures" && THOUSAND_CONTRACT.has(base); const mult = thousand ? 1000 : 1; const price = quote[0] * mult; const contractBase = thousand ? `1000${base}` : base; const group = FUTURES_MAJOR.includes(base) ? "major" : "meme"; return { key: `${kind}:${base}`, kind, base, contractBase, mult, symbol: `${contractBase}USDT`, name: NAMES[base], group, price, change: quote[1], step: kind === "spot" ? qtyStep(price) / 100 : qtyStep(price), maxLeverage: kind === "futures" ? MAX_LEVERAGE[base] ?? (group === "meme" ? 50 : 75) : 1 }; }
export function livePair(pair, now = Date.now()) { const p = unitPrice(pair.base, now); return p ? { ...pair, price: p * pair.mult } : pair; }
export const FUTURES_PAIRS = { major: FUTURES_MAJOR.map((b) => makePair(b, "futures")), meme: FUTURES_MEME.map((b) => makePair(b, "futures")) };
export const SPOT_PAIRS = { major: FUTURES_MAJOR.map((b) => makePair(b, "spot")), meme: FUTURES_MEME.map((b) => makePair(b, "spot")) };
function mulberry32(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const TIMEFRAMES = [{ id: "15m", label: "15м", ms: 15 * 60e3, vol: 0.0035 }, { id: "1h", label: "1ч", ms: 60 * 60e3, vol: 0.007 }, { id: "4h", label: "4ч", ms: 4 * 60 * 60e3, vol: 0.014 }, { id: "1d", label: "1Д", ms: 24 * 60 * 60e3, vol: 0.03 }];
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
  const natural = (basePrice(pair.base) || pair.price) * (pair.mult || 1);
  const live = (unitPrice(pair.base) || natural) * (pair.mult || 1);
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
export function demoOrderBook(pair, levels = 6) { const rnd = mulberry32(hashString(`book:${pair.symbol}`)); const tick = pair.price * 0.00015; const asks = []; const bids = []; for (let i = 0; i < levels; i++) { asks.push({ price: pair.price + tick * (i + 1), size: 0.2 + rnd() * 2 }); bids.push({ price: pair.price - tick * (i + 1), size: 0.2 + rnd() * 2 }); } return { asks: asks.reverse(), bids }; }
export const DEMO_AVAILABLE_USDT = 8420.5;
export const CHAINS = { 1: { name: "Ethereum", symbol: "ETH", explorer: "https://etherscan.io/address/" }, 56: { name: "BNB Chain", symbol: "BNB", explorer: "https://bscscan.com/address/" } };
export const chainInfo = (id) => CHAINS[id] ?? { name: `Сеть ${id}`, symbol: "ETH", explorer: null };
