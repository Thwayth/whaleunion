-- История фитилей пролива (переживает reload Mini App и poll MEXC).
CREATE TABLE IF NOT EXISTS wu.spike_wicks (
  id bigserial PRIMARY KEY,
  asset text NOT NULL,
  started_at_ms bigint NOT NULL,
  peak_price double precision NOT NULL,
  from_price double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_spike_wicks_asset_time ON wu.spike_wicks (asset, started_at_ms DESC);
