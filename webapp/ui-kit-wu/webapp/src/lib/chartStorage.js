/** Настройки графика: CloudStorage Telegram с fallback localStorage. */

const prefix = "wu:chart:";

function cloudApi() {
  return typeof window !== "undefined" ? window.Telegram?.WebApp?.CloudStorage : null;
}

export function chartStoreGet(key) {
  const full = prefix + key;
  const cloud = cloudApi();
  if (cloud?.getItem) {
    return new Promise((resolve) => {
      try {
        cloud.getItem(full, (err, val) => resolve(err ? null : val || null));
      } catch {
        resolve(null);
      }
    });
  }
  try {
    return Promise.resolve(localStorage.getItem(full));
  } catch {
    return Promise.resolve(null);
  }
}

export function chartStoreSet(key, value) {
  const full = prefix + key;
  const cloud = cloudApi();
  if (cloud?.setItem) {
    return new Promise((resolve) => {
      try {
        cloud.setItem(full, value, () => resolve(true));
      } catch {
        resolve(false);
      }
    });
  }
  try {
    localStorage.setItem(full, value);
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

export async function loadDrawings(seriesKey) {
  const raw = await chartStoreGet(`draw:${seriesKey}`);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export async function saveDrawings(seriesKey, lines) {
  await chartStoreSet(`draw:${seriesKey}`, JSON.stringify(lines.slice(-20)));
}

export async function loadChartTf() {
  const v = await chartStoreGet("tf");
  return v || "15m";
}

export async function saveChartTf(tf) {
  await chartStoreSet("tf", tf);
}
