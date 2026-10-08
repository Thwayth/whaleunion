-- WhaleUnion Core — Phase 1: аккаунты, double-entry ledger, paper-исполнение.
--
-- Принципы:
--   • Баланс = сумма проводок (ΣC − ΣD). Колонка ledger_accounts.balance — кэш,
--     который меняется ТОЛЬКО внутри wu._post() (триггер блокирует иное).
--   • Проводки и журнальные транзакции неизменяемы (UPDATE/DELETE запрещены).
--   • В каждой транзакции ΣD = ΣC по каждому активу (проверка + отложенный триггер).
--   • Пользовательские счета не могут уйти в минус (CHECK), операции одного счёта
--     сериализуются advisory-lock'ом.
--   • LIVE выключен на уровне схемы: accounts.book = 'paper'.
--   • Цену передаёт серверный оракул (Python), никогда не клиент.

CREATE SCHEMA IF NOT EXISTS wu;

-- ============================================================ справочники

CREATE TABLE wu.assets (
  code  text PRIMARY KEY CHECK (code ~ '^[A-Z0-9]{2,12}$'),
  scale smallint NOT NULL CHECK (scale BETWEEN 0 AND 18)
);

CREATE TABLE wu.instruments (
  symbol        text PRIMARY KEY,                    -- BTC-USDT | BTC-USDT-PERP | 1000PEPE-USDT-PERP
  kind          text NOT NULL CHECK (kind IN ('spot', 'perp')),
  base          text NOT NULL REFERENCES wu.assets(code),
  quote         text NOT NULL REFERENCES wu.assets(code),
  contract_size numeric(38,18) NOT NULL DEFAULT 1 CHECK (contract_size > 0),
  qty_step      numeric(38,18) NOT NULL CHECK (qty_step > 0),
  min_notional  numeric(38,18) NOT NULL CHECK (min_notional >= 0),
  max_leverage  integer NOT NULL DEFAULT 1 CHECK (max_leverage >= 1),
  status        text NOT NULL DEFAULT 'trading' CHECK (status IN ('trading', 'halted')),
  CHECK (kind = 'perp' OR max_leverage = 1),
  CHECK (kind = 'perp' OR contract_size = 1)
);

-- ============================================================ пользователи и счета

CREATE TABLE wu.users (
  id           bigserial PRIMARY KEY,
  telegram_id  bigint NOT NULL UNIQUE CHECK (telegram_id > 0),
  username     text,
  first_name   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE wu.accounts (
  id         bigserial PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES wu.users(id),
  book       text NOT NULL CHECK (book IN ('paper', 'live')),
  status     text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, book),
  -- ГЕЙТ: LIVE выключен. Снимается отдельной миграцией только после фазы 5 (custody + compliance).
  CONSTRAINT accounts_live_disabled CHECK (book = 'paper')
);

-- Стартовый тренировочный портфель
CREATE TABLE wu.paper_defaults (
  asset  text PRIMARY KEY REFERENCES wu.assets(code),
  amount numeric(38,18) NOT NULL CHECK (amount > 0)
);

-- ============================================================ ledger

CREATE TABLE wu.ledger_accounts (
  id         bigserial PRIMARY KEY,
  book       text NOT NULL CHECK (book IN ('paper', 'live')),
  account_id bigint REFERENCES wu.accounts(id),
  asset      text NOT NULL REFERENCES wu.assets(code),
  kind       text NOT NULL CHECK (kind IN ('available', 'locked', 'margin',
                                           'system_issuance', 'system_counterparty', 'system_fees')),
  balance    numeric(38,18) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT la_unique UNIQUE NULLS NOT DISTINCT (book, account_id, asset, kind),
  -- системные счета без владельца, пользовательские — с владельцем
  CONSTRAINT la_owner CHECK ((account_id IS NULL) = (kind LIKE 'system\_%')),
  -- пользовательские счета никогда не отрицательны (последний рубеж против гонок и ошибок)
  CONSTRAINT la_non_negative CHECK (kind LIKE 'system\_%' OR balance >= 0)
);

