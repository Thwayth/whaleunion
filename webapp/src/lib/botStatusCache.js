const LS_KEY = "wu-bot-status-cache";
const MAX_AGE_MS = 30_000;

export function readBotStatusCache() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || typeof o.at !== "number") return null;
    if (Date.now() - o.at > MAX_AGE_MS) return null;
    return o;
  } catch {
    return null;
  }
}

export function writeBotStatusCache(payload) {
  try {
    localStorage.setItem(
      LS_KEY,
      JSON.stringify({
        ...payload,
        at: Date.now(),
      }),
    );
  } catch {
    /* */
  }
}