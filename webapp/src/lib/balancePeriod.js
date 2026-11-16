/** Периоды графика баланса на главной (только реализованный PnL, без депозитов/выводов). */

import { sanitizeClosePnl } from "./tradeHistory";

export const BALANCE_PERIOD_KEYS = ["24h", "7d", "30d", "all"];

export const BALANCE_PERIOD_LABELS = {
  "24h": "24ч",
  "7d": "7д",
  "30d": "30д",
  all: "Всё",
};

export function periodMs(key) {
  if (key === "24h") return 86_400_000;
  if (key === "7d") return 7 * 86_400_000;
  if (key === "30d") return 30 * 86_400_000;
  return null;
}

export function periodLabel(key) {
  return BALANCE_PERIOD_LABELS[key] || BALANCE_PERIOD_LABELS["24h"];
}

function botSessionPnl(s) {
  const p = Number(s?.pnl);
  if (!Number.isFinite(p) || Math.abs(p) > 50_000) return null;
  const ts = new Date(s.closedAt || s.finishedAt || s.startedAt).getTime();
  if (!Number.isFinite(ts)) return null;
  return { ts, pnl: p, kind: "bot" };
}

/** События PnL по времени (закрытия фьючерсов + сессии бота). */
export function pnlEvents(history, botSessions = []) {
  const events = [];
  for (const h of history ?? []) {
    if (h.type !== "fut_close") continue;
    const pnl = sanitizeClosePnl(h);
    if (pnl == null) continue;
    const ts = new Date(h.timestamp).getTime();
    if (!Number.isFinite(ts)) continue;
    events.push({ ts, pnl, kind: "fut" });
  }
  for (const s of botSessions ?? []) {
    const ev = botSessionPnl(s);
    if (ev) events.push(ev);
  }
  events.sort((a, b) => a.ts - b.ts);
  return events;
}

export function changeForPeriod(history, botSessions, periodKey, now = Date.now(), balanceNow = 0) {
  const since = periodMs(periodKey);
  let sum = 0;
  for (const e of pnlEvents(history, botSessions)) {
    if (since != null && e.ts < now - since) continue;
    sum += e.pnl;
  }
  const pct = balanceNow ? (sum / balanceNow) * 100 : 0;
  return { value: sum, pct };
}

/** Кривая баланса: текущий USDT минус накопленный PnL за период, затем шаги по сделкам. */
export function equityCurveFromTrades(history, botSessions, balanceNow, periodKey, now = Date.now()) {
  const sinceMs = periodMs(periodKey);
  const sinceTs = sinceMs == null ? null : now - sinceMs;
  const events = pnlEvents(history, botSessions).filter((e) => sinceTs == null || e.ts >= sinceTs);
  const periodPnl = events.reduce((a, e) => a + e.pnl, 0);
  let equity = Number(balanceNow) || 0;
  if (!Number.isFinite(equity)) equity = 0;
  let cursor = equity - periodPnl;
  const points = [];
  const startT = sinceTs ?? (events[0]?.ts ?? now - 86_400_000);
  points.push({ t: startT, balance: cursor });
  for (const e of events) {
    cursor += e.pnl;
    points.push({ t: e.ts, balance: cursor });
  }
  if (points.length === 1 || points[points.length - 1].t < now) {
    points.push({ t: now, balance: equity });
  }
  return points;
}

export function mergeHistoryPoints(snapshots, tradePoints) {
  if (Array.isArray(snapshots) && snapshots.length >= 2) {
    return { points: snapshots, source: "snapshots" };
  }
  return { points: tradePoints, source: "trades" };
}