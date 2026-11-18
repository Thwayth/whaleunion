/** JSON-ответы для headless smoke / скриншотов (без торговой логики). */

export const INIT_DATA =
  "query_id=1&user=%7B%22id%22%3A900001%2C%22first_name%22%3A%22Smoke%22%7D&auth_date=1700000000&hash=smoke";

const MOCK_BTC_FUT = {
  key: "futures:BTC",
  kind: "futures",
  base: "BTC",
  contractBase: "BTC",
  mult: 1,
  symbol: "BTCUSDT",
  name: "Bitcoin",
  group: "major",
  price: 95100,
  change: -1.2,
  step: 0.001,
  priceTick: 0.1,
  maxLeverage: 500,
  fromMexc: true,
  markPrice: 95100,
  high24: 96200,
  low24: 93800,
};

export function apiMocks({ theme = "ocean", consentOk = true } = {}) {
  return {
    "/api/me/ui-v2": { enabled: true, mode: "all" },
    "/api/me/settings": {
      settings: {
        theme,
        haptics: true,
        hideBalanceOnStart: false,
        notifyTrades: true,
        homePeriod: "24h",
      },
      consentOk,
      consentVersion: 1,
    },
    "/api/me/hello": { ok: true },
    "/api/me": {
      onboardingV2Completed: true,
      onboardingV2Version: 99,
      onboardingV2CurrentVersion: 99,
      balance: 12500.5,
    },
    "/api/me/balance": { available: 12500.5, total: 12500.5 },
    "/api/market/spikes": { spikes: {}, serverTime: Date.now(), wicks: [] },
    "/api/wallet/summary": {
      balance: { available: 12500.5, frozen: 0, deposited: 15000, bonus: 0 },
      networks: {
        deposit: ["trc20", "bep20"],
        withdraw: ["trc20", "bep20"],
      },
    },
    "/api/wallet": {
      balance: { available: 12500.5, deposited: 15000, pending_out: 0, bonus: 0 },
      withdraw: { min: 10, max: 50000, fee: 1, networks: ["trc20", "bep20"] },
      deposit: { min: 5, networks: ["trc20", "bep20"] },
      history: {
        total: 2,
        items: [
          { id: 101, kind: "deposit", amount: 1000, status: "done", network: "trc20", created_at: new Date().toISOString() },
          { id: 102, kind: "withdrawal", amount: 50, status: "pending", network: "trc20", created_at: new Date().toISOString() },
        ],
      },
    },
    "/api/gateway": { enabled: false, configured: false, currencies: [] },
    "/api/deposit-address/trc20": { address: "TSmokeDemoWalletAddress0001", network: "trc20" },
    "/api/deposit-address/bep20": { address: "0xSmokeDemoWallet0000000000000001", network: "bep20" },
    "/api/bot/status": { status: "idle", setups: [] },
    "/api/bot/session/active": { active: null },
    "/api/consent": { ok: true, consentVersion: 1 },
    "/api/bot/setups": {
      setups: [
        {
          id: "btc-long-1",
          symbol: "BTCUSDT",
          side: "LONG",
          price: 95100,
          change: -1.2,
          quoteVolume: 2_400_000_000,
          tpPct: 2.4,
          slPct: 1.1,
          leverage: 10,
          score: 0.88,
        },
        {
          id: "eth-short-1",
          symbol: "ETHUSDT",
          side: "SHORT",
          price: 2510,
          change: 0.8,
          quoteVolume: 1_100_000_000,
          tpPct: 2.1,
          slPct: 1.0,
          leverage: 15,
          score: 0.76,
        },
      ],
    },
    "/api/paper/state": {
      serverTime: Date.now(),
      state: {
        balances: {
          USDT: { available: "12500.50", locked: "0" },
          BTC: { available: "0.15", locked: "0" },
        },
        positions: [
          {
            id: "p1",
            instrument: "BTC-USDT-PERP",
            base: "BTC",
            contractSize: 1,
            side: "long",
            leverage: 10,
            margin: "95",
            qty: "0.01",
            entry: "95000",
            liq: "85000",
            tp: null,
            sl: null,
            openFee: "0.5",
            openedAt: new Date().toISOString(),
          },
        ],
        orders: [],
        history: [
          {
            id: "h1",
            type: "fut_close",
            symbol: "BTCUSDT",
            side: "long",
            leverage: 10,
            entry: "95000",
            exit: "95120",
            pnl: "12.5",
            reason: "manual",
            closedAt: new Date().toISOString(),
          },
        ],
      },
    },
    "/api/me/balance-history": {
      points: [
        { t: Date.now() - 86400000 * 6, v: 11800 },
        { t: Date.now() - 86400000 * 3, v: 12100 },
        { t: Date.now(), v: 12500.5 },
      ],
      source: "snapshots",
    },
    "/api/bot/history": { sessions: [] },
    "/api/market/mexc": {
      futures: { major: [MOCK_BTC_FUT], meme: [] },
      spot: { major: [{ ...MOCK_BTC_FUT, key: "spot:BTC", kind: "spot", maxLeverage: 1 }], meme: [] },
      source: "mock",
      serverTime: Date.now(),
    },
    "/api/market/mexc/depth": {
      asks: [
        { price: 95120, size: 1.2 },
        { price: 95130, size: 0.8 },
      ],
      bids: [
        { price: 95100, size: 1.5 },
        { price: 95090, size: 2 },
      ],
      lastPrice: 95110,
    },
    "/api/market/mexc/trades": {
      items: [{ price: 95110, qty: 0.01, side: "buy", time: Date.now() }],
    },
    "/api/me/override": { ok: true },
    "/api/admin/me": { admin: false },
    "/api/me/onboarding/event": { ok: true },
    "/api/me/onboarding/complete": { ok: true },
    "/api/referral/summary": { code: "SMOKE", invited: 3, earned: 120 },
    "/api/referral": {
      code: "WU-SMOKE",
      link: "https://t.me/WhaleUniobot?start=r_smoke",
      invited: 3,
      qualified: 2,
      earned: 120.5,
      pending: 15,
      ambassador: false,
    },
    "/api/mexc/symbols": { symbols: [] },
  };
}