CREATE TABLE wu.ledger_transactions (
  id         bigserial PRIMARY KEY,
  book       text NOT NULL CHECK (book IN ('paper', 'live')),
  account_id bigint REFERENCES wu.accounts(id),
  kind       text NOT NULL,       -- paper_fund | paper_defund | paper_reset | swap | spot_trade | perp_open | perp_close | perp_liquidation
  operation_key text,             -- idempotency key операции, породившей проводку
  meta       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_tx_account_idx ON wu.ledger_transactions (account_id, created_at DESC);

CREATE TABLE wu.ledger_entries (
  id                bigserial PRIMARY KEY,
  tx_id             bigint NOT NULL REFERENCES wu.ledger_transactions(id),
  ledger_account_id bigint NOT NULL REFERENCES wu.ledger_accounts(id),
  asset             text NOT NULL REFERENCES wu.assets(code),
  side              char(1) NOT NULL CHECK (side IN ('D', 'C')),
  amount            numeric(38,18) NOT NULL CHECK (amount > 0),
  memo              text NOT NULL,  -- reserve | fill | fee | margin | release | pnl | fund | defund | reset
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_entries_la_idx ON wu.ledger_entries (ledger_account_id, id);
CREATE INDEX ledger_entries_tx_idx ON wu.ledger_entries (tx_id);

-- Идемпотентность и журнал операций пользователя (= история в UI)
CREATE TABLE wu.operations (
  account_id      bigint NOT NULL REFERENCES wu.accounts(id),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 100),
  op              text NOT NULL,
  request_hash    text NOT NULL,
  result          jsonb NOT NULL,
  ledger_tx_id    bigint REFERENCES wu.ledger_transactions(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, idempotency_key)
);
CREATE INDEX operations_history_idx ON wu.operations (account_id, created_at DESC);

-- ============================================================ торговля

CREATE TABLE wu.orders (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id   bigint NOT NULL REFERENCES wu.accounts(id),
  instrument   text NOT NULL REFERENCES wu.instruments(symbol),
  side         text NOT NULL CHECK (side IN ('buy', 'sell')),
  type         text NOT NULL CHECK (type IN ('market', 'limit')),
  intent       text NOT NULL CHECK (intent IN ('spot', 'open', 'close')),
  qty          numeric(38,18) NOT NULL CHECK (qty > 0),
  limit_price  numeric(38,18) CHECK (limit_price > 0),
  status       text NOT NULL CHECK (status IN ('filled', 'rejected', 'cancelled')),
  filled_qty   numeric(38,18) NOT NULL DEFAULT 0,
  avg_price    numeric(38,18),
  fee          numeric(38,18) NOT NULL DEFAULT 0,
  operation_key text NOT NULL,
  ledger_tx_id bigint REFERENCES wu.ledger_transactions(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, operation_key, intent)
);
CREATE INDEX orders_account_idx ON wu.orders (account_id, created_at DESC);

CREATE TABLE wu.fills (
  id           bigserial PRIMARY KEY,
  order_id     uuid NOT NULL REFERENCES wu.orders(id),
  account_id   bigint NOT NULL REFERENCES wu.accounts(id),
  instrument   text NOT NULL REFERENCES wu.instruments(symbol),
  side         text NOT NULL CHECK (side IN ('buy', 'sell')),
  qty          numeric(38,18) NOT NULL CHECK (qty > 0),
  price        numeric(38,18) NOT NULL CHECK (price > 0),
  fee          numeric(38,18) NOT NULL CHECK (fee >= 0),
  fee_asset    text NOT NULL REFERENCES wu.assets(code),
  liquidity    text NOT NULL DEFAULT 'taker' CHECK (liquidity IN ('maker', 'taker')),
  ledger_tx_id bigint NOT NULL REFERENCES wu.ledger_transactions(id),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX fills_order_idx ON wu.fills (order_id);

CREATE TABLE wu.positions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id    bigint NOT NULL REFERENCES wu.accounts(id),
  instrument    text NOT NULL REFERENCES wu.instruments(symbol),
  side          text NOT NULL CHECK (side IN ('long', 'short')),
  qty           numeric(38,18) NOT NULL CHECK (qty > 0),           -- в контрактах
  entry_price   numeric(38,18) NOT NULL CHECK (entry_price > 0),   -- цена контракта
  leverage      integer NOT NULL CHECK (leverage >= 1),
  margin        numeric(38,18) NOT NULL CHECK (margin > 0),
  liq_price     numeric(38,18) NOT NULL CHECK (liq_price > 0),
  tp            numeric(38,18) CHECK (tp > 0),
  sl            numeric(38,18) CHECK (sl > 0),
  open_fee      numeric(38,18) NOT NULL DEFAULT 0,
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'liquidated')),
  exit_price    numeric(38,18),
  realized_pnl  numeric(38,18),
  close_reason  text CHECK (close_reason IN ('manual', 'tp', 'sl', 'liq', 'reset')),
  open_order_id uuid REFERENCES wu.orders(id),
  close_order_id uuid REFERENCES wu.orders(id),
  opened_at     timestamptz NOT NULL DEFAULT now(),
  closed_at     timestamptz,
  CHECK ((status = 'open') = (closed_at IS NULL))
);
CREATE INDEX positions_open_idx ON wu.positions (account_id) WHERE status = 'open';
CREATE INDEX positions_open_all_idx ON wu.positions (instrument) WHERE status = 'open';

-- ============================================================ защитные триггеры

-- Проводки и журнальные транзакции неизменяемы
CREATE FUNCTION wu._immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'WU900';
END $$;
CREATE TRIGGER ledger_entries_immutable BEFORE UPDATE OR DELETE ON wu.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION wu._immutable();
CREATE TRIGGER ledger_tx_immutable BEFORE UPDATE OR DELETE ON wu.ledger_transactions
  FOR EACH ROW EXECUTE FUNCTION wu._immutable();
CREATE TRIGGER operations_immutable BEFORE UPDATE OR DELETE ON wu.operations
  FOR EACH ROW EXECUTE FUNCTION wu._immutable();

-- Баланс меняется только внутри _post(); новый ledger-счёт всегда с нулём
CREATE FUNCTION wu._guard_balance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.balance <> 0 THEN
      RAISE EXCEPTION 'ledger account must be created with zero balance' USING ERRCODE = 'WU900';
    END IF;
  ELSIF NEW.balance IS DISTINCT FROM OLD.balance
        AND coalesce(current_setting('wu.posting', true), 'off') <> 'on' THEN
    RAISE EXCEPTION 'balance can change only through ledger posting' USING ERRCODE = 'WU900';
  END IF;
  IF TG_OP = 'UPDATE' AND (NEW.book, NEW.account_id, NEW.asset, NEW.kind)
                         IS DISTINCT FROM (OLD.book, OLD.account_id, OLD.asset, OLD.kind) THEN
    RAISE EXCEPTION 'ledger account identity is immutable' USING ERRCODE = 'WU900';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ledger_accounts_guard BEFORE INSERT OR UPDATE ON wu.ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION wu._guard_balance();
CREATE TRIGGER ledger_accounts_no_delete BEFORE DELETE ON wu.ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION wu._immutable();

-- На COMMIT: каждая транзакция сбалансирована по каждому активу
CREATE FUNCTION wu._check_tx_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM wu.ledger_entries WHERE tx_id = NEW.tx_id
    GROUP BY asset HAVING sum(CASE side WHEN 'D' THEN amount ELSE -amount END) <> 0
  ) THEN
    RAISE EXCEPTION 'ledger transaction % is not balanced', NEW.tx_id USING ERRCODE = 'WU901';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ledger_entries_balanced AFTER INSERT ON wu.ledger_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wu._check_tx_balanced();

