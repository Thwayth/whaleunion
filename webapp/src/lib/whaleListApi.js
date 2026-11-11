import { getAuthHeader } from "./auth";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export async function fetchWhaleListState() {
  const authorization = getAuthHeader();
  if (!authorization) return { whaleListEnabled: false, listingRate: null };
  const res = await fetch(`${API_URL}/api/me/override`, {
    headers: { Authorization: authorization },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { whaleListEnabled: false, listingRate: null };
  return {
    whaleListEnabled: Boolean(data.whaleListEnabled),
    listingRate: data.listingRate ?? null,
  };
}

export async function setWhaleListEnabled(enabled) {
  const authorization = getAuthHeader();
  if (!authorization) throw new Error("Войдите через Telegram");
  const res = await fetch(`${API_URL}/api/me/whale-list`, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ enabled: Boolean(enabled) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || data?.error?.message || `Ошибка ${res.status}`);
  return Boolean(data.whaleListEnabled);
}
