// Источник данных главного экрана.
// Этап 1: тестовые данные. Этап 2: fetch("/api/dashboard") с заголовком
// X-Telegram-Init-Data — сервер проверит подпись и вернёт реальные данные с биржи.
// Компоненты менять не придётся: формат объекта останется тем же.

import { useCallback, useEffect, useState } from "react";

const MIN = 60 * 1000;
const ago = (minutes) => new Date(Date.now() - minutes * MIN).toISOString();

const BASE = {
  exchange: null, // null = биржа не подключена; позже: { name: "Binance Futures" }
  balance: 12480.35,
  change24h: { value: 186.4, pct: 1.52 },
  unrealizedPnl: 74.2,
  realizedPnl: 412.85,
  openPositions: 3,
  tradesToday: 12,
  trades: [
    { id: 1, symbol: "BTCUSDT", side: "LONG", leverage: 10, size: 0.05, entry: 61840.5, exit: 62312.0, pnl: 23.58, closedAt: ago(14) },
    { id: 2, symbol: "ETHUSDT", side: "SHORT", leverage: 5, size: 1.2, entry: 2448.1, exit: 2461.9, pnl: -16.56, closedAt: ago(52) },
    { id: 3, symbol: "SOLUSDT", side: "LONG", leverage: 8, size: 25, entry: 141.22, exit: 144.05, pnl: 70.75, closedAt: ago(130) },
    { id: 4, symbol: "BNBUSDT", side: "LONG", leverage: 5, size: 4, entry: 568.4, exit: 571.9, pnl: 14.0, closedAt: ago(260) },
    { id: 5, symbol: "XRPUSDT", side: "SHORT", leverage: 10, size: 3000, entry: 0.5321, exit: 0.5368, pnl: -14.1, closedAt: ago(60 * 22) },
    { id: 6, symbol: "BTCUSDT", side: "SHORT", leverage: 10, size: 0.04, entry: 62510.0, exit: 61980.0, pnl: 21.2, closedAt: ago(60 * 27) },
    { id: 7, symbol: "DOGEUSDT", side: "LONG", leverage: 6, size: 40000, entry: 0.1094, exit: 0.1081, pnl: -52.0, closedAt: ago(60 * 50) },
  ],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function useDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    await sleep(700); // имитация сетевого запроса

    // Имитация движения рынка: нереализованный PNL «дышит»
    const drift = Math.round((Math.random() - 0.5) * 60 * 100) / 100;
    const unrealized = Math.round((BASE.unrealizedPnl + drift) * 100) / 100;
    setData({
      ...BASE,
      unrealizedPnl: unrealized,
      balance: Math.round((BASE.balance + drift) * 100) / 100,
    });
    setUpdatedAt(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, updatedAt, refresh: load };
}
