import { getInitData } from "./telegram.js";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

function authHeaders() {
  const init = getInitData();
  return init ? { Authorization: `tma ${init}` } : {};
}

export async function fetchMe() {
  const res = await fetch(`${API_URL}/api/me`, { headers: authHeaders() });
  if (!res.ok) throw new Error("me");
  return res.json();
}

export async function completeOnboarding() {
  const res = await fetch(`${API_URL}/api/me/onboarding/complete`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error("complete");
  return res.json();
}

export function logOnboardingEvent(event, payload = {}) {
  fetch(`${API_URL}/api/me/onboarding/event`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ event, ...payload }),
  }).catch(() => {});
}
