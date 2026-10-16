-- WhaleUnion — кошелёк реальных USDT: пополнения, выводы, история.
--
-- Принципы:
--   • Реальные деньги живут в схеме wallet и НИКОГДА не смешиваются с книгой paper
--     (инвариант «изоляция книг» из ARCHITECTURE.md). Вывести можно только то,
--     что реально пришло на адрес, а не тренировочную прибыль.
--   • Баланс не хранится: доступно = Σ зачисленных пополнений − Σ выплаченных
--     выводов − Σ выводов в обработке.
--   • Одна on-chain транзакция зачисляется не более одного раза (UNIQUE network+tx_hash).
--   • Операции одного пользователя сериализуются advisory-lock'ом, поэтому
--     два одновременных вывода не могут увести баланс в минус.
--   • Ошибки для пользователя — SQLSTATE WU4xx (их переводит wu_api.db.translate).

CREATE SCHEMA IF NOT EXISTS wallet;

CREATE TABLE wallet.deposits (
  id           bigserial PRIMARY KEY,
  telegram_id  bigint NOT NULL CHECK (telegram_id > 0),
  network      text NOT NULL CHECK (network IN ('bep20', 'erc20', 'trc20', 'sol')),
  requested    numeric(38,6) NOT NULL CHECK (requested > 0),
  amount       numeric(38,6) NOT NULL CHECK (amount > 0),     -- точная сумма к оплате (с «хвостом»)
  tail         integer NOT NULL DEFAULT 0 CHECK (tail BETWEEN 0 AND 999),
  address      text NOT NULL,
  status       text NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'credited', 'expired', 'cancelled')),
  source       text NOT NULL DEFAULT 'chain' CHECK (source IN ('chain', 'manual')),
  tx_hash      text,
  note         text,
  credited_by  bigint,                                         -- Telegram ID админа для ручного зачисления
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  credited_at  timestamptz,
  CONSTRAINT deposits_tx_once UNIQUE (network, tx_hash),
  CONSTRAINT deposits_credited CHECK ((status = 'credited') = (credited_at IS NOT NULL))
);
CREATE INDEX deposits_user_idx ON wallet.deposits (telegram_id, created_at DESC);
CREATE INDEX deposits_open_idx ON wallet.deposits (network, amount) WHERE status IN ('pending', 'expired');

CREATE TABLE wallet.withdrawals (
  id              bigserial PRIMARY KEY,
  telegram_id     bigint NOT NULL CHECK (telegram_id > 0),
  network         text NOT NULL CHECK (network IN ('bep20', 'erc20', 'trc20', 'sol')),
  amount          numeric(38,6) NOT NULL CHECK (amount > 0),   -- списывается с баланса
  fee             numeric(38,6) NOT NULL DEFAULT 0 CHECK (fee >= 0),
  address         text NOT NULL,
  status          text NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'paid', 'rejected', 'cancelled')),
  tx_hash         text,
  reason          text,
  idempotency_key text NOT NULL UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  decided_at      timestamptz,
  decided_by      bigint,
  CONSTRAINT withdrawals_fee_lt_amount CHECK (fee < amount),
  CONSTRAINT withdrawals_decided CHECK ((status = 'pending') = (decided_at IS NULL))
);
CREATE INDEX withdrawals_user_idx ON wallet.withdrawals (telegram_id, created_at DESC);
CREATE INDEX withdrawals_pending_idx ON wallet.withdrawals (created_at) WHERE status = 'pending';

-- ============================================================ служебное

CREATE FUNCTION wallet._lock_user(p_tg bigint) RETURNS void LANGUAGE sql AS $$
  SELECT pg_advisory_xact_lock(hashtextextended('wallet:user:' || p_tg, 0))
$$;

CREATE FUNCTION wallet._lock_network(p_network text) RETURNS void LANGUAGE sql AS $$
  SELECT pg_advisory_xact_lock(hashtextextended('wallet:net:' || p_network, 0))
$$;

-- ============================================================ баланс

