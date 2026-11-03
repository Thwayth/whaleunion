-- Казна пополнений: адреса задаёт админ (или env DEPOSIT_ADDRESS_*), не хардкод в репозитории.

CREATE TABLE IF NOT EXISTS wallet.treasury (
  network    text PRIMARY KEY CHECK (network IN ('bep20', 'erc20', 'trc20', 'sol')),
  address    text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by bigint
);
