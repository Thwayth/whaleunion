-- Настройки UI v2 и согласие (добавляющие колонки).

ALTER TABLE wu.users
  ADD COLUMN IF NOT EXISTS user_settings jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE wu.users
  ADD COLUMN IF NOT EXISTS consent_version integer NOT NULL DEFAULT 0;

ALTER TABLE wu.users
  ADD COLUMN IF NOT EXISTS consent_accepted_at timestamptz;

COMMENT ON COLUMN wu.users.user_settings IS 'theme, haptics, hideBalanceOnStart, notifyTrades, homePeriod, …';
COMMENT ON COLUMN wu.users.consent_version IS 'Версия принятых юридических условий';