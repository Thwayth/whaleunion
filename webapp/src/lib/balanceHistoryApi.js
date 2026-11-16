import { getAuthHeader } from "./auth";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export async function fetchBalanceHistory(period = "7d") {
  const authorization = getAuthHeader();
  if (!authorization) return { points: [], source: "snapshots" };
  try {
    const res = await fetch(`${API_URL}/api/me/balance-history?period=${encodeURIComponent(period)}`, {
      headers: { Authorization: authorization },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { points: [], source: "snapshots" };
    return {
      points: Array.isArray(data.points) ? data.points : [],
      source: data.source || "snapshots",
    };
  } catch {
    return { points: [], source: "snapshots" };
  }
}