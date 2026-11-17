import { getAuthHeader } from "./auth";
import { fetchDedupe } from "./fetchDedupe";
import { openTelegramLink } from "./telegram";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export async function fetchReferralLink() {
  const authorization = getAuthHeader();
  if (!authorization) return null;
  return fetchDedupe("referral-link", async () => {
    const res = await fetch(`${API_URL}/api/referral`, { headers: { Authorization: authorization } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return null;
    return data?.link || null;
  });
}

/** FUNCTIONS.md §10 — только openTelegramLink. */
export function inviteViaTelegram(link) {
  if (!link) return Promise.resolve();
  const text = "Торгуй в Telegram — WhaleUnion";
  return openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
}