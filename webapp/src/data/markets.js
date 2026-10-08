// Тестовые рыночные данные. На следующем этапе: цены — публичный API биржи,
// балансы и активы — с аккаунта пользователя через его API-ключ.

export const FUTURES_PAIRS = [
  { symbol: "BTCUSDT", base: "BTC", price: 62180.4, change: 1.84, step: 0.001, maxLeverage: 125 },
  { symbol: "ETHUSDT", base: "ETH", price: 2455.6, change: -0.62, step: 0.01, maxLeverage: 100 },
  { symbol: "SOLUSDT", base: "SOL", price: 143.18, change: 3.21, step: 0.1, maxLeverage: 75 },
  { symbol: "BNBUSDT", base: "BNB", price: 570.2, change: 0.48, step: 0.01, maxLeverage: 75 },
  { symbol: "XRPUSDT", base: "XRP", price: 0.5342, change: -1.15, step: 1, maxLeverage: 75 },
];

export const SPOT_PAIRS = [
  { symbol: "BTCUSDT", base: "BTC", price: 62174.9, change: 1.81, step: 0.00001 },
  { symbol: "ETHUSDT", base: "ETH", price: 2455.1, change: -0.6, step: 0.0001 },
  { symbol: "SOLUSDT", base: "SOL", price: 143.12, change: 3.18, step: 0.01 },
  { symbol: "TONUSDT", base: "TON", price: 5.21, change: 2.4, step: 0.01 },
];

// Демо-баланс фьючерсного кошелька (используется для % от доступного)
export const DEMO_AVAILABLE_USDT = 8420.5;

// Демо-активы на бирже (показываются в «Активах», когда подключён ключ)
export const DEMO_EXCHANGE_ASSETS = [
  { symbol: "USDT", name: "Tether", amount: 8420.5, usd: 8420.5 },
  { symbol: "BTC", name: "Bitcoin", amount: 0.0412, usd: 2561.83 },
  { symbol: "ETH", name: "Ethereum", amount: 0.52, usd: 1276.91 },
  { symbol: "SOL", name: "Solana", amount: 1.54, usd: 220.5 },
];

// Сети для кошелька: нативная монета и публичный обозреватель
export const CHAINS = {
  1: { name: "Ethereum", symbol: "ETH", explorer: "https://etherscan.io/address/" },
  56: { name: "BNB Chain", symbol: "BNB", explorer: "https://bscscan.com/address/" },
  137: { name: "Polygon", symbol: "POL", explorer: "https://polygonscan.com/address/" },
  42161: { name: "Arbitrum One", symbol: "ETH", explorer: "https://arbiscan.io/address/" },
  8453: { name: "Base", symbol: "ETH", explorer: "https://basescan.org/address/" },
};

export const chainInfo = (id) => CHAINS[id] ?? { name: `Сеть ${id}`, symbol: "ETH", explorer: null };