CREATE FUNCTION wallet.balance(p_tg bigint)
RETURNS TABLE (deposited numeric, withdrawn numeric, pending_out numeric, available numeric)
LANGUAGE sql STABLE AS $$
  WITH d AS (SELECT coalesce(sum(amount), 0) AS v FROM wallet.deposits
              WHERE telegram_id = p_tg AND status = 'credited'),
       w AS (SELECT coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0) AS paid,
                    coalesce(sum(amount) FILTER (WHERE status = 'pending'), 0) AS pend
               FROM wallet.withdrawals WHERE telegram_id = p_tg)
  SELECT d.v, w.paid, w.pend, d.v - w.paid - w.pend FROM d, w
$$;

-- ============================================================ пополнения

-- Новая заявка: к сумме добавляется уникальный «хвост» 0.001…0.999, чтобы
-- входящий перевод однозначно указывал на заявку. Сумма не повторяется среди
-- открытых и недавно истёкших заявок этой сети (поздняя оплата тоже найдёт своего владельца).
CREATE FUNCTION wallet.create_deposit(p_tg bigint, p_network text, p_requested numeric,
                                      p_address text, p_ttl_seconds int)
RETURNS wallet.deposits LANGUAGE plpgsql AS $$
DECLARE v_tail int; v_amount numeric; v_row wallet.deposits;
BEGIN
  IF p_requested IS NULL OR p_requested < 1 THEN
    RAISE EXCEPTION 'Минимальная сумма пополнения — 1 USDT' USING ERRCODE = 'WU400';
  END IF;
  IF p_requested > 100000 THEN
    RAISE EXCEPTION 'Максимум 100 000 USDT за одну заявку' USING ERRCODE = 'WU400';
  END IF;
  IF trunc(p_requested, 2) <> p_requested THEN
    RAISE EXCEPTION 'Не больше 2 знаков после запятой' USING ERRCODE = 'WU400';
  END IF;

  PERFORM wallet._lock_network(p_network);
  UPDATE wallet.deposits SET status = 'expired'
   WHERE status = 'pending' AND expires_at <= now();

  -- не больше 3 открытых заявок у пользователя
  IF (SELECT count(*) FROM wallet.deposits
       WHERE telegram_id = p_tg AND status = 'pending') >= 3 THEN
    RAISE EXCEPTION 'У тебя уже 3 открытые заявки. Оплати или отмени одну из них' USING ERRCODE = 'WU409';
  END IF;

  FOR v_tail IN 1..999 LOOP
    v_amount := p_requested + v_tail / 1000.0;
    IF NOT EXISTS (
      SELECT 1 FROM wallet.deposits
       WHERE network = p_network AND amount = v_amount
         AND (status = 'pending' OR (status = 'expired' AND expires_at > now() - interval '24 hours'))
    ) THEN
      INSERT INTO wallet.deposits (telegram_id, network, requested, amount, tail, address, expires_at)
      VALUES (p_tg, p_network, p_requested, v_amount, v_tail, p_address,
              now() + make_interval(secs => p_ttl_seconds))
      RETURNING * INTO v_row;
      RETURN v_row;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'Слишком много открытых заявок на эту сумму, попробуй другую' USING ERRCODE = 'WU409';
END $$;

CREATE FUNCTION wallet.expire_deposits() RETURNS int LANGUAGE sql AS $$
  WITH x AS (UPDATE wallet.deposits SET status = 'expired'
              WHERE status = 'pending' AND expires_at <= now() RETURNING 1)
  SELECT count(*)::int FROM x
$$;

CREATE FUNCTION wallet.cancel_deposit(p_id bigint, p_tg bigint) RETURNS wallet.deposits
LANGUAGE plpgsql AS $$
DECLARE v_row wallet.deposits;
BEGIN
  UPDATE wallet.deposits SET status = 'cancelled'
   WHERE id = p_id AND telegram_id = p_tg AND status = 'pending'
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Заявка уже не активна' USING ERRCODE = 'WU409';
  END IF;
  RETURN v_row;
END $$;

