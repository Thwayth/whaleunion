import { getInitData } from "./telegram";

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
  if (status === 402 || status === 409) return "Операция отклонена сервером";
  return `Ошибка сервера (${status})`;
}

async function post(path, body, idempotencyKey) {
  const initData = getInitData();
  if (!initData) throw new Error("Откройте приложение в Telegram");
  const key = idempotencyKey || crypto.randomUUID();
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `tma ${initData}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(parseApiError(data, res.status));
    err.status = res.status;
    err.data = data;
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

export async function startBotSession(sessionId, margin) {
  const sid = String(sessionId);
  return post(
    "/api/bot/session/start",
    {
      sessionId: sid,
      margin: String(Number(margin).toFixed(2)),
    },
    `bot-start-${sid}`.slice(0, 100),
  );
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
  const initData = getInitData();
  if (!initData) return [];
  const res = await fetch(`${API_URL}/api/bot/history`, {
    headers: { Authorization: `tma ${initData}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return data.items || [];
}

export async function fetchActiveBotSession() {
  const initData = getInitData();
  if (!initData) return null;
  const res = await fetch(`${API_URL}/api/bot/session/active`, {
    headers: { Authorization: `tma ${initData}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return null;
  return data.active || null;
}
