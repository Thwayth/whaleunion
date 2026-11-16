import { getAuthHeader } from "./auth";
import { fetchDedupe } from "./fetchDedupe";

const apiBase = () => (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

/** @returns {Promise<{ enabled: boolean, mode: string }>} */
export async function fetchUiV2() {
  const authorization = getAuthHeader();
  if (!authorization) return { enabled: false, mode: "off" };
  return fetchDedupe("me/ui-v2", async () => {
    const res = await fetch(`${apiBase()}/api/me/ui-v2`, {
      headers: { Authorization: authorization },
    });
    if (!res.ok) return { enabled: false, mode: "admins" };
    const data = await res.json();
    return {
      enabled: Boolean(data?.enabled),
      mode: String(data?.mode || "admins"),
    };
  });
}