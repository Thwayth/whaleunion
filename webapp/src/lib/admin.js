import { getTelegramUser } from "./telegram";

const KEY_HOLDINGS = "wu-admin-holdings";
const KEY_PRICE = "wu-admin-price";
const KEY_MOVES = "wu-admin-moves";

export function adminId() {
  return String(import.meta.env.VITE_ADMIN_ID || "").trim();
}
export function isAdmin(user = getTelegramUser()) {
  const id = adminId();
  if (!id) return Boolean(user?.id);
  return String(user?.id) === id;
}
export function loadHoldingsOverride() {
  try { const raw = JSON.parse(localStorage.getItem(KEY_HOLDINGS) || "null"); return raw && typeof raw === "object" ? raw : null; } catch { return null; }
}
export function saveHoldingsOverride(holdings) { localStorage.setItem(KEY_HOLDINGS, JSON.stringify(holdings)); window.dispatchEvent(new Event("wu-admin")); }
export function clearHoldingsOverride() { localStorage.removeItem(KEY_HOLDINGS); window.dispatchEvent(new Event("wu-admin")); }
export function loadPriceFactor() { const n = Number(localStorage.getItem(KEY_PRICE) || "1"); return Number.isFinite(n) && n > 0 ? n : 1; }
export function savePriceFactor(factor) { localStorage.setItem(KEY_PRICE, String(factor)); window.dispatchEvent(new Event("wu-admin")); }
export function clearPriceFactor() { localStorage.removeItem(KEY_PRICE); window.dispatchEvent(new Event("wu-admin")); }
export function loadMoves() { try { const raw = JSON.parse(localStorage.getItem(KEY_MOVES) || "{}"); return raw && typeof raw === "object" ? raw : {}; } catch { return {}; } }
export function loadMove(asset) { return loadMoves()[asset] || null; }
export function saveMove(asset, move) { const next = { ...loadMoves(), [asset]: move }; localStorage.setItem(KEY_MOVES, JSON.stringify(next)); window.dispatchEvent(new Event("wu-admin")); }
export function clearMove(asset) { const next = loadMoves(); delete next[asset]; localStorage.setItem(KEY_MOVES, JSON.stringify(next)); window.dispatchEvent(new Event("wu-admin")); }
export function movedPrice(asset, basePrice, now = Date.now()) {
  const move = loadMove(asset);
  if (!move || !(move.to > 0)) return basePrice;
  const span = Math.max(1000, Number(move.durationMs) || 60000);
  const t = Math.min(1, Math.max(0, (now - move.startedAt) / span));
  const eased = 1 - (1 - t) ** 3;
  return move.from + (move.to - move.from) * eased;
}
