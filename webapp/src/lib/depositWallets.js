/** Receiving addresses from the owner. */
export const DEPOSIT_WALLETS = {
  bep20: "0x9A8f5a769E497e865a1c51179f8A9be1aBfA62a8",
  erc20: "0x9A8f5a769E497e865a1c51179f8A9be1aBfA62a8",
  trc20: "TFqgnafWUGYMgRKbCeahAkTZpqHTuPrMZw",
  sol: "7jaNmT29binqvTtpPA8F28EJYZSXdW9G1wpELFqwgNjr",
};

export const DEPOSIT_NETWORKS = [
  { id: "bep20", title: "USDT BEP20", chain: "BNB Smart Chain", hint: "Только активы сети BNB Smart Chain. Остальные будут потеряны." },
  { id: "erc20", title: "USDT ERC20", chain: "Ethereum", hint: "Только активы сети Ethereum. Остальные будут потеряны." },
  { id: "trc20", title: "USDT TRC20", chain: "TRON", hint: "Только активы сети TRON. Остальные будут потеряны." },
  { id: "sol", title: "Solana", chain: "Solana", hint: "Только активы сети Solana. Остальные будут потеряны." },
];
