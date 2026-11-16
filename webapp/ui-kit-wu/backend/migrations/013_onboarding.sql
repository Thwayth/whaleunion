-- Онбординг мини-приложения (v10): один раз на аккаунт на сервере.

ALTER TABLE wu.users
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS onboarding_version integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN wu.users.onboarding_completed_at IS 'NULL — показать карусель обучения';
COMMENT ON COLUMN wu.users.onboarding_version IS 'Версия пройденного онбординга';
