/**
 * Локальные ценовые алерты (UI). Бэкенд для push в Telegram:
 * POST /api/alerts { symbol, condition: "above"|"below", price, repeat?: boolean }
 * GET /api/alerts
 * DELETE /api/alerts/:id
 */

const KEY = "wu:priceAlerts";

export function loadAlerts() {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveAlerts(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    /* ignore */
  }
}

export function addAlert({ symbol, condition, price }) {
  const list = loadAlerts();
  const item = {
    id: `${Date.now().toString(36)}`,
    symbol,
    condition,
    price: Number(price),
    createdAt: new Date().toISOString(),
  };
  saveAlerts([item, ...list]);
  return item;
}

export function removeAlert(id) {
  saveAlerts(loadAlerts().filter((a) => a.id !== id));
}
