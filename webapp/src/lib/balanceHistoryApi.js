import { getAuthHeader } from "./auth";
import { fetchDedupe } from "./fetchDedupe";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export async function fetchBalanceHistory(period = "7d", signal) {
  const authorization = getAuthHeader();
  if (!authorization) return { points: [], source: "snapshots" };
  const key = `balance-history:${period}`;
  return fetchDedupe(key, async () => {
    const res = await fetch(`${API_URL}/api/me/balance-history?period=${encodeURIComponent(period)}`, {
      headers: { Authorization: authorization },
      signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { points: [], source: "snapshots" };
    return {
      points: Array.isArray(data.points) ? data.points : [],
      source: data.source || "snapshots",
      change: data.change ?? null,
    };
  });
}