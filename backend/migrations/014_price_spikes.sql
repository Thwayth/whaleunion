-- Админ-пролив цены: общий для всех воркеров/инстансов.
CREATE TABLE IF NOT EXISTS wu.price_spikes (
  asset text PRIMARY KEY,
  payload jsonb NOT NULL,
  until_ms bigint NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_price_spikes_until ON wu.price_spikes (until_ms);
