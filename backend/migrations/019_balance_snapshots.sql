-- Почасовые снимки доступного USDT на paper-счёте (для графика баланса на главной).

CREATE TABLE IF NOT EXISTS wu.balance_snapshots (
  id bigserial PRIMARY KEY,
  account_id bigint NOT NULL REFERENCES wu.accounts (id) ON DELETE CASCADE,
  captured_at timestamptz NOT NULL DEFAULT now(),
  usdt_balance numeric(24, 8) NOT NULL
);

CREATE INDEX IF NOT EXISTS balance_snapshots_account_time
  ON wu.balance_snapshots (account_id, captured_at DESC);