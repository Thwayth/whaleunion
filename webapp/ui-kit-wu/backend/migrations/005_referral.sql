-- WhaleUnion Referral System
-- Append-only ledger, server-side attribution, lifetime cap.

CREATE SCHEMA IF NOT EXISTS referral;

CREATE TABLE referral.codes (
  telegram_id  bigint PRIMARY KEY CHECK (telegram_id > 0),
  code         text NOT NULL UNIQUE,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE referral.attributions (
  id              bigserial PRIMARY KEY,
  referee_id      bigint NOT NULL UNIQUE CHECK (referee_id > 0),
  referrer_id     bigint NOT NULL CHECK (referrer_id > 0),
  code            text NOT NULL,
  source          text,
  status          text NOT NULL DEFAULT 'registered'
                    CHECK (status IN ('registered','kyc_pending','kyc_approved','deposit_pending','review_pending','qualified','rejected')),
  kyc_status      text NOT NULL DEFAULT 'none'
                    CHECK (kyc_status IN ('none','pending','approved','rejected')),
  first_deposit_at timestamptz,
  qualified_at    timestamptz,
  rejected_reason text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT no_self CHECK (referee_id <> referrer_id)
);
CREATE INDEX attributions_referrer_idx ON referral.attributions (referrer_id, status);

CREATE TABLE referral.rewards (
  id              bigserial PRIMARY KEY,
  attribution_id  bigint NOT NULL UNIQUE REFERENCES referral.attributions(id),
  referrer_id     bigint NOT NULL,
  amount          numeric(38,6) NOT NULL CHECK (amount > 0),
  currency        text NOT NULL DEFAULT 'USDT',
  status          text NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','approved','credited','rejected','reversed')),
  idempotency_key text NOT NULL UNIQUE,
  credited_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE referral.ledger (
  id              bigserial PRIMARY KEY,
  telegram_id     bigint NOT NULL,
  kind            text NOT NULL CHECK (kind IN ('reward_credit','reward_reverse','withdrawal','adjustment')),
  amount          numeric(38,6) NOT NULL,
  currency        text NOT NULL DEFAULT 'USDT',
  reward_id       bigint REFERENCES referral.rewards(id),
  note            text,
  idempotency_key text NOT NULL UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_user_idx ON referral.ledger (telegram_id, created_at DESC);

CREATE TABLE referral.ambassador_apps (
  id           bigserial PRIMARY KEY,
  telegram_id  bigint NOT NULL,
  status       text NOT NULL DEFAULT 'applied'
                 CHECK (status IN ('applied','under_review','approved','rejected','suspended')),
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  decided_at   timestamptz
);

CREATE TABLE referral.config (
  key   text PRIMARY KEY,
  value text NOT NULL
);
INSERT INTO referral.config (key, value) VALUES
  ('reward_usdt', '20'),
  ('lifetime_cap_usdt', '500'),
  ('min_deposit_usdt', '10'),
  ('enabled', 'false'),
  ('attribution_days', '30')
ON CONFLICT DO NOTHING;

CREATE FUNCTION referral.lifetime_credited(p_tg bigint) RETURNS numeric
LANGUAGE sql STABLE AS $$
  SELECT coalesce(sum(amount), 0) FROM referral.ledger
   WHERE telegram_id = p_tg AND kind = 'reward_credit'
$$;

CREATE FUNCTION referral.available_balance(p_tg bigint) RETURNS numeric
LANGUAGE sql STABLE AS $$
  SELECT coalesce(sum(CASE kind
    WHEN 'reward_credit' THEN amount
    WHEN 'reward_reverse' THEN -amount
    WHEN 'withdrawal' THEN -amount
    WHEN 'adjustment' THEN amount
    ELSE 0 END), 0)
  FROM referral.ledger WHERE telegram_id = p_tg
$$;
