import { getInitData } from "./telegram";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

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
    const msg = data?.error?.message || data?.detail || `Ошибка ${res.status}`;
    const err = new Error(typeof msg === "string" ? msg : "Ошибка запроса");
    err.status = res.status;
    err.data = data;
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
