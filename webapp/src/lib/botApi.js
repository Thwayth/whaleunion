import { getInitData } from "./telegram";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

async function post(path, body) {
  const initData = getInitData();
  if (!initData) throw new Error("Откройте приложение в Telegram");
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `tma ${initData}`,
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || data?.detail || `Ошибка ${res.status}`);
  }
  return data;
}

export async function startBotSession(sessionId, margin) {
  return post("/api/bot/session/start", {
    sessionId: String(sessionId),
    margin: String(Number(margin).toFixed(2)),
  });
}

export async function finishBotSession({ sessionId, margin, pnl, symbol, side, leverage, trades }) {
  return post("/api/bot/session/finish", {
    sessionId: String(sessionId),
    margin: String(Number(margin).toFixed(2)),
    pnl: String(Number(pnl).toFixed(2)),
    symbol: symbol || "",
    side: side || "",
    leverage: Number(leverage) || 0,
    trades: Number(trades) || 0,
  });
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
