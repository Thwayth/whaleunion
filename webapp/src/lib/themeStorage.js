import { readSettingsCache, writeSettingsCache } from "./settingsRuntime";

const LS_THEME = "wu-theme";
const LS_RECORD = "wu-theme-record";
const LS_CHOSEN = "wu-theme-chosen";
const CLOUD_THEME = "wu-theme";
const CLOUD_LEGACY = "wu_theme";

function tgCloud() {
  return typeof window !== "undefined" ? window.Telegram?.WebApp?.CloudStorage : undefined;
}

function parseRecord(raw) {
  if (!raw) return null;
  if (raw === "mono" || raw === "ocean") return { theme: raw, at: 0 };
  try {
    const o = JSON.parse(raw);
    if ((o.theme === "mono" || o.theme === "ocean") && typeof o.at === "number") return o;
    if (o.theme === "mono" || o.theme === "ocean") return { theme: o.theme, at: 0 };
  } catch {
    /* */
  }
  return null;
}

/** Синхронно, до React — для index.html и bootstrap. */
export function readLocalTheme() {
  const rec = parseRecord(localStorage.getItem(LS_RECORD));
  if (rec) return rec.theme;
  try {
    const t = localStorage.getItem(LS_THEME);
    if (t === "mono" || t === "ocean") return t;
  } catch {
    /* */
  }
  const cached = readSettingsCache()?.theme;
  return cached === "mono" || cached === "ocean" ? cached : null;
}

export function readThemeRecord() {
  try {
    const rec = parseRecord(localStorage.getItem(LS_RECORD));
    if (rec) return rec;
    const t = localStorage.getItem(LS_THEME);
    if (t === "mono" || t === "ocean") return { theme: t, at: 0 };
  } catch {
    /* */
  }
  const cached = readSettingsCache();
  if (cached?.theme === "mono" || cached?.theme === "ocean") {
    return { theme: cached.theme, at: Number(cached.themeAt) || 0 };
  }
  return null;
}

export function writeLocalTheme(theme, at = Date.now()) {
  if (theme !== "mono" && theme !== "ocean") return;
  const rec = { theme, at };
  try {
    localStorage.setItem(LS_THEME, theme);
    localStorage.setItem(LS_RECORD, JSON.stringify(rec));
  } catch {
    /* */
  }
  const prev = readSettingsCache() || {};
  writeSettingsCache({ ...prev, theme, themeAt: at });
}

export function hasThemeChosen() {
  try {
    return localStorage.getItem(LS_CHOSEN) === "1";
  } catch {
    return false;
  }
}

export function setThemeChosen() {
  try {
    localStorage.setItem(LS_CHOSEN, "1");
  } catch {
    /* */
  }
}

export function persistThemeEverywhere(theme) {
  const at = Date.now();
  writeLocalTheme(theme, at);
  const cs = tgCloud();
  if (!cs?.setItem) return Promise.resolve();
  const payload = JSON.stringify({ theme, at });
  return new Promise((resolve) => {
    try {
      cs.setItem(CLOUD_THEME, payload, (err) => {
        if (!err) resolve(true);
        else cs.setItem(CLOUD_LEGACY, theme, () => resolve(false));
      });
    } catch {
      resolve(false);
    }
  });
}

function loadCloudRecord() {
  const cs = tgCloud();
  if (!cs?.getItem) return Promise.resolve(null);
  const read = new Promise((resolve) => {
    try {
      cs.getItem(CLOUD_THEME, (err, value) => {
        if (!err && value) {
          const rec = parseRecord(value);
          if (rec) {
            resolve(rec);
            return;
          }
        }
        cs.getItem(CLOUD_LEGACY, (err2, legacy) => {
          if (err2 || (legacy !== "mono" && legacy !== "ocean")) resolve(null);
          else resolve({ theme: legacy, at: 0 });
        });
      });
    } catch {
      resolve(null);
    }
  });
  const timeout = new Promise((resolve) => {
    window.setTimeout(() => resolve(null), 1200);
  });
  return Promise.race([read, timeout]);
}

export function loadCloudTheme() {
  return loadCloudRecord().then((r) => (r ? r.theme : null));
}

/** Победитель при расхождении: максимальная метка времени (локально / облако / сервер). */
export function pickThemeRecord(candidates) {
  const valid = candidates.filter((c) => c && (c.theme === "mono" || c.theme === "ocean"));
  if (!valid.length) return null;
  return valid.sort((a, b) => (b.at || 0) - (a.at || 0))[0];
}

export async function resolveThemeForBootstrap(serverSettings) {
  const local = readThemeRecord();
  const cloud = await loadCloudRecord();
  const server =
    serverSettings?.theme === "mono" || serverSettings?.theme === "ocean"
      ? { theme: serverSettings.theme, at: Number(serverSettings.themeAt) || 0 }
      : null;
  return pickThemeRecord([local, cloud, server])?.theme ?? local?.theme ?? cloud?.theme ?? "ocean";
}

export async function loadCloudThemeRecord() {
  return loadCloudRecord();
}