-- Входящий перевод из блокчейна → зачислить подходящую заявку (или NULL).
-- Перевод должен быть сделан не раньше создания заявки (минус 2 минуты на часы).
-- Подходят открытые заявки и истёкшие не более суток назад (поздняя оплата).
CREATE FUNCTION wallet.match_deposit(p_network text, p_tx text, p_amount numeric, p_tx_time timestamptz)
RETURNS wallet.deposits LANGUAGE plpgsql AS $$
DECLARE v_row wallet.deposits;
BEGIN
  IF p_tx IS NULL OR p_tx = '' THEN RETURN NULL; END IF;
  PERFORM wallet._lock_network(p_network);
  IF EXISTS (SELECT 1 FROM wallet.deposits WHERE network = p_network AND tx_hash = p_tx) THEN
    RETURN NULL;   -- уже зачислено
  END IF;

  SELECT * INTO v_row FROM wallet.deposits
   WHERE network = p_network AND amount = p_amount
     AND (status = 'pending' OR (status = 'expired' AND expires_at > now() - interval '24 hours'))
     AND created_at <= coalesce(p_tx_time, now()) + interval '2 minutes'
   ORDER BY (status = 'pending') DESC, created_at DESC
   LIMIT 1
   FOR UPDATE;
  IF v_row.id IS NULL THEN RETURN NULL; END IF;

  UPDATE wallet.deposits
     SET status = 'credited', tx_hash = p_tx, credited_at = now()
   WHERE id = v_row.id
  RETURNING * INTO v_row;
  RETURN v_row;
END $$;

-- Ручное зачисление админом (например, перевод без хвоста или в сети без автопроверки).
CREATE FUNCTION wallet.manual_credit(p_tg bigint, p_amount numeric, p_network text,
                                     p_tx text, p_note text, p_admin bigint)
RETURNS wallet.deposits LANGUAGE plpgsql AS $$
DECLARE v_row wallet.deposits;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR trunc(p_amount, 6) <> p_amount THEN
    RAISE EXCEPTION 'Неверная сумма' USING ERRCODE = 'WU400';
  END IF;
  IF p_tx IS NOT NULL AND EXISTS (SELECT 1 FROM wallet.deposits WHERE network = p_network AND tx_hash = p_tx) THEN
    RAISE EXCEPTION 'Эта транзакция уже зачислена' USING ERRCODE = 'WU409';
  END IF;
  PERFORM wallet._lock_user(p_tg);
  INSERT INTO wallet.deposits (telegram_id, network, requested, amount, address, status, source,
                               tx_hash, note, credited_by, expires_at, credited_at)
  VALUES (p_tg, p_network, p_amount, p_amount, '-', 'credited', 'manual',
          p_tx, p_note, p_admin, now(), now())
  RETURNING * INTO v_row;
  RETURN v_row;
END $$;

-- ============================================================ выводы

-- Заявка на вывод. Сумма сразу резервируется (уменьшает «доступно»).
-- Повтор с тем же ключом возвращает уже созданную заявку.
CREATE FUNCTION wallet.request_withdrawal(p_tg bigint, p_key text, p_network text, p_amount numeric,
                                          p_fee numeric, p_address text, p_min numeric)
RETURNS wallet.withdrawals LANGUAGE plpgsql AS $$
DECLARE v_row wallet.withdrawals; v_avail numeric;
BEGIN
  PERFORM wallet._lock_user(p_tg);

  SELECT * INTO v_row FROM wallet.withdrawals WHERE idempotency_key = p_key;
  IF FOUND THEN
    IF v_row.telegram_id <> p_tg THEN
      RAISE EXCEPTION 'Ключ идемпотентности уже использован' USING ERRCODE = 'WU409';
    END IF;
    RETURN v_row;
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR trunc(p_amount, 6) <> p_amount THEN
    RAISE EXCEPTION 'Неверная сумма' USING ERRCODE = 'WU400';
  END IF;
  IF p_amount < p_min THEN
    RAISE EXCEPTION 'Минимальная сумма вывода — % USDT', p_min USING ERRCODE = 'WU400';
  END IF;
  IF p_fee >= p_amount THEN
    RAISE EXCEPTION 'Сумма должна быть больше комиссии сети (% USDT)', p_fee USING ERRCODE = 'WU400';
  END IF;
  IF (SELECT count(*) FROM wallet.withdrawals WHERE telegram_id = p_tg AND status = 'pending') >= 3 THEN
    RAISE EXCEPTION 'Уже есть 3 заявки на вывод в обработке' USING ERRCODE = 'WU409';
  END IF;

  SELECT available INTO v_avail FROM wallet.balance(p_tg);
  IF v_avail < p_amount THEN
    RAISE EXCEPTION 'Недостаточно средств: доступно % USDT', trim_scale(v_avail) USING ERRCODE = 'WU402';
  END IF;

  INSERT INTO wallet.withdrawals (telegram_id, network, amount, fee, address, idempotency_key)
  VALUES (p_tg, p_network, p_amount, p_fee, p_address, p_key)
  RETURNING * INTO v_row;
  RETURN v_row;