-- ============================================================ примитивы ledger

-- Ошибки бизнес-уровня: SQLSTATE 'WU4xx', текст сообщения показывается пользователю.
CREATE FUNCTION wu._fail(p_code text, p_message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '%', p_message USING ERRCODE = p_code;
END $$;

-- Получить (или создать) ledger-счёт
CREATE FUNCTION wu._la(p_book text, p_account bigint, p_asset text, p_kind text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE v_id bigint;
BEGIN
  SELECT id INTO v_id FROM wu.ledger_accounts
   WHERE book = p_book AND account_id IS NOT DISTINCT FROM p_account AND asset = p_asset AND kind = p_kind;
  IF v_id IS NULL THEN
    INSERT INTO wu.ledger_accounts (book, account_id, asset, kind)
    VALUES (p_book, p_account, p_asset, p_kind)
    ON CONFLICT ON CONSTRAINT la_unique DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN
      SELECT id INTO v_id FROM wu.ledger_accounts
       WHERE book = p_book AND account_id IS NOT DISTINCT FROM p_account AND asset = p_asset AND kind = p_kind;
    END IF;
  END IF;
  RETURN v_id;
END $$;

-- Текущий баланс пользовательского ledger-счёта (0, если счёта ещё нет)
CREATE FUNCTION wu._bal(p_account bigint, p_asset text, p_kind text) RETURNS numeric
LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT balance FROM wu.ledger_accounts
                    WHERE book = 'paper' AND account_id = p_account AND asset = p_asset AND kind = p_kind), 0)
$$;

-- Округление вниз до точности актива
CREATE FUNCTION wu._floor(p_value numeric, p_asset text) RETURNS numeric LANGUAGE sql STABLE AS $$
  SELECT trunc(p_value, (SELECT scale FROM wu.assets WHERE code = p_asset))
$$;

-- Проводка. p_entries: [{"la": <id>, "side": "D"|"C", "amount": "<num>", "memo": "<text>"}]
CREATE FUNCTION wu._post(p_book text, p_account bigint, p_kind text, p_key text, p_meta jsonb, p_entries jsonb)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v_tx bigint;
BEGIN
  -- все ledger-счета из той же книги
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_entries) e
               JOIN wu.ledger_accounts la ON la.id = (e->>'la')::bigint
              WHERE la.book <> p_book) THEN
    PERFORM wu._fail('WU901', 'cross-book posting is forbidden');
  END IF;
  -- баланс ΣD = ΣC по каждому активу
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_entries) e
               JOIN wu.ledger_accounts la ON la.id = (e->>'la')::bigint
              GROUP BY la.asset
             HAVING sum(CASE e->>'side' WHEN 'D' THEN (e->>'amount')::numeric ELSE -(e->>'amount')::numeric END) <> 0) THEN
    PERFORM wu._fail('WU901', 'unbalanced posting');
  END IF;

  INSERT INTO wu.ledger_transactions (book, account_id, kind, operation_key, meta)
  VALUES (p_book, p_account, p_kind, p_key, coalesce(p_meta, '{}'::jsonb))
  RETURNING id INTO v_tx;

  -- блокируем затронутые счета в порядке id (без дедлоков)
  PERFORM 1 FROM wu.ledger_accounts
   WHERE id IN (SELECT (e->>'la')::bigint FROM jsonb_array_elements(p_entries) e)
   ORDER BY id FOR UPDATE;

  INSERT INTO wu.ledger_entries (tx_id, ledger_account_id, asset, side, amount, memo)
  SELECT v_tx, la.id, la.asset, e->>'side', (e->>'amount')::numeric, coalesce(e->>'memo', p_kind)
    FROM jsonb_array_elements(p_entries) WITH ORDINALITY AS t(e, n)
    JOIN wu.ledger_accounts la ON la.id = (e->>'la')::bigint
   WHERE (e->>'amount')::numeric > 0
   ORDER BY n;

  PERFORM set_config('wu.posting', 'on', true);
  UPDATE wu.ledger_accounts la
     SET balance = la.balance + d.delta, updated_at = now()
    FROM (SELECT ledger_account_id, sum(CASE side WHEN 'C' THEN amount ELSE -amount END) AS delta
            FROM wu.ledger_entries WHERE tx_id = v_tx GROUP BY 1) d
   WHERE la.id = d.ledger_account_id;
  PERFORM set_config('wu.posting', 'off', true);
  RETURN v_tx;
EXCEPTION WHEN check_violation THEN
  -- сработал la_non_negative: недостаточно средств (гонка или ошибка расчёта)
  RAISE EXCEPTION 'Недостаточно средств' USING ERRCODE = 'WU402';
END $$;

-- Начало операции: сериализация по счёту + идемпотентность.
-- Возвращает сохранённый результат при повторе того же ключа; NULL — операцию нужно выполнить.
CREATE FUNCTION wu._begin(p_account bigint, p_key text, p_hash text) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE v_op wu.operations;
BEGIN
  PERFORM pg_advisory_xact_lock(7701, p_account::int);
  IF NOT EXISTS (SELECT 1 FROM wu.accounts WHERE id = p_account AND status = 'active') THEN
    PERFORM wu._fail('WU403', 'Счёт недоступен');
  END IF;
  SELECT * INTO v_op FROM wu.operations WHERE account_id = p_account AND idempotency_key = p_key;
  IF FOUND THEN
    IF v_op.request_hash <> p_hash THEN
      PERFORM wu._fail('WU409', 'Ключ идемпотентности уже использован для другого запроса');
    END IF;
    RETURN v_op.result || jsonb_build_object('replayed', true);
  END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION wu._finish(p_account bigint, p_key text, p_hash text, p_op text, p_tx bigint, p_result jsonb)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_result jsonb := p_result || jsonb_build_object(
  'id', p_key, 'type', p_op, 'timestamp', now(), 'status', 'paper', 'paper', true);
