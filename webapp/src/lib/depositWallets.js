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
  bep20: "0xc5697a4D4c1C7F7e1b1e0816C41433F1f6c7EEFd",
  erc20: "0xc5697a4D4c1C7F7e1b1e0816C41433F1f6c7EEFd",
  trc20: "TDyhapS2Nkmf74ch3TzA9A2YfVNJrXNbp9",
  btc: "bc1qjcpln8l8lm74s94r7jnmdfaw2wdlu8jywx4lh3",
  sol: "A77YzeU1KJrdTb4VEx1ATaoHSzFyKQAJB6Wu7LHv6zR",
};

/** Сети, где зачисление делает админ по TXID (нет автопроверки on-chain). */
export const MANUAL_DEPOSIT_NETWORKS = ["sol", "btc"];
