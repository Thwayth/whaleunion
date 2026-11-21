import { useCallback, useEffect, useMemo, useState } from "react";
import { usePaper } from "../paper/PaperContext";
import { positionPnl } from "../paper/services";
import { fetchBotHistory } from "./botApi";
import { walletApi } from "./walletApi";
import { signed } from "./format";

const READ_KEY = "wu:notif-read-at";
const READ_EVENT = "wu-notif-read";
const LIQ_WARN_RATIO = 0.25;

const money = (v) => Number(v || 0).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sym = (s) => String(s || "").replace(/-PERP$/, "").replace("-", "");
const NET = { trc20: "TRC20", bep20: "BEP20", erc20: "ERC20", sol: "Solana" };

function readAt() {
  try {
    return Number(localStorage.getItem(READ_KEY)) || 0;
  } catch {
    return 0;
  }
}

function closeTitle(reason) {
  if (reason === "tp") return "Позиция закрыта по TP";
  if (reason === "sl") return "Позиция закрыта по SL";
  if (reason === "liq") return "Позиция ликвидирована";
  return "Позиция закрыта";
}

function fromHistory(history) {
  const out = [];
  for (const h of history ?? []) {
    const at = new Date(h.timestamp).getTime();
    if (!Number.isFinite(at)) continue;
    const label = `${sym(h.symbol)} ${String(h.side || "").toUpperCase()} ${h.leverage ?? ""}×`;
    if (h.type === "fut_close") {
      const pnl = Number(h.pnl) || 0;
      out.push({
        id: `h:${h.id}`,
        cat: "trades",
        icon: h.reason === "liq" ? "warn" : "check",
        tone: h.reason === "liq" || pnl < 0 ? "dn" : "up",
        title: closeTitle(h.reason),
        body: `${label} · ${signed(pnl)} USDT`,
        at,
      });
    } else if (h.type === "fut_limit_fill" || h.type === "fut_conditional_fill") {
      out.push({ id: `h:${h.id}`, cat: "trades", icon: "check", tone: "ac", title: "Ордер исполнен", body: label, at });
    }
  }
  return out;
}

function fromWallet(items) {
  const out = [];
  for (const it of items ?? []) {
    const at = new Date(it.ts).getTime();
    if (!Number.isFinite(at)) continue;
    const net = NET[it.network] || String(it.network || "").toUpperCase();
    if (it.kind === "deposit" && it.status === "credited") {
      out.push({ id: `w:d${it.id}`, cat: "wallet", icon: "in", tone: "up", title: "Пополнение зачислено", body: `+${money(it.amount)} USDT · ${net}`, at });
    } else if (it.kind === "withdrawal" && (it.status === "paid" || it.status === "rejected")) {
      const paid = it.status === "paid";
      out.push({
        id: `w:w${it.id}`,
        cat: "wallet",
        icon: "out",
        tone: paid ? "ac" : "dn",
        title: paid ? "Вывод выполнен" : "Вывод отклонён",
        body: `${money(it.amount)} USDT · ${net}`,
        at,
      });
    }
  }
  return out;
}

function fromBot(sessions) {
  return (sessions ?? [])
    .map((s) => {
      const at = new Date(s.closedAt || s.closed_at).getTime();
      if (!Number.isFinite(at)) return null;
      return { id: `b:${s.id}`, cat: "trades", icon: "bot", tone: "ac", title: "Бот завершил сессию", body: `Итог сессии ${signed(Number(s.pnl) || 0)} USDT`, at };
    })
    .filter(Boolean);
}

function liqWarnings(positions, now) {
  const out = [];
  for (const p of positions ?? []) {
    const liq = Number(p.liq);
    if (!(liq > 0)) continue;
    const { mark } = positionPnl(p, now);
    const entry = Number(p.entry);
    const span = Math.abs(entry - liq);
    if (!(span > 0) || !(mark > 0)) continue;
    const left = Math.abs(mark - liq) / span;
    if (left > LIQ_WARN_RATIO) continue;
    out.push({
      id: `liq:${p.id}`,
      cat: "trades",
      icon: "warn",
      tone: "dn",
      title: "Близко к ликвидации",
      body: `${p.symbol} · до ликвидации ${Math.round(left * 100)}% пути — пополните или закройте`,
      at: now,
      live: true,
    });
  }
  return out;
}

export function useNotifications() {
  const paper = usePaper();
  const [wallet, setWallet] = useState([]);
  const [bot, setBot] = useState([]);
  const [lastRead, setLastRead] = useState(readAt);

  useEffect(() => {
    if (paper.status !== "ready") return;
    walletApi.overview(0, 30).then((d) => setWallet(d?.history?.items ?? [])).catch(() => {});
    fetchBotHistory().then((s) => setBot(Array.isArray(s) ? s : [])).catch(() => {});
  }, [paper.status, paper.history?.[0]?.id]);

  useEffect(() => {
    const sync = () => setLastRead(readAt());
    window.addEventListener(READ_EVENT, sync);
    return () => window.removeEventListener(READ_EVENT, sync);
  }, []);

  const items = useMemo(() => {
    const all = [
      ...liqWarnings(paper.positions, paper.now),
      ...fromHistory(paper.history),
      ...fromWallet(wallet),
      ...fromBot(bot),
    ];
    return all
      .sort((a, b) => b.at - a.at)
      .slice(0, 60)
      .map((n) => ({ ...n, unread: n.live || n.at > lastRead }));
    // paper.now меняется каждые 2 с — пересчёт ликвидаций живой
  }, [paper.positions, paper.history, paper.now, wallet, bot, lastRead]);

  const markAllRead = useCallback(() => {
    const t = Date.now();
    try {
      localStorage.setItem(READ_KEY, String(t));
    } catch {
      /* */
    }
    setLastRead(t);
    window.dispatchEvent(new Event(READ_EVENT));
  }, []);

  const unread = items.filter((n) => n.unread).length;
  return { items, unread, markAllRead };
}
