/** Локальный флаг обучения v2 (как тема: LS + CloudStorage + сервер). */

export const ONBOARDING_V2_VERSION = 1;

const LS_KEY = "wu-onboarded";
const CLOUD_KEY = "wu-onboarded";

function tgCloud() {
  return typeof window !== "undefined" ? window.Telegram?.WebApp?.CloudStorage : undefined;
}

function parseRecord(raw) {
  if (!raw) return null;
  try {
    const o = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (o?.done) return { done: true, version: Number(o.version) || 0, at: Number(o.at) || 0 };
  } catch {
    /* */
  }
  return null;
}

export function readOnboardingLocal() {
  try {
    return parseRecord(localStorage.getItem(LS_KEY));
  } catch {
    return null;
  }
}

export function isOnboardingDoneLocal(minVersion = ONBOARDING_V2_VERSION) {
  const r = readOnboardingLocal();
  return Boolean(r?.done && (r.version ?? 0) >= minVersion);
}

export function writeOnboardingLocal(version = ONBOARDING_V2_VERSION) {
  const rec = { done: true, version, at: Date.now() };
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(rec));
  } catch {
    /* */
  }
  return rec;
}

export function persistOnboardingEverywhere(version = ONBOARDING_V2_VERSION) {
  const rec = writeOnboardingLocal(version);
  const cs = tgCloud();
  if (!cs?.setItem) return Promise.resolve();
  const payload = JSON.stringify(rec);
  return new Promise((resolve) => {
    try {
      cs.setItem(CLOUD_KEY, payload, () => resolve(true));
    } catch {
      resolve(false);
    }
  });
}

export function loadOnboardingCloud() {
  const cs = tgCloud();
  if (!cs?.getItem) return Promise.resolve(null);
  const read = new Promise((resolve) => {
    try {
      cs.getItem(CLOUD_KEY, (err, value) => {
        if (err || !value) resolve(null);
        else resolve(parseRecord(value));
      });
    } catch {
      resolve(null);
    }
  });
  return Promise.race([read, new Promise((r) => setTimeout(() => r(null), 1200))]);
}

export function pickOnboardingDone(localRec, cloudRec, serverCompleted, serverVersion, currentVersion) {
  if (localRec?.done && (localRec.version ?? 0) >= currentVersion) return true;
  if (cloudRec?.done && (cloudRec.version ?? 0) >= currentVersion) return true;
  if (serverCompleted && (serverVersion ?? 0) >= currentVersion) return true;
  return false;
}