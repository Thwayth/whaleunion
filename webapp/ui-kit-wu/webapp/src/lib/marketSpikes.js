/** Серверные проливы цены — общий кэш для графика и админки. */

const spikes = {};
/** Фитиль на графике после пролива (терминал часто монтируется уже после 0.7 с). */
const wickByBase = {};
/** Фитили с сервера (wu.spike_wicks) — переживают reload. */
let persistedWicks = [];
const WICK_GRACE_MS = 120_000;
const listeners = new Set();
const endTimers = new Map();

function emit() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

export function normSpikeBase(base) {
  let b = String(base || "").toUpperCase().trim();
  if (b.endsWith("USDT") && b.length > 4) b = b.slice(0, -4);
  if (b.startsWith("1000") && b.length > 4) b = b.slice(4);
  return b;
}

function normBase(base) {
  return normSpikeBase(base);
}

export function untilMs(spike) {
  const u = spike?.until;
  let n = typeof u === "number" ? u : Number(u);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n < 1e11) n *= 1000;
  return n;
}

function durationMs(spike) {
  const d = Number(spike?.durationMs);
  return Number.isFinite(d) && d > 0 ? d : 700;
}

/** Привязка until к часам клиента (сервер и телефон могут расходиться). */
export function normalizeSpike(spike, serverTime) {
  if (!spike?.asset) return null;
  const asset = String(spike.asset).toUpperCase();
  const dur = durationMs(spike);
  const now = Date.now();
  const st = Number(serverTime);
  let until = untilMs(spike);
  if (Number.isFinite(st) && st > 0) {
    const remaining = Math.min(dur + 2000, Math.max(0, until - st));
    if (remaining > 0) until = now + remaining;
    else until = now - 1;
  } else {
    until = now + dur;
  }
  const startedAt = until - dur;
  return {
    ...spike,
    asset,
    to: Number(spike.to),
    fromPrice: spike.fromPrice != null ? Number(spike.fromPrice) : spike.fromPrice,
    durationMs: dur,
    startedAt: Number(spike.startedAt) > 0 ? Number(spike.startedAt) : startedAt,
    until,
  };
}

function rememberWick(spike) {
  const key = normBase(spike.asset);
  wickByBase[key] = { spike, until: Date.now() + WICK_GRACE_MS };
}

function rememberPersistedWick(spike) {
  const row = {
    asset: String(spike.asset).toUpperCase(),
    startedAt: Number(spike.startedAt),
    peak: Number(spike.to),
    fromPrice: spike.fromPrice != null ? Number(spike.fromPrice) : null,
  };
  if (!(row.peak > 0) || !Number.isFinite(row.startedAt)) return;
  const key = `${row.asset}:${row.startedAt}:${row.peak}`;
  const map = new Map(persistedWicks.map((w) => [`${w.asset}:${w.startedAt}:${w.peak}`, w]));
  map.set(key, row);
  persistedWicks = [...map.values()].sort((a, b) => b.startedAt - a.startedAt);
}

export function ingestSpikeWicks(list) {
  const map = new Map(persistedWicks.map((w) => [`${w.asset}:${w.startedAt}:${w.peak}`, w]));
  for (const w of list || []) {
    if (!w?.asset) continue;
    const row = {
      asset: String(w.asset).toUpperCase(),
      startedAt: Number(w.startedAt),
      peak: Number(w.peak ?? w.to),
      fromPrice: w.fromPrice != null ? Number(w.fromPrice) : null,
    };
    if (!(row.peak > 0) || !Number.isFinite(row.startedAt)) continue;
    map.set(`${row.asset}:${row.startedAt}:${row.peak}`, row);
  }
  persistedWicks = [...map.values()].sort((a, b) => b.startedAt - a.startedAt);
  emit();
}

export function getPersistedWicksForBase(base) {
  const b = normBase(base);
  return persistedWicks.filter((w) => normBase(w.asset) === b);
}

export function spikeAlive(spike, now = Date.now()) {
  return Boolean(spike && now <= untilMs(spike));
}

function scheduleEnd(asset, until) {
  const prev = endTimers.get(asset);
  if (prev) clearTimeout(prev);
  const delay = Math.max(0, until - Date.now());
  endTimers.set(
    asset,
    setTimeout(() => {
      endTimers.delete(asset);
      emit();
    }, delay + 8),
  );
}

function storeSpike(spike, serverTime) {
  const normalized = normalizeSpike(spike, serverTime);
  if (!normalized) return null;
  spikes[normalized.asset] = normalized;
  rememberWick(normalized);
  rememberPersistedWick(normalized);
  scheduleEnd(normalized.asset, untilMs(normalized));
  return normalized;
}

/**
 * Слияние с сервером: не затираем локальный активный спайк пустым poll
 * (гонка: POST + ingestSingleSpike vs старый GET с {}).
 */
export function ingestMarketSpikes(next, serverTime) {
  const incoming = next || {};
  const now = Date.now();

  for (const [asset, spike] of Object.entries(incoming)) {
    if (!spike) continue;
    storeSpike({ ...spike, asset: spike.asset || asset }, serverTime);
  }

  for (const key of Object.keys(spikes)) {
    if (key in incoming) continue;
    if (untilMs(spikes[key]) <= now) delete spikes[key];
  }

  emit();
}

export function ingestSingleSpike(spike, serverTime) {
  const stored = storeSpike(spike, serverTime);
  if (stored) emit();
  return stored;
}

export function getSpikeForBase(base) {
  const raw = String(base || "").toUpperCase();
  const b = normBase(raw);
  const candidates = [raw, b, `${b}USDT`, `1000${b}`];
  for (const k of candidates) {
    const s = spikes[k];
    if (spikeAlive(s)) return s;
  }
  for (const s of Object.values(spikes)) {
    if (!spikeAlive(s)) continue;
    const a = String(s.asset || "").toUpperCase();
    if (normBase(a) === b || a === raw || a === b) return s;
  }
  return null;
}

/** Активный пролив или недавний (для фитиля на последней свече). */
export function getSpikeForCandles(base) {
  const active = getSpikeForBase(base);
  if (active) return active;
  const b = normBase(base);
  const rec = wickByBase[b];
  if (!rec || Date.now() > rec.until) return null;
  return rec.spike;
}

export function anyWickSpikePending(now = Date.now()) {
  return Object.values(wickByBase).some((r) => r && now <= r.until);
}

export function subscribeMarketSpikes(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Цена для графика: во время пролива — цена тейка. */
export function effectiveMarkPrice(base, marketPrice, now = Date.now()) {
  const s = getSpikeForBase(base);
  if (!spikeAlive(s, now)) return marketPrice;
  const to = Number(s.to);
  return to > 0 ? to : marketPrice;
}

export function isSpikeActive(base, now = Date.now()) {
  return spikeAlive(getSpikeForBase(base), now);
}

export function anySpikeActive(now = Date.now()) {
  return Object.values(spikes).some((s) => spikeAlive(s, now));
}
