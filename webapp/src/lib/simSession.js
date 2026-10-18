const LEVERAGES = [5, 10, 20, 25];
const SESSION_KEY = "wu-bot-session";
const SETUP_SOURCE = "Котировки WhaleUnion · 24ч";
const SEC_LABEL = "\u0441"; // кириллическая «с»
import { FUTURES_PAIRS } from "../data/markets";
import { fetchBotSetups } from "./botApi";

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

export function formatDuration(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}ч ${String(m).padStart(2, "0")}м`;
  return `${m}м ${String(s).padStart(2, "0")}${SEC_LABEL}`;
}

function isAllowedBase(base) {
  const b = String(base || "").toUpperCase();
  if (!b || b.length > 14) return false;
  if (/STOCK|SHARE|ETF|NASDAQ|AMEX|INDEX|BOND/.test(b)) return false;
  return /^[A-Z][A-Z0-9]{1,14}$/.test(b);
}

function normalizeMarketRow(p, kind) {
  const base = p.contractBase?.replace(/^1000/, "") || p.base || "";
  if (!isAllowedBase(base)) return null;
  const price = Number(p.price);
  const change = Number(p.change);
  const quoteVolume = Number(p.quoteVolume ?? p.volume ?? 0);
  if (!price || !quoteVolume) return null;
  const symbol = p.symbol || `${p.contractBase || base}USDT`;
  return { symbol, price, change, quoteVolume, kind };
}

function fallbackPool() {
  const memeKeys = new Set((FUTURES_PAIRS.meme || []).map((p) => p.key));
  return [...(FUTURES_PAIRS.major || []), ...(FUTURES_PAIRS.meme || [])]
    .map((p) =>
      normalizeMarketRow(
        {
          symbol: p.symbol,
          base: p.base,
          contractBase: p.contractBase,
          price: p.price,
          change: p.change,
          quoteVolume: 50_000_000,
          key: p.key,
        },
        memeKeys.has(p.key) ? "мем" : "фундамент",
      ),
    )
    .filter(Boolean);
}

function buildLocalSetups(balance) {
  const pool = fallbackPool();
  if (!pool.length) return [];

  const count = 3 + Math.floor(Math.random() * 3);
  const setups = [];
  const free = Math.max(0, Number(balance) || 0);
  const scratch = [...pool];
  while (setups.length < count && scratch.length) {
    const row = scratch.splice(Math.floor(Math.random() * scratch.length), 1)[0];
    const side = row.change >= 0 ? "SHORT" : "LONG";
    const leverage = pick(LEVERAGES);
    const minutes = 20 + Math.floor(Math.random() * 40);
    const frac = 0.02 + Math.random() * 0.06;
    let margin = round2(Math.min(Math.max(free * frac, 5), free * 0.1 || 25));
    if (free > 0 && margin > free) margin = round2(Math.max(5, Math.min(free, margin)));
    if (free > 0 && margin < 5) continue;
    if (free <= 0) margin = 5;
    const tpPct = round2(0.2 + Math.random() * 0.3);
    const slPct = round2(tpPct * 0.6);
    setups.push({
      id: `${row.symbol}-${Date.now()}-${setups.length}`,
      symbol: row.symbol,
      kind: row.kind,
      price: row.price,
      change: row.change,
      volume: row.quoteVolume,
      source: SETUP_SOURCE,
      side,
      leverage,
      minutes,
      margin,
      tpPct,
      slPct,
    });
  }
  return setups;
}

/** Сетапы с сервера (фильтрованный пул); при сбое — локальный whitelist. */
export async function loadSetups(balance) {
  try {
    const remote = await fetchBotSetups();
    if (remote?.length) return remote;
  } catch {
    /* офлайн / API недоступен */
  }
  return buildLocalSetups(balance);
}

function priceText(value) {
  if (value >= 100) return value.toFixed(1);
  if (value >= 1) return value.toFixed(3);
  return value.toPrecision(4);
}

export function openFromSetup(setup) {
  const entry = setup.price;
  const dir = setup.side === "LONG" ? 1 : -1;
  return {
    ...setup,
    entry,
    tp: entry * (1 + dir * setup.tpPct / 100),
    sl: entry * (1 - dir * setup.slPct / 100),
    openedAt: Date.now(),
  };
}

function tradePnl(position, hitTp) {
  const exit = hitTp ? position.tp : position.sl;
  const move = position.side === "LONG" ? exit / position.entry - 1 : 1 - exit / position.entry;
  const raw = position.margin * position.leverage * move;
  const cap = position.margin * 0.15;
  return round2(Math.max(-position.margin * 0.3, Math.min(raw, cap)));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function loadSession() {
  try {
    const raw = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    if (!raw?.position?.openedAt || !raw.position.endsAt) return null;
    return raw;
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function replaySession(session, now = Date.now()) {
  if (!session?.position) return { trades: [], running: false, left: 0 };
  const position = session.position;
  const end = session.stoppedAt || position.endsAt;
  const rng = mulberry32(position.openedAt);
  const trades = [];
  const cap = position.margin * 0.15;
  let acc = 0;
  let t = position.openedAt + 25000 + Math.floor(rng() * 35000);
  while (t <= Math.min(now, end) && trades.length < 6) {
    const hitTp = rng() < 0.55;
    const exit = hitTp ? position.tp : position.sl;
    let pnl = tradePnl(position, hitTp);
    if (acc + pnl > cap) pnl = round2(Math.max(0, cap - acc));
    acc += pnl;
    trades.unshift({
      id: `${position.symbol}-${t}`,
      symbol: position.symbol,
      kind: position.kind,
      side: position.side,
      leverage: position.leverage,
      margin: position.margin,
      entry: priceText(position.entry),
      tp: priceText(position.tp),
      sl: priceText(position.sl),
      exit: priceText(exit),
      reason: hitTp ? "мини-тейк" : "стоп",
      source: position.source,
      pnl,
      closedAt: t,
    });
    if (acc >= cap) break;
    t += 25000 + Math.floor(rng() * 35000);
  }
  const running = !session.stoppedAt && now < position.endsAt;
  return { trades, running, left: running ? Math.ceil((position.endsAt - now) / 1000) : 0 };
}
