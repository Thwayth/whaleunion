const MAJORS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "TONUSDT", "XRPUSDT"];
const MEMES = ["PEPEUSDT", "WIFUSDT", "BONKUSDT", "DOGEUSDT", "FLOKIUSDT", "SHIBUSDT"];
const LEVERAGES = [5, 10, 20, 25];
const SOURCE = "https://api.binance.com/api/v3/ticker/24hr";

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
  return `${m}м ${String(s).padStart(2, "0")}с`;
}

export async function loadSetups(balance) {
  const symbols = [...MAJORS, ...MEMES];
  const response = await fetch(`${SOURCE}?symbols=${encodeURIComponent(JSON.stringify(symbols))}`);
  if (!response.ok) throw new Error("Источник цен не ответил");
  const rows = await response.json();
  const bySymbol = new Map(rows.map((row) => [row.symbol, row]));
  const count = 3 + Math.floor(Math.random() * 3);
  const pool = symbols.filter((symbol) => bySymbol.has(symbol));
  const setups = [];
  const free = Math.max(0, Number(balance) || 0);
  while (setups.length < count && pool.length) {
    const symbol = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const row = bySymbol.get(symbol);
    const price = Number(row.lastPrice);
    const change = Number(row.priceChangePercent);
    const quoteVolume = Number(row.quoteVolume);
    if (!price || !quoteVolume) continue;
    const side = change >= 0 ? "SHORT" : "LONG";
    const leverage = pick(LEVERAGES);
    const minutes = 20 + Math.floor(Math.random() * 40);
    const frac = 0.02 + Math.random() * 0.06;
    const margin = round2(Math.min(Math.max(free * frac, 5), free * 0.1 || 25));
    const tpPct = round2(0.2 + Math.random() * 0.3);
    const slPct = round2(tpPct * 0.6);
    setups.push({
      id: `${symbol}-${Date.now()}-${setups.length}`,
      symbol,
      kind: MEMES.includes(symbol) ? "мем" : "фундамент",
      price,
      change,
      volume: quoteVolume,
      source: "Binance spot 24h",
      side,
      leverage,
      minutes,
      margin,
      tpPct,
      slPct,
    });
  }
  if (!setups.length) throw new Error("В источнике нет цен");
  return setups;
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
  // жёсткий кап: одна сделка не больше 15% от маржи сетапа
  const cap = position.margin * 0.15;
  return round2(Math.max(-position.margin * 0.3, Math.min(raw, cap)));
}

export function closeMini(position) {
  const hitTp = Math.random() < 0.55;
  const exit = hitTp ? position.tp : position.sl;
  return {
    id: `${position.symbol}-${Date.now()}`,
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
    pnl: tradePnl(position, hitTp),
    closedAt: Date.now(),
  };
}

const SESSION_KEY = "wu-bot-session";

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