BEGIN
  INSERT INTO wu.operations (account_id, idempotency_key, op, request_hash, result, ledger_tx_id)
  VALUES (p_account, p_key, p_op, p_hash, v_result, p_tx);
  RETURN v_result;
END $$;

-- Проверка суммы: положительная и с точностью не больше точности актива
CREATE FUNCTION wu._check_amount(p_amount numeric, p_asset text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_scale int;
BEGIN
  SELECT scale INTO v_scale FROM wu.assets WHERE code = p_asset;
  IF v_scale IS NULL THEN PERFORM wu._fail('WU400', 'Неизвестный актив'); END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN PERFORM wu._fail('WU400', 'Количество должно быть больше нуля'); END IF;
  IF trunc(p_amount, v_scale) <> p_amount THEN
    PERFORM wu._fail('WU400', format('Не больше %s знаков после запятой для %s', v_scale, p_asset));
  END IF;
END $$;

-- ============================================================ аккаунт

-- Создать (или найти) пользователя и его paper-счёт; при первом входе — стартовый портфель.
CREATE FUNCTION wu.ensure_paper_account(p_telegram_id bigint, p_username text, p_first_name text)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v_user bigint; v_acc bigint; v_tx bigint; v_entries jsonb;
BEGIN
  INSERT INTO wu.users (telegram_id, username, first_name)
  VALUES (p_telegram_id, p_username, p_first_name)
  ON CONFLICT (telegram_id) DO UPDATE SET username = EXCLUDED.username,
                                          first_name = EXCLUDED.first_name, last_seen_at = now()
  RETURNING id INTO v_user;

  INSERT INTO wu.accounts (user_id, book) VALUES (v_user, 'paper')
  ON CONFLICT (user_id, book) DO NOTHING;
  SELECT id INTO v_acc FROM wu.accounts WHERE user_id = v_user AND book = 'paper';

  IF wu._begin(v_acc, 'system:initial-grant', 'initial-grant') IS NULL THEN
    SELECT jsonb_agg(x) INTO v_entries FROM (
      SELECT jsonb_build_object('la', wu._la('paper', NULL, asset, 'system_issuance'), 'side', 'D', 'amount', amount, 'memo', 'fund') AS x
        FROM wu.paper_defaults
      UNION ALL
      SELECT jsonb_build_object('la', wu._la('paper', v_acc, asset, 'available'), 'side', 'C', 'amount', amount, 'memo', 'fund')
        FROM wu.paper_defaults) s;
    v_tx := wu._post('paper', v_acc, 'paper_fund', 'system:initial-grant', '{"initial": true}', v_entries);
    PERFORM wu._finish(v_acc, 'system:initial-grant', 'initial-grant', 'initial', v_tx, '{}'::jsonb);
  END IF;
  RETURN v_acc;
END $$;

-- ============================================================ paper: портфель

CREATE FUNCTION wu.paper_fund(p_account bigint, p_key text, p_hash text, p_asset text, p_amount numeric, p_price numeric)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; v_tx bigint;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;
  PERFORM wu._check_amount(p_amount, p_asset);
  IF p_price IS NULL OR p_price <= 0 THEN PERFORM wu._fail('WU400', 'Нет цены для актива'); END IF;
  IF p_amount * p_price < 1 THEN PERFORM wu._fail('WU400', 'Минимум — эквивалент 1 USDT'); END IF;
  IF p_amount * p_price > 1000000 THEN PERFORM wu._fail('WU400', 'Слишком большая сумма для одного добавления'); END IF;

  v_tx := wu._post('paper', p_account, 'paper_fund', p_key, jsonb_build_object('asset', p_asset), jsonb_build_array(
    jsonb_build_object('la', wu._la('paper', NULL, p_asset, 'system_issuance'), 'side', 'D', 'amount', p_amount, 'memo', 'fund'),
    jsonb_build_object('la', wu._la('paper', p_account, p_asset, 'available'), 'side', 'C', 'amount', p_amount, 'memo', 'fund')));
  RETURN wu._finish(p_account, p_key, p_hash, 'add', v_tx, jsonb_build_object('asset', p_asset, 'amount', p_amount));
END $$;

CREATE FUNCTION wu.paper_defund(p_account bigint, p_key text, p_hash text, p_asset text, p_amount numeric)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; v_tx bigint;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;
  PERFORM wu._check_amount(p_amount, p_asset);
  IF wu._bal(p_account, p_asset, 'available') < p_amount THEN
    PERFORM wu._fail('WU402', format('Недостаточно %s в тренировочном портфеле', p_asset));
  END IF;
  v_tx := wu._post('paper', p_account, 'paper_defund', p_key, jsonb_build_object('asset', p_asset), jsonb_build_array(
    jsonb_build_object('la', wu._la('paper', p_account, p_asset, 'available'), 'side', 'D', 'amount', p_amount, 'memo', 'defund'),
    jsonb_build_object('la', wu._la('paper', NULL, p_asset, 'system_issuance'), 'side', 'C', 'amount', p_amount, 'memo', 'defund')));
  RETURN wu._finish(p_account, p_key, p_hash, 'remove', v_tx, jsonb_build_object('asset', p_asset, 'amount', p_amount));
END $$;

-- Сброс: все пользовательские остатки (включая маржу открытых позиций) возвращаются в эмиссию,
-- затем выдаётся стартовый портфель. Открытые позиции закрываются без результата.
CREATE FUNCTION wu.paper_reset(p_account bigint, p_key text, p_hash text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; v_tx bigint; v_entries jsonb;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;

  UPDATE wu.positions SET status = 'closed', close_reason = 'reset', closed_at = now(), realized_pnl = 0
   WHERE account_id = p_account AND status = 'open';

  SELECT coalesce(jsonb_agg(x), '[]'::jsonb) INTO v_entries FROM (
    SELECT jsonb_build_object('la', id, 'side', 'D', 'amount', balance, 'memo', 'reset') AS x
      FROM wu.ledger_accounts WHERE book = 'paper' AND account_id = p_account AND balance > 0
    UNION ALL
    SELECT jsonb_build_object('la', wu._la('paper', NULL, asset, 'system_issuance'), 'side', 'C', 'amount', sum(balance), 'memo', 'reset')
      FROM wu.ledger_accounts WHERE book = 'paper' AND account_id = p_account AND balance > 0 GROUP BY asset
    UNION ALL
    SELECT jsonb_build_object('la', wu._la('paper', NULL, asset, 'system_issuance'), 'side', 'D', 'amount', amount, 'memo', 'fund')
      FROM wu.paper_defaults
    UNION ALL
    SELECT jsonb_build_object('la', wu._la('paper', p_account, asset, 'available'), 'side', 'C', 'amount', amount, 'memo', 'fund')
      FROM wu.paper_defaults) s;

  v_tx := wu._post('paper', p_account, 'paper_reset', p_key, '{}'::jsonb, v_entries);
  RETURN wu._finish(p_account, p_key, p_hash, 'reset', v_tx, '{}'::jsonb);
END $$;

-- Обмен по ценам оракула; комиссия — в получаемом активе.
CREATE FUNCTION wu.paper_swap(p_account bigint, p_key text, p_hash text, p_from text, p_to text,
                              p_amount numeric, p_price_from numeric, p_price_to numeric, p_fee_rate numeric)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; v_tx bigint; v_gross numeric; v_fee numeric; v_net numeric;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;
  IF p_from = p_to THEN PERFORM wu._fail('WU400', 'Выберите разные активы'); END IF;
  PERFORM wu._check_amount(p_amount, p_from);
  PERFORM wu._check_amount(1, p_to); -- актив существует
  IF p_price_from IS NULL OR p_price_from <= 0 OR p_price_to IS NULL OR p_price_to <= 0 THEN
    PERFORM wu._fail('WU400', 'Нет цены — операция недоступна');
  END IF;
  IF p_amount * p_price_from < 1 THEN PERFORM wu._fail('WU400', 'Минимум для обмена — эквивалент 1 USDT'); END IF;
  IF wu._bal(p_account, p_from, 'available') < p_amount THEN
    PERFORM wu._fail('WU402', format('Недостаточно %s в тренировочном портфеле', p_from));
  END IF;

  v_gross := wu._floor(p_amount * p_price_from / p_price_to, p_to);
  v_fee   := wu._floor(v_gross * p_fee_rate, p_to);
  v_net   := v_gross - v_fee;
  IF v_net <= 0 THEN PERFORM wu._fail('WU400', 'Слишком маленькая сумма для обмена'); END IF;

  v_tx := wu._post('paper', p_account, 'swap', p_key,
    jsonb_build_object('price_from', p_price_from, 'price_to', p_price_to), jsonb_build_array(
    jsonb_build_object('la', wu._la('paper', p_account, p_from, 'available'), 'side', 'D', 'amount', p_amount, 'memo', 'fill'),
    jsonb_build_object('la', wu._la('paper', NULL, p_from, 'system_counterparty'), 'side', 'C', 'amount', p_amount, 'memo', 'fill'),
    jsonb_build_object('la', wu._la('paper', NULL, p_to, 'system_counterparty'), 'side', 'D', 'amount', v_gross, 'memo', 'fill'),
    jsonb_build_object('la', wu._la('paper', p_account, p_to, 'available'), 'side', 'C', 'amount', v_net, 'memo', 'fill'),
    jsonb_build_object('la', wu._la('paper', NULL, p_to, 'system_fees'), 'side', 'C', 'amount', v_fee, 'memo', 'fee')));
  RETURN wu._finish(p_account, p_key, p_hash, 'swap', v_tx, jsonb_build_object(
    'fromAsset', p_from, 'fromAmount', p_amount, 'toAsset', p_to, 'toAmount', v_net,
    'rate', p_price_from / p_price_to, 'fee', v_fee));
END $$;

-- ============================================================ paper: спот

CREATE FUNCTION wu.paper_spot_order(p_account bigint, p_key text, p_hash text, p_instrument text, p_side text,
                                    p_qty numeric, p_price numeric, p_fee_rate numeric, p_limit numeric)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; v_tx bigint; i wu.instruments; v_notional numeric; v_fee numeric; v_order uuid; v_entries jsonb;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;
  SELECT * INTO i FROM wu.instruments WHERE symbol = p_instrument AND kind = 'spot';
  IF NOT FOUND THEN PERFORM wu._fail('WU400', 'Инструмент не найден'); END IF;
  IF i.status <> 'trading' THEN PERFORM wu._fail('WU400', 'Торги по инструменту приостановлены'); END IF;
  IF p_side NOT IN ('buy', 'sell') THEN PERFORM wu._fail('WU400', 'Неверная сторона'); END IF;
  PERFORM wu._check_amount(p_qty, i.base);
  IF p_price IS NULL OR p_price <= 0 THEN PERFORM wu._fail('WU400', 'Нет цены — операция недоступна'); END IF;
  IF p_limit IS NOT NULL THEN
    IF p_side = 'buy' AND p_limit < p_price THEN
      PERFORM wu._fail('WU400', 'Лимитная цена ниже рынка — в Paper-режиме такой ордер не исполнится');
    ELSIF p_side = 'sell' AND p_limit > p_price THEN
      PERFORM wu._fail('WU400', 'Лимитная цена выше рынка — в Paper-режиме такой ордер не исполнится');
    END IF;
  END IF;

  v_notional := round(p_qty * p_price, (SELECT scale FROM wu.assets WHERE code = i.quote));
  v_fee      := round(v_notional * p_fee_rate, (SELECT scale FROM wu.assets WHERE code = i.quote));
  IF v_notional < i.min_notional THEN
    PERFORM wu._fail('WU400', format('Минимальная сумма ордера — %s %s', trim_scale(i.min_notional), i.quote));
  END IF;

  IF p_side = 'buy' THEN
    IF wu._bal(p_account, i.quote, 'available') < v_notional + v_fee THEN
      PERFORM wu._fail('WU402', format('Недостаточно %s в тренировочном портфеле', i.quote));
    END IF;
    v_entries := jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'D', 'amount', v_notional + v_fee, 'memo', 'reserve'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'),    'side', 'C', 'amount', v_notional + v_fee, 'memo', 'reserve'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'),    'side', 'D', 'amount', v_notional, 'memo', 'fill'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_counterparty'), 'side', 'C', 'amount', v_notional, 'memo', 'fill'),
      jsonb_build_object('la', wu._la('paper', NULL, i.base, 'system_counterparty'),  'side', 'D', 'amount', p_qty, 'memo', 'fill'),
      jsonb_build_object('la', wu._la('paper', p_account, i.base, 'available'),  'side', 'C', 'amount', p_qty, 'memo', 'fill'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'),    'side', 'D', 'amount', v_fee, 'memo', 'fee'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_fees'),    'side', 'C', 'amount', v_fee, 'memo', 'fee'));
  ELSE
    IF wu._bal(p_account, i.base, 'available') < p_qty THEN
      PERFORM wu._fail('WU402', format('Недостаточно %s в тренировочном портфеле', i.base));
    END IF;
    v_entries := jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.base, 'available'), 'side', 'D', 'amount', p_qty, 'memo', 'reserve'),
      jsonb_build_object('la', wu._la('paper', p_account, i.base, 'locked'),    'side', 'C', 'amount', p_qty, 'memo', 'reserve'),
      jsonb_build_object('la', wu._la('paper', p_account, i.base, 'locked'),    'side', 'D', 'amount', p_qty, 'memo', 'fill'),
      jsonb_build_object('la', wu._la('paper', NULL, i.base, 'system_counterparty'),  'side', 'C', 'amount', p_qty, 'memo', 'fill'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_counterparty'), 'side', 'D', 'amount', v_notional, 'memo', 'fill'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'C', 'amount', v_notional, 'memo', 'fill'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'D', 'amount', v_fee, 'memo', 'fee'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_fees'),    'side', 'C', 'amount', v_fee, 'memo', 'fee'));
  END IF;

  v_tx := wu._post('paper', p_account, 'spot_trade', p_key,
    jsonb_build_object('instrument', p_instrument, 'side', p_side), v_entries);

  INSERT INTO wu.orders (account_id, instrument, side, type, intent, qty, limit_price, status, filled_qty, avg_price, fee, operation_key, ledger_tx_id)
  VALUES (p_account, p_instrument, p_side, CASE WHEN p_limit IS NULL THEN 'market' ELSE 'limit' END, 'spot',
          p_qty, p_limit, 'filled', p_qty, p_price, v_fee, p_key, v_tx)
  RETURNING id INTO v_order;
  INSERT INTO wu.fills (order_id, account_id, instrument, side, qty, price, fee, fee_asset, ledger_tx_id)
  VALUES (v_order, p_account, p_instrument, p_side, p_qty, p_price, v_fee, i.quote, v_tx);

  RETURN wu._finish(p_account, p_key, p_hash, CASE p_side WHEN 'buy' THEN 'spot_buy' ELSE 'spot_sell' END, v_tx,
    jsonb_build_object('orderId', v_order, 'asset', i.base, 'amount', p_qty, 'price', p_price,
                       'fee', v_fee, 'total', v_notional));