END $$;

-- Решение админа: paid (выплачено, можно с tx hash) или rejected (средства возвращаются).
CREATE FUNCTION wallet.decide_withdrawal(p_id bigint, p_status text, p_tx text, p_reason text, p_admin bigint)
RETURNS wallet.withdrawals LANGUAGE plpgsql AS $$
DECLARE v_row wallet.withdrawals;
BEGIN
  IF p_status NOT IN ('paid', 'rejected') THEN
    RAISE EXCEPTION 'Неверный статус' USING ERRCODE = 'WU400';
  END IF;
  SELECT * INTO v_row FROM wallet.withdrawals WHERE id = p_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Заявка не найдена' USING ERRCODE = 'WU404';
  END IF;
  PERFORM wallet._lock_user(v_row.telegram_id);
  UPDATE wallet.withdrawals
     SET status = p_status, tx_hash = nullif(p_tx, ''), reason = nullif(p_reason, ''),
         decided_at = now(), decided_by = p_admin
   WHERE id = p_id AND status = 'pending'
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Заявка уже обработана' USING ERRCODE = 'WU409';
  END IF;
  RETURN v_row;
END $$;

-- Пользователь отменяет свою заявку, пока её не обработали.
CREATE FUNCTION wallet.cancel_withdrawal(p_id bigint, p_tg bigint) RETURNS wallet.withdrawals
LANGUAGE plpgsql AS $$
DECLARE v_row wallet.withdrawals;
BEGIN
  PERFORM wallet._lock_user(p_tg);
  UPDATE wallet.withdrawals
     SET status = 'cancelled', decided_at = now(), decided_by = p_tg
   WHERE id = p_id AND telegram_id = p_tg AND status = 'pending'
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Заявку уже нельзя отменить' USING ERRCODE = 'WU409';
  END IF;
  RETURN v_row;
END $$;

-- ============================================================ история

-- Пополнения (зачисленные и ожидающие оплаты) и все выводы, новые сверху.
-- Истёкшие и отменённые заявки на пополнение не показываются — это не движение денег.
CREATE FUNCTION wallet.history(p_tg bigint, p_limit int DEFAULT 10, p_offset int DEFAULT 0)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM wallet.deposits WHERE telegram_id = p_tg AND status IN ('credited', 'pending'))
           + (SELECT count(*) FROM wallet.withdrawals WHERE telegram_id = p_tg),
    'items', coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.ts DESC, h.id DESC) FROM (
      SELECT * FROM (
        SELECT 'deposit' AS kind, id, network, amount, 0::numeric AS fee, status, source,
               tx_hash, address, NULL::text AS reason, coalesce(credited_at, created_at) AS ts, expires_at
          FROM wallet.deposits WHERE telegram_id = p_tg AND status IN ('credited', 'pending')
        UNION ALL
        SELECT 'withdrawal', id, network, amount, fee, status, NULL,
               tx_hash, address, reason, created_at, NULL
          FROM wallet.withdrawals WHERE telegram_id = p_tg
      ) u ORDER BY ts DESC, id DESC LIMIT p_limit OFFSET p_offset) h), '[]'::jsonb)
  )
$$;
