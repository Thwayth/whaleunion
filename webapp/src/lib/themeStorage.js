import { readSettingsCache, writeSettingsCache } from "./settingsRuntime";

const LS_THEME = "wu-theme";

function tgCloud() {
  return typeof window !== "undefined" ? window.Telegram?.WebApp?.CloudStorage : undefined;
}

export function readLocalTheme() {
  try {
    const t = localStorage.getItem(LS_THEME);
    if (t === "mono" || t === "ocean") return t;
  } catch {
    /* */
  }
  const cached = readSettingsCache()?.theme;
  return cached === "mono" || cached === "ocean" ? cached : null;
}

export function writeLocalTheme(theme) {
  if (theme !== "mono" && theme !== "ocean") return;
  try {
    localStorage.setItem(LS_THEME, theme);
  } catch {
    /* */
  }
  const prev = readSettingsCache() || {};
  writeSettingsCache({ ...prev, theme });
}

export function persistThemeEverywhere(theme) {
  writeLocalTheme(theme);
  const cs = tgCloud();
  if (!cs?.setItem) return Promise.resolve();
  return new Promise((resolve) => {
    try {
      cs.setItem("wu_theme", theme, (err) => resolve(!err));
    } catch {
      resolve(false);
    }
  });
}

export function loadCloudTheme() {
  const cs = tgCloud();
  if (!cs?.getItem) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      cs.getItem("wu_theme", (err, value) => {
        if (err || (value !== "mono" && value !== "ocean")) resolve(null);
        else resolve(value);
      });
    } catch {
      resolve(null);
    }
  });
}

/** Локальный кэш + CloudStorage (сервер может отставать). */
export async function resolveThemeForBootstrap() {
  const local = readLocalTheme();
  const cloud = await loadCloudTheme();
  return cloud || local;
}