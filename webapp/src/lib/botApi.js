import { getAuthHeader } from "./auth";
import { humanError } from "./humanError";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

function parseApiError(data, status) {
  if (data?.error?.message && typeof data.error.message === "string") {
    return data.error.message;
  }
  if (typeof data?.detail === "string") return data.detail;
  if (Array.isArray(data?.detail)) {
    return data.detail
      .map((d) => (typeof d === "string" ? d : d.msg || d.message || JSON.stringify(d)))
      .join("; ");
  }
  if (data?.detail && typeof data.detail === "object") {
    return data.detail.message || JSON.stringify(data.detail);
  }
  return `Ошибка сервера (${status})`;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWithRetry(url, options, attempts = 5) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, options);
      return res;
    } catch (e) {
      lastErr = e;
      if (i < attempts - 1) await sleep(400 * (i + 1));
    }
  }
  const err = new Error("Не удалось связаться с сервером. Попробуйте ещё раз.");
  err.cause = lastErr;
  err.network = true;
  throw err;
}

async function post(path, body, idempotencyKey) {
  const authorization = getAuthHeader();
  if (!authorization) throw new Error("Войдите через Telegram");
  const key = idempotencyKey || crypto.randomUUID();
  const opts = {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify(body),
  };
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await fetchWithRetry(`${API_URL}${path}`, opts, 3);
    } catch (e) {
      if (e.network) throw e;
      throw new Error(humanError(e, "Не удалось связаться с сервером"));
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    const err = new Error(parseApiError(data, res.status));
    err.status = res.status;
    err.data = data;
    err.code = data?.error?.code;
    err.network = false;
    if (data?.state) err.state = data.state;
    if (res.status >= 500 && attempt < 2) {
      lastErr = err;
      await sleep(500 * (attempt + 1));
      continue;
    }
    throw err;
  }
  throw lastErr;
}

async function getJson(path) {
  const authorization = getAuthHeader();
  if (!authorization) return null;
  let res;
  try {
    res = await fetchWithRetry(`${API_URL}${path}`, {
      headers: { Authorization: authorization },
    });
  } catch (e) {
    throw new Error(humanError(e, "Не удалось загрузить данные"));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(parseApiError(data, res.status));
  }
  return data;
}

export async function fetchBotSetups() {
  try {
    const data = await getJson("/api/bot/setups");
    return data?.setups || [];
  } catch {
    return [];
  }
}

export async function abortBotSession() {
  return post("/api/bot/session/abort", {}, `bot-abort-${Date.now()}`.slice(0, 100));
}

export async function startBotSession(sessionId, margin) {
  const sid = String(sessionId);
  const body = {
    sessionId: sid,
    margin: String(Number(margin).toFixed(2)),
  };
  const key = `bot-start-${sid}`.slice(0, 100);
  try {
    return await post("/api/bot/session/start", body, key);
  } catch (e) {
    if (e?.code === "active_session" && e?.status === 409) {
      await abortBotSession();
      return post("/api/bot/session/start", body, key);
    }
    throw e;
  }
}

export async function finishBotSession({ sessionId, margin, pnl, symbol, side, leverage, trades }) {
  const sid = String(sessionId);
  return post(
    "/api/bot/session/finish",
    {
      sessionId: sid,
      margin: String(Number(margin).toFixed(2)),
      pnl: String(Number(pnl).toFixed(2)),
      symbol: symbol || "",
      side: side || "",
      leverage: Number(leverage) || 0,
      trades: Number(trades) || 0,
    },
    `bot-finish-${sid}`.slice(0, 100),
  );
}

export async function fetchBotHistory() {
  try {
    const data = await getJson("/api/bot/history");
    return data?.items || [];
  } catch {
    return [];
  }
}

export async function fetchActiveBotSession() {
  try {
    const data = await getJson("/api/bot/session/active");
    return data?.active || null;
  } catch {
    return null;
  }
}