END $$;

-- ============================================================ paper: фьючерсы (изолированная маржа)

CREATE FUNCTION wu.paper_perp_open(p_account bigint, p_key text, p_hash text, p_instrument text, p_side text,
                                   p_leverage int, p_margin numeric, p_price numeric, p_fee_rate numeric,
                                   p_mmr numeric, p_tp numeric, p_sl numeric)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; v_tx bigint; i wu.instruments; v_notional numeric; v_fee numeric; v_qty numeric;
        v_liq numeric; v_order uuid; v_pos uuid; v_long boolean;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;
  SELECT * INTO i FROM wu.instruments WHERE symbol = p_instrument AND kind = 'perp';
  IF NOT FOUND THEN PERFORM wu._fail('WU400', 'Инструмент не найден'); END IF;
  IF i.status <> 'trading' THEN PERFORM wu._fail('WU400', 'Торги по инструменту приостановлены'); END IF;
  IF p_side NOT IN ('long', 'short') THEN PERFORM wu._fail('WU400', 'Выберите Long или Short'); END IF;
  IF p_leverage IS NULL OR p_leverage < 1 OR p_leverage > i.max_leverage THEN
    PERFORM wu._fail('WU400', format('Плечо от 1 до %s', i.max_leverage));
  END IF;
  PERFORM wu._check_amount(p_margin, i.quote);
  IF p_margin < i.min_notional THEN PERFORM wu._fail('WU400', format('Минимальная маржа — %s %s', trim_scale(i.min_notional), i.quote)); END IF;
  IF p_price IS NULL OR p_price <= 0 THEN PERFORM wu._fail('WU400', 'Нет цены — операция недоступна'); END IF;
  IF (SELECT count(*) FROM wu.positions WHERE account_id = p_account AND status = 'open') >= 20 THEN
    PERFORM wu._fail('WU400', 'Слишком много открытых позиций');
  END IF;

  v_long     := p_side = 'long';
  v_notional := p_margin * p_leverage;
  v_fee      := round(v_notional * p_fee_rate, (SELECT scale FROM wu.assets WHERE code = i.quote));
  v_qty      := round(v_notional / p_price, 18);
  v_liq      := CASE WHEN v_long THEN p_price * (1 - 1.0 / p_leverage + p_mmr) ELSE p_price * (1 + 1.0 / p_leverage - p_mmr) END;

  IF p_tp IS NOT NULL AND (CASE WHEN v_long THEN p_tp <= p_price ELSE p_tp >= p_price END) THEN
    PERFORM wu._fail('WU400', CASE WHEN v_long THEN 'TP должен быть выше цены входа' ELSE 'TP должен быть ниже цены входа' END);
  END IF;
  IF p_sl IS NOT NULL AND (CASE WHEN v_long THEN p_sl >= p_price ELSE p_sl <= p_price END) THEN
    PERFORM wu._fail('WU400', CASE WHEN v_long THEN 'SL должен быть ниже цены входа' ELSE 'SL должен быть выше цены входа' END);
  END IF;
  IF p_sl IS NOT NULL AND (CASE WHEN v_long THEN p_sl <= v_liq ELSE p_sl >= v_liq END) THEN
    PERFORM wu._fail('WU400', 'SL за ценой ликвидации');
  END IF;
  IF wu._bal(p_account, i.quote, 'available') < p_margin + v_fee THEN
    PERFORM wu._fail('WU402', format('Недостаточно %s в тренировочном портфеле (с учётом комиссии)', i.quote));
  END IF;

  v_tx := wu._post('paper', p_account, 'perp_open', p_key,
    jsonb_build_object('instrument', p_instrument, 'side', p_side, 'leverage', p_leverage), jsonb_build_array(
    jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'D', 'amount', p_margin + v_fee, 'memo', 'reserve'),
    jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'),    'side', 'C', 'amount', p_margin + v_fee, 'memo', 'reserve'),
    jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'),    'side', 'D', 'amount', p_margin, 'memo', 'margin'),
    jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'margin'),    'side', 'C', 'amount', p_margin, 'memo', 'margin'),
    jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'),    'side', 'D', 'amount', v_fee, 'memo', 'fee'),
    jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_fees'),    'side', 'C', 'amount', v_fee, 'memo', 'fee')));

  INSERT INTO wu.orders (account_id, instrument, side, type, intent, qty, status, filled_qty, avg_price, fee, operation_key, ledger_tx_id)
  VALUES (p_account, p_instrument, CASE WHEN v_long THEN 'buy' ELSE 'sell' END, 'market', 'open',
          v_qty, 'filled', v_qty, p_price, v_fee, p_key, v_tx)
  RETURNING id INTO v_order;
  INSERT INTO wu.fills (order_id, account_id, instrument, side, qty, price, fee, fee_asset, ledger_tx_id)
  VALUES (v_order, p_account, p_instrument, CASE WHEN v_long THEN 'buy' ELSE 'sell' END, v_qty, p_price, v_fee, i.quote, v_tx);
  INSERT INTO wu.positions (account_id, instrument, side, qty, entry_price, leverage, margin, liq_price, tp, sl, open_fee, open_order_id)
  VALUES (p_account, p_instrument, p_side, v_qty, p_price, p_leverage, p_margin, v_liq, p_tp, p_sl, v_fee, v_order)
  RETURNING id INTO v_pos;

  RETURN wu._finish(p_account, p_key, p_hash, 'fut_open', v_tx, jsonb_build_object(
    'positionId', v_pos, 'symbol', p_instrument, 'side', p_side, 'leverage', p_leverage,
    'margin', p_margin, 'entry', p_price, 'qty', v_qty, 'fee', v_fee));
