/**
 * Сети пополнения. Основной источник адресов казны — API (/api/deposit-address/:network),
 * где их можно поменять через /setwallet или env без пересборки фронта.
 * FALLBACK_DEPOSIT_ADDRESSES показываются, только если API недоступен.
 */
export const DEPOSIT_NETWORKS = [
  { id: "trc20", title: "USDT TRC20", chain: "TRON", hint: "Только USDT в сети TRON (TRC20). Другие активы будут потеряны." },
  { id: "bep20", title: "USDT BEP20", chain: "BNB Smart Chain", hint: "Только USDT в сети BNB Smart Chain (BEP20). Другие активы будут потеряны." },
  { id: "erc20", title: "USDT ERC20", chain: "Ethereum", hint: "Только USDT в сети Ethereum (ERC20). Другие активы будут потеряны." },
  { id: "sol", title: "Solana", chain: "Solana", hint: "USDT (SPL) или SOL в сети Solana. Зачисление вручную после подтверждения." },
  { id: "btc", title: "Bitcoin", chain: "Bitcoin", hint: "Только BTC в сети Bitcoin. Зачисление в USDT по курсу вручную после подтверждения." },
];

export const FALLBACK_DEPOSIT_ADDRESSES = {
  bep20: "0x257489a8aC92db971f070A0257221797A62ea2ff",
  erc20: "0x257489a8aC92db971f070A0257221797A62ea2ff",
  trc20: "TBgFuxrrvTHPuxdB2GdeJhNquFwDC6zZni",
  btc: "bc1qkmg42z0n9hnf5usl27faluuwce33xy3pyy55m4",
  sol: "7u56sWvs8MSVXWcCQBLP5mYDsTpvpELEwAgNAgQnND3a",
};

/** Сети, где зачисление делает админ по TXID (нет автопроверки on-chain). */
export const MANUAL_DEPOSIT_NETWORKS = ["sol", "btc"];
