/** Серверные проливы цены — общий кэш для графика и админки. */

const spikes = {};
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

function normBase(base) {
  const b = String(base || "").toUpperCase();
  if (b.startsWith("1000") && b.length > 4) return b.slice(4);
  return b;
}

function untilMs(spike) {
  const u = spike?.until;
  const n = typeof u === "number" ? u : Number(u);
  return Number.isFinite(n) ? n : 0;
}

function spikeAlive(spike, now = Date.now()) {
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
    }, delay + 5),
  );
}

/**
 * Слияние с сервером: не затираем локальный активный спайк пустым poll
 * (гонка: POST + ingestSingleSpike vs старый GET с {}).
 */
export function ingestMarketSpikes(next) {
  const incoming = next || {};
  const now = Date.now();

  for (const [asset, spike] of Object.entries(incoming)) {
    if (!spike) continue;
    spikes[asset] = spike;
    const u = untilMs(spike);
    if (u) scheduleEnd(asset, u);
  }

  for (const key of Object.keys(spikes)) {
    if (key in incoming) continue;
    if (untilMs(spikes[key]) <= now) delete spikes[key];
  }

  emit();
}

export function ingestSingleSpike(spike) {
  if (!spike?.asset) return;
  const asset = String(spike.asset).toUpperCase();
  spikes[asset] = { ...spike, asset };
  const u = untilMs(spike);
  if (u) scheduleEnd(asset, u);
  emit();
}

export function getSpikeForBase(base) {
  const raw = String(base || "").toUpperCase();
  const b = normBase(raw);
  const candidates = [raw, b, `1000${b}`];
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
