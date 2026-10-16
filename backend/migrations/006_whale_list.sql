-- WhaleList: флаг на сервере + время последнего начисления.

ALTER TABLE wu.admin_overrides
  ADD COLUMN IF NOT EXISTS whale_list_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE wu.admin_overrides
  ADD COLUMN IF NOT EXISTS last_listing_accrual_at timestamptz;
