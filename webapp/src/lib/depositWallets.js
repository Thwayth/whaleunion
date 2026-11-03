/** Сети пополнения. Адреса казны приходят с API, не хранятся во фронте. */
export const DEPOSIT_NETWORKS = [
  { id: "bep20", title: "USDT BEP20", chain: "BNB Smart Chain", hint: "Только активы сети BNB Smart Chain. Остальные будут потеряны." },
  { id: "erc20", title: "USDT ERC20", chain: "Ethereum", hint: "Только активы сети Ethereum. Остальные будут потеряны." },
  { id: "trc20", title: "USDT TRC20", chain: "TRON", hint: "Только активы сети TRON. Остальные будут потеряны." },
  { id: "sol", title: "Solana", chain: "Solana", hint: "Только активы сети Solana. Остальные будут потеряны." },
];