END $$;

-- Закрытие позиции. p_reason: manual | tp | sl | liq. p_price — цена исполнения (mark или цена триггера).
CREATE FUNCTION wu.paper_perp_close(p_account bigint, p_key text, p_hash text, p_position uuid,
                                    p_price numeric, p_fee_rate numeric, p_reason text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; v_tx bigint; p wu.positions; i wu.instruments; v_dir int; v_gross numeric;
        v_fee numeric; v_loss numeric; v_profit numeric; v_entries jsonb; v_realized numeric;
        v_order uuid; v_scale int;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;
  IF p_reason NOT IN ('manual', 'tp', 'sl', 'liq') THEN PERFORM wu._fail('WU400', 'Неверная причина закрытия'); END IF;
  SELECT * INTO p FROM wu.positions WHERE id = p_position AND account_id = p_account FOR UPDATE;
  IF NOT FOUND THEN PERFORM wu._fail('WU404', 'Позиция не найдена'); END IF;
  IF p.status <> 'open' THEN PERFORM wu._fail('WU409', 'Позиция уже закрыта'); END IF;
  IF p_price IS NULL OR p_price <= 0 THEN PERFORM wu._fail('WU400', 'Нет цены для закрытия'); END IF;
  SELECT * INTO i FROM wu.instruments WHERE symbol = p.instrument;
  SELECT scale INTO v_scale FROM wu.assets WHERE code = i.quote;

  v_dir   := CASE p.side WHEN 'long' THEN 1 ELSE -1 END;
  v_gross := round((p_price - p.entry_price) * p.qty * v_dir, v_scale);

  IF p_reason = 'liq' THEN
    -- ликвидация: вся маржа уходит контрагенту
    v_fee := 0; v_loss := p.margin; v_profit := 0;
    v_entries := jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'margin'), 'side', 'D', 'amount', p.margin, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_counterparty'), 'side', 'C', 'amount', p.margin, 'memo', 'pnl'));
  ELSE
    v_fee    := round(p.qty * p_price * p_fee_rate, v_scale);
    v_profit := greatest(v_gross, 0);
    v_loss   := least(greatest(-v_gross, 0), p.margin);           -- убыток не больше маржи
    v_fee    := least(v_fee, p.margin - v_loss + v_profit);       -- и комиссия не больше остатка
    v_entries := jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'margin'), 'side', 'D', 'amount', p.margin, 'memo', 'release'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'C', 'amount', p.margin, 'memo', 'release'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_counterparty'), 'side', 'D', 'amount', v_profit, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'C', 'amount', v_profit, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'D', 'amount', v_loss, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_counterparty'), 'side', 'C', 'amount', v_loss, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'D', 'amount', v_fee, 'memo', 'fee'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_fees'), 'side', 'C', 'amount', v_fee, 'memo', 'fee'));
  END IF;

  v_tx := wu._post('paper', p_account, CASE WHEN p_reason = 'liq' THEN 'perp_liquidation' ELSE 'perp_close' END, p_key,
    jsonb_build_object('position', p.id, 'reason', p_reason), v_entries);

  -- итог сделки: результат минус обе комиссии
  v_realized := v_profit - v_loss - v_fee - p.open_fee;

  INSERT INTO wu.orders (account_id, instrument, side, type, intent, qty, status, filled_qty, avg_price, fee, operation_key, ledger_tx_id)
  VALUES (p_account, p.instrument, CASE WHEN p.side = 'long' THEN 'sell' ELSE 'buy' END, 'market', 'close',
          p.qty, 'filled', p.qty, p_price, v_fee, p_key, v_tx)
  RETURNING id INTO v_order;
  INSERT INTO wu.fills (order_id, account_id, instrument, side, qty, price, fee, fee_asset, ledger_tx_id)
  VALUES (v_order, p_account, p.instrument, CASE WHEN p.side = 'long' THEN 'sell' ELSE 'buy' END, p.qty, p_price, v_fee, i.quote, v_tx);

  UPDATE wu.positions
     SET status = CASE WHEN p_reason = 'liq' THEN 'liquidated' ELSE 'closed' END,
         exit_price = p_price, realized_pnl = v_realized, close_reason = p_reason,
         close_order_id = v_order, closed_at = now()
   WHERE id = p.id;

  RETURN wu._finish(p_account, p_key, p_hash, 'fut_close', v_tx, jsonb_build_object(
    'positionId', p.id, 'symbol', p.instrument, 'side', p.side, 'leverage', p.leverage,
    'entry', p.entry_price, 'exit', p_price, 'qty', p.qty, 'pnl', v_realized, 'reason', p_reason, 'fee', v_fee));
