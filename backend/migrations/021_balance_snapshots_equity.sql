-- Снимки equity отдельно от legacy usdt_balance (только available USDT).

ALTER TABLE wu.balance_snapshots
  ADD COLUMN IF NOT EXISTS equity numeric(24, 8);

CREATE INDEX IF NOT EXISTS balance_snapshots_account_equity_time
  ON wu.balance_snapshots (account_id, captured_at DESC)
  WHERE equity IS NOT NULL;