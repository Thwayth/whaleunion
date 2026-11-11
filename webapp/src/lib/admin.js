import { getTelegramUser } from "./telegram";

const KEY_HOLDINGS = "wu-admin-holdings";
const KEY_PRICE = "wu-admin-price";

export function adminId() {
  return String(import.meta.env.VITE_ADMIN_ID || "").trim();
}

export function isAdmin(user) {
  const id = String(user?.id || getTelegramUser()?.id || "");
  const admin = adminId();
  return Boolean(admin) && id === admin;
}

export async function checkServerAdmin() {
  try {
    const { getAuthHeader } = await import("./auth");
    const authorization = getAuthHeader();
    if (!authorization) return false;
    const res = await fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/admin/me`, {
      headers: { Authorization: authorization },
    });
    const data = await res.json();
    return Boolean(data.admin);
  } catch {
    return false;
  }
}

export function loadHoldingsOverride() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_HOLDINGS) || "null");
    return raw && typeof raw === "object" ? raw : null;
  } catch {
    return null;
  }
}

export function saveHoldingsOverride(holdings) {
  localStorage.setItem(KEY_HOLDINGS, JSON.stringify(holdings));
  window.dispatchEvent(new Event("wu-admin"));
}

export function clearHoldingsOverride() {
  localStorage.removeItem(KEY_HOLDINGS);
  window.dispatchEvent(new Event("wu-admin"));
}

export function loadPriceFactor() {
  const n = Number(localStorage.getItem(KEY_PRICE) || "1");
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function savePriceFactor(factor) {
  localStorage.setItem(KEY_PRICE, String(factor));
  window.dispatchEvent(new Event("wu-admin"));
}

const KEY_MOVES = "wu-admin-moves";

export function loadMoves() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_MOVES) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

export function loadMove(asset) {
  return loadMoves()[asset] || null;
}

export function saveMove(asset, move) {
  const next = { ...loadMoves(), [asset]: move };
  localStorage.setItem(KEY_MOVES, JSON.stringify(next));
  window.dispatchEvent(new Event("wu-admin"));
}

export function clearMove(asset) {
  const next = loadMoves();
  delete next[asset];
  localStorage.setItem(KEY_MOVES, JSON.stringify(next));
  window.dispatchEvent(new Event("wu-admin"));
}

import {
  effectiveMarkPrice,
  ingestMarketSpikes,
  ingestSingleSpike,
  ingestSpikeWicks,
  normalizeSpike,
} from "./marketSpikes.js";

export function setSpikes(next, serverTime, wicks) {
  ingestMarketSpikes(next, serverTime);
  if (Array.isArray(wicks)) ingestSpikeWicks(wicks);
  window.dispatchEvent(new Event("wu-admin"));
}

export { ingestSingleSpike, normalizeSpike };

export function spikePrice(asset, basePrice, now = Date.now()) {
  return effectiveMarkPrice(asset, basePrice, now);
}
