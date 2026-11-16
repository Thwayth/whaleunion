/** Синхронные флаги для haptic() без React-контекста. */

let hapticsEnabled = true;

export function setHapticsEnabled(v) {
  hapticsEnabled = v !== false;
}

export function getHapticsEnabled() {
  return hapticsEnabled;
}

const LS_KEY = "wu-settings-cache";

export function readSettingsCache() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeSettingsCache(settings) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(settings));
  } catch {
    /* quota */
  }
}