END $$;

-- ============================================================ чтение состояния

CREATE FUNCTION wu.paper_state(p_account bigint, p_history_limit int DEFAULT 100) RETURNS jsonb
LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'accountId', p_account,
    'book', 'paper',
    'balances', coalesce((
      SELECT jsonb_object_agg(asset, jsonb_build_object('available', available, 'locked', locked, 'margin', margin))
        FROM (SELECT asset,
                     sum(balance) FILTER (WHERE kind = 'available') AS available,
                     coalesce(sum(balance) FILTER (WHERE kind = 'locked'), 0) AS locked,
                     coalesce(sum(balance) FILTER (WHERE kind = 'margin'), 0) AS margin
                FROM wu.ledger_accounts WHERE book = 'paper' AND account_id = p_account
               GROUP BY asset) b), '{}'::jsonb),
    'positions', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', p.id, 'instrument', p.instrument, 'base', i.base, 'contractSize', i.contract_size,
               'side', p.side, 'qty', p.qty, 'entry', p.entry_price, 'leverage', p.leverage, 'margin', p.margin,
               'liq', p.liq_price, 'tp', p.tp, 'sl', p.sl, 'openFee', p.open_fee, 'openedAt', p.opened_at)
             ORDER BY p.opened_at DESC)
        FROM wu.positions p JOIN wu.instruments i ON i.symbol = p.instrument
       WHERE p.account_id = p_account AND p.status = 'open'), '[]'::jsonb),
    'history', coalesce((
      SELECT jsonb_agg(result ORDER BY created_at DESC)
        FROM (SELECT result, created_at FROM wu.operations
               WHERE account_id = p_account AND op <> 'initial'
               ORDER BY created_at DESC LIMIT p_history_limit) h), '[]'::jsonb)
  )
$$;

-- Проверка целостности ledger: кэш balance = сумме проводок; каждая транзакция сбалансирована.
CREATE FUNCTION wu.verify_ledger() RETURNS TABLE(problem text, ref bigint, detail text) LANGUAGE sql STABLE AS $$
  SELECT 'balance_mismatch', la.id, format('cached=%s entries=%s', la.balance, coalesce(s.total, 0))
    FROM wu.ledger_accounts la
    LEFT JOIN (SELECT ledger_account_id, sum(CASE side WHEN 'C' THEN amount ELSE -amount END) AS total
                 FROM wu.ledger_entries GROUP BY 1) s ON s.ledger_account_id = la.id
   WHERE la.balance <> coalesce(s.total, 0)
  UNION ALL
  SELECT 'unbalanced_tx', tx_id, asset
    FROM wu.ledger_entries GROUP BY tx_id, asset
   HAVING sum(CASE side WHEN 'D' THEN amount ELSE -amount END) <> 0
  UNION ALL
  SELECT 'negative_user_balance', id, format('%s %s %s', asset, kind, balance)
    FROM wu.ledger_accounts WHERE kind NOT LIKE 'system\_%' AND balance < 0
$$;
