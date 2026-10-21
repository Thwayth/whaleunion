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
    if (spike.until) scheduleEnd(asset, spike.until);
  }

  for (const key of Object.keys(spikes)) {
    if (key in incoming) continue;
    if (spikes[key].until <= now) delete spikes[key];
  }

  emit();
}

export function ingestSingleSpike(spike) {
  if (!spike?.asset) return;
  const asset = spike.asset;
  spikes[asset] = spike;
  if (spike.until) scheduleEnd(asset, spike.until);
  emit();
}

export function getSpikeForBase(base) {
  const b = normBase(base);
  return spikes[b] || null;
}

export function subscribeMarketSpikes(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Цена для графика: во время пролива — цена тейка. */
export function effectiveMarkPrice(base, marketPrice, now = Date.now()) {
  const s = getSpikeForBase(base);
  if (!s || now > s.until) return marketPrice;
  const to = Number(s.to);
  return to > 0 ? to : marketPrice;
}

export function isSpikeActive(base, now = Date.now()) {
  const s = getSpikeForBase(base);
  return Boolean(s && now <= s.until);
}

export function anySpikeActive(now = Date.now()) {
  return Object.values(spikes).some((s) => s && now <= s.until);
}
