-- Пополнение любой монетой через NOWPayments: пользователю USDT, казне — XMR.

ALTER TABLE wallet.deposits DROP CONSTRAINT IF EXISTS deposits_network_check;
ALTER TABLE wallet.deposits ADD CONSTRAINT deposits_network_check
  CHECK (network IN ('bep20', 'erc20', 'trc20', 'sol', 'gateway'));

ALTER TABLE wallet.deposits DROP CONSTRAINT IF EXISTS deposits_source_check;
ALTER TABLE wallet.deposits ADD CONSTRAINT deposits_source_check
  CHECK (source IN ('chain', 'manual', 'gateway'));

CREATE TABLE IF NOT EXISTS wallet.gateway_settings (
  id               int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  payout_currency  text NOT NULL DEFAULT 'xmr',
  payout_address   text NOT NULL DEFAULT '',
  updated_at       timestamptz NOT NULL DEFAULT now(),
  updated_by       bigint
);
INSERT INTO wallet.gateway_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS wallet.gateway_payments (
  id               bigserial PRIMARY KEY,
  telegram_id      bigint NOT NULL CHECK (telegram_id > 0),
  deposit_id       bigint REFERENCES wallet.deposits (id),
  payment_id       text UNIQUE,
  order_id         text NOT NULL UNIQUE,
  pay_currency     text NOT NULL,
  price_amount     numeric(38,6) NOT NULL CHECK (price_amount > 0),
  pay_amount       numeric(38,18),
  pay_address      text,
  payin_extra_id   text,
  payment_status   text NOT NULL DEFAULT 'waiting',
  outcome_amount   numeric(38,18),
  outcome_currency text,
  actually_paid    numeric(38,18),
  purchase_id      text,
  raw              jsonb,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gateway_payments_user_idx
  ON wallet.gateway_payments (telegram_id, created_at DESC);
CREATE INDEX IF NOT EXISTS gateway_payments_deposit_idx
  ON wallet.gateway_payments (deposit_id);
