import { authHeaders } from "./auth";
import { fetchDedupe } from "./fetchDedupe";

const API = () => (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export async function fetchMeSettings() {
  return fetchDedupe("me/settings", async () => {
    const res = await fetch(`${API()}/api/me/settings`, { headers: authHeaders() });
    if (!res.ok) throw new Error("settings");
    return res.json();
  });
}

export async function patchMeSettings(patch) {
  const res = await fetch(`${API()}/api/me/settings`, {
    method: "PATCH",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || data?.message || "save");
  return data;
}

export async function postConsent(version) {
  const res = await fetch(`${API()}/api/consent`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ version }),
  });
  if (!res.ok) throw new Error("consent");
  return res.json();
}