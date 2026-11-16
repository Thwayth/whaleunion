import { getInitData } from "./telegram";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export async function fetchWhaleListState() {
  const initData = getInitData();
  if (!initData) return { whaleListEnabled: false, listingRate: null };
  const res = await fetch(`${API_URL}/api/me/override`, {
    headers: { Authorization: `tma ${initData}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { whaleListEnabled: false, listingRate: null };
  return {
    whaleListEnabled: Boolean(data.whaleListEnabled),
    listingRate: data.listingRate ?? null,
  };
}

export async function setWhaleListEnabled(enabled) {
  const initData = getInitData();
  if (!initData) throw new Error("Откройте приложение в Telegram");
  const res = await fetch(`${API_URL}/api/me/whale-list`, {
    method: "POST",
    headers: {
      Authorization: `tma ${initData}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ enabled: Boolean(enabled) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || `Ошибка ${res.status}`);
  return Boolean(data.whaleListEnabled);
}
