// Состояние подключений пользователя: биржа (по API-ключу) и/или свой кошелёк.
//
// Безопасность:
//  • Секрет API-ключа НИКОГДА не сохраняется в браузере (ни localStorage, ни state после сохранения).
//    На этом этапе храним только биржу и маску ключа. На следующем этапе ключ уйдёт
//    на сервер по HTTPS вместе с подписью initData и будет зашифрован там.
//  • Для кошелька храним только публичный адрес. Приватного ключа у нас нет и быть не может.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "wu.connections.v1";

// Поддерживаемые биржи (testnet — есть ли у биржи тестовая среда для API)
const EXCHANGES = {
  binance: { id: "binance", name: "Binance", product: "Binance Futures", testnet: true },
  bybit: { id: "bybit", name: "Bybit", product: "Bybit Derivatives", testnet: true },
  mexc: { id: "mexc", name: "MEXC", product: "MEXC Futures", testnet: false },
  bingx: { id: "bingx", name: "BingX", product: "BingX Perpetual", testnet: false },
  bitunix: { id: "bitunix", name: "Bitunix", product: "Bitunix Futures", testnet: false },
};

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function save(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* приватный режим / хранилище недоступно — работаем без сохранения */
  }
}

/** "AbCdEf...xyz9" — первые 4 и последние 4 символа. */
export const maskKey = (key) => (key.length > 10 ? `${key.slice(0, 4)}••••${key.slice(-4)}` : "••••");

/** "0x1234…abcd" */
export const shortAddress = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

const Ctx = createContext(null);

export function ConnectionProvider({ children }) {
  const saved = loadSaved();
  const [exchange, setExchange] = useState(saved.exchange ?? null);
  const [wallet, setWallet] = useState(saved.wallet ?? null);

  // Сохраняем только публичные данные
  useEffect(() => {
    save({ exchange, wallet: wallet && { address: wallet.address, chainId: wallet.chainId, via: wallet.via } });
  }, [exchange, wallet]);

  const connectExchange = useCallback(({ exchangeId, apiKey, testnet }) => {
    const ex = EXCHANGES[exchangeId];
    setExchange({
      id: ex.id,
      name: ex.name,
      product: ex.product,
      keyMasked: maskKey(apiKey),
      testnet: Boolean(testnet),
      connectedAt: new Date().toISOString(),
      demo: true, // ключ пока не проверен сервером
    });
  }, []);

  const disconnectExchange = useCallback(() => setExchange(null), []);
  const connectWallet = useCallback((w) => setWallet(w), []);
  const disconnectWallet = useCallback(() => setWallet(null), []);

  const value = useMemo(
    () => ({ exchange, wallet, connectExchange, disconnectExchange, connectWallet, disconnectWallet }),
    [exchange, wallet, connectExchange, disconnectExchange, connectWallet, disconnectWallet]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConnections() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useConnections вне ConnectionProvider");
  return ctx;
}

export { EXCHANGES };
