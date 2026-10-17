-- Conditional (stop-market) perp orders: trigger в limit_price, исполнение по mark.

ALTER TABLE wu.orders DROP CONSTRAINT IF EXISTS orders_type_check;
ALTER TABLE wu.orders ADD CONSTRAINT orders_type_check
  CHECK (type IN ('market', 'limit', 'conditional'));

DROP INDEX IF EXISTS wu.orders_open_perp_limit_idx;
CREATE INDEX IF NOT EXISTS orders_open_perp_pending_idx
  ON wu.orders (account_id, created_at DESC)
  WHERE status = 'open' AND type IN ('limit', 'conditional') AND intent = 'open';

-- лимит активных заявок (limit + conditional)
CREATE OR REPLACE FUNCTION wu.paper_perp_limit_place(
  p_account bigint, p_key text, p_hash text, p_instrument text, p_side text,
  p_leverage int, p_margin numeric, p_limit_price numeric, p_fee_rate numeric,
  p_tp numeric, p_sl numeric
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_prev jsonb; v_tx bigint; i wu.instruments; v_notional numeric; v_fee numeric; v_qty numeric;
  v_long boolean; v_order uuid; v_scale int; v_reserve numeric;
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
  IF p_margin < i.min_notional THEN
    PERFORM wu._fail('WU400', format('Минимальная маржа — %s %s', trim_scale(i.min_notional), i.quote));
  END IF;
  IF p_limit_price IS NULL OR p_limit_price <= 0 THEN PERFORM wu._fail('WU400', 'Укажите цену лимитного ордера'); END IF;

  IF (SELECT count(*) FROM wu.positions WHERE account_id = p_account AND status = 'open') >= 20 THEN
    PERFORM wu._fail('WU400', 'Слишком много открытых позиций');
  END IF;
  IF (SELECT count(*) FROM wu.orders WHERE account_id = p_account AND status = 'open' AND intent = 'open'
        AND type IN ('limit', 'conditional')) >= 20 THEN
    PERFORM wu._fail('WU400', 'Слишком много активных ордеров');
  END IF;

  SELECT scale INTO v_scale FROM wu.assets WHERE code = i.quote;
  v_long := p_side = 'long';
  v_notional := p_margin * p_leverage;
  v_fee := round(v_notional * p_fee_rate, v_scale);
  v_qty := round(v_notional / p_limit_price, 18);
  v_reserve := p_margin + v_fee;

  IF p_tp IS NOT NULL AND (CASE WHEN v_long THEN p_tp <= p_limit_price ELSE p_tp >= p_limit_price END) THEN
    PERFORM wu._fail('WU400', CASE WHEN v_long THEN 'TP должен быть выше цены лимита' ELSE 'TP должен быть ниже цены лимита' END);
  END IF;
  IF p_sl IS NOT NULL AND (CASE WHEN v_long THEN p_sl >= p_limit_price ELSE p_sl <= p_limit_price END) THEN
    PERFORM wu._fail('WU400', CASE WHEN v_long THEN 'SL должен быть ниже цены лимита' ELSE 'SL должен быть выше цены лимита' END);
  END IF;

  IF wu._bal(p_account, i.quote, 'available') < v_reserve THEN
    PERFORM wu._fail('WU402', format('Недостаточно %s (нужно %s с учётом комиссии)', i.quote, trim_scale(v_reserve)));
  END IF;

  v_tx := wu._post('paper', p_account, 'perp_limit_place', p_key,
    jsonb_build_object('instrument', p_instrument, 'side', p_side, 'limit', p_limit_price),
    jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'D', 'amount', v_reserve, 'memo', 'order_reserve'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'),    'side', 'C', 'amount', v_reserve, 'memo', 'order_reserve')
    ));

  INSERT INTO wu.orders (
    account_id, instrument, side, type, intent, qty, limit_price, status, filled_qty, fee,
    operation_key, ledger_tx_id, leverage, perp_side, order_margin, tp, sl
  ) VALUES (
    p_account, p_instrument, CASE WHEN v_long THEN 'buy' ELSE 'sell' END, 'limit', 'open',
    v_qty, p_limit_price, 'open', 0, v_fee, p_key, v_tx, p_leverage, p_side, p_margin, p_tp, p_sl
  ) RETURNING id INTO v_order;

  RETURN wu._finish(p_account, p_key, p_hash, 'fut_limit_place', v_tx, jsonb_build_object(
    'orderId', v_order, 'orderType', 'limit', 'symbol', p_instrument, 'side', p_side, 'leverage', p_leverage,
    'margin', p_margin, 'limitPrice', p_limit_price, 'qty', v_qty, 'fee', v_fee, 'status', 'open'));
END $$;

-- Bybit stop-market entry: Long — mark >= trigger; Short — mark <= trigger.
CREATE OR REPLACE FUNCTION wu.paper_perp_conditional_place(
  p_account bigint, p_key text, p_hash text, p_instrument text, p_side text,
  p_leverage int, p_margin numeric, p_trigger_price numeric, p_fee_rate numeric,
  p_tp numeric, p_sl numeric
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_prev jsonb; v_tx bigint; i wu.instruments; v_notional numeric; v_fee numeric; v_qty numeric;
  v_long boolean; v_order uuid; v_scale int; v_reserve numeric;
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
  IF p_margin < i.min_notional THEN
    PERFORM wu._fail('WU400', format('Минимальная маржа — %s %s', trim_scale(i.min_notional), i.quote));
  END IF;
  IF p_trigger_price IS NULL OR p_trigger_price <= 0 THEN PERFORM wu._fail('WU400', 'Укажите trigger price'); END IF;

  IF (SELECT count(*) FROM wu.positions WHERE account_id = p_account AND status = 'open') >= 20 THEN
    PERFORM wu._fail('WU400', 'Слишком много открытых позиций');
  END IF;
  IF (SELECT count(*) FROM wu.orders WHERE account_id = p_account AND status = 'open' AND intent = 'open'
        AND type IN ('limit', 'conditional')) >= 20 THEN
    PERFORM wu._fail('WU400', 'Слишком много активных ордеров');
  END IF;

  SELECT scale INTO v_scale FROM wu.assets WHERE code = i.quote;
  v_long := p_side = 'long';
  v_notional := p_margin * p_leverage;
  v_fee := round(v_notional * p_fee_rate, v_scale);
  v_qty := round(v_notional / p_trigger_price, 18);
  v_reserve := p_margin + v_fee;

  IF p_tp IS NOT NULL AND (CASE WHEN v_long THEN p_tp <= p_trigger_price ELSE p_tp >= p_trigger_price END) THEN
    PERFORM wu._fail('WU400', CASE WHEN v_long THEN 'TP должен быть выше trigger' ELSE 'TP должен быть ниже trigger' END);
  END IF;
  IF p_sl IS NOT NULL AND (CASE WHEN v_long THEN p_sl >= p_trigger_price ELSE p_sl <= p_trigger_price END) THEN
    PERFORM wu._fail('WU400', CASE WHEN v_long THEN 'SL должен быть ниже trigger' ELSE 'SL должен быть выше trigger' END);
  END IF;

  IF wu._bal(p_account, i.quote, 'available') < v_reserve THEN
    PERFORM wu._fail('WU402', format('Недостаточно %s (нужно %s с учётом комиссии)', i.quote, trim_scale(v_reserve)));
  END IF;

  v_tx := wu._post('paper', p_account, 'perp_conditional_place', p_key,
    jsonb_build_object('instrument', p_instrument, 'side', p_side, 'trigger', p_trigger_price),
    jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'D', 'amount', v_reserve, 'memo', 'order_reserve'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'),    'side', 'C', 'amount', v_reserve, 'memo', 'order_reserve')
    ));

  INSERT INTO wu.orders (
    account_id, instrument, side, type, intent, qty, limit_price, status, filled_qty, fee,
    operation_key, ledger_tx_id, leverage, perp_side, order_margin, tp, sl
  ) VALUES (
    p_account, p_instrument, CASE WHEN v_long THEN 'buy' ELSE 'sell' END, 'conditional', 'open',
    v_qty, p_trigger_price, 'open', 0, v_fee, p_key, v_tx, p_leverage, p_side, p_margin, p_tp, p_sl
  ) RETURNING id INTO v_order;

  RETURN wu._finish(p_account, p_key, p_hash, 'fut_conditional_place', v_tx, jsonb_build_object(
    'orderId', v_order, 'orderType', 'conditional', 'symbol', p_instrument, 'side', p_side, 'leverage', p_leverage,
    'margin', p_margin, 'triggerPrice', p_trigger_price, 'qty', v_qty, 'fee', v_fee, 'status', 'open'));
END $$;

CREATE OR REPLACE FUNCTION wu.paper_perp_open_order_cancel(p_account bigint, p_key text, p_hash text, p_order uuid)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; v_tx bigint; o wu.orders; i wu.instruments; v_release numeric; v_op text;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;

  SELECT * INTO o FROM wu.orders WHERE id = p_order AND account_id = p_account FOR UPDATE;
  IF NOT FOUND THEN PERFORM wu._fail('WU404', 'Ордер не найден'); END IF;
  IF o.status <> 'open' OR o.intent <> 'open' OR o.type NOT IN ('limit', 'conditional') THEN
    PERFORM wu._fail('WU409', 'Ордер нельзя отменить');
  END IF;
  SELECT * INTO i FROM wu.instruments WHERE symbol = o.instrument;

  v_release := o.order_margin + o.fee;
  v_op := CASE o.type WHEN 'conditional' THEN 'fut_conditional_cancel' ELSE 'fut_limit_cancel' END;
  v_tx := wu._post('paper', p_account, 'perp_order_cancel', p_key,
    jsonb_build_object('order', o.id, 'type', o.type),
    jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'),    'side', 'D', 'amount', v_release, 'memo', 'order_release'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'C', 'amount', v_release, 'memo', 'order_release')
    ));

  UPDATE wu.orders SET status = 'cancelled' WHERE id = o.id;

  RETURN wu._finish(p_account, p_key, p_hash, v_op, v_tx, jsonb_build_object(
    'orderId', o.id, 'orderType', o.type, 'symbol', o.instrument, 'status', 'cancelled', 'released', v_release));
END $$;

CREATE OR REPLACE FUNCTION wu.paper_perp_conditional_fill(
  p_account bigint, p_key text, p_hash text, p_order uuid,
  p_price numeric, p_fee_rate numeric, p_mmr numeric
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_prev jsonb; v_tx bigint; o wu.orders; i wu.instruments; v_long boolean; v_liq numeric;
  v_pos uuid; v_margin numeric; v_fee numeric;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;

  SELECT * INTO o FROM wu.orders WHERE id = p_order AND account_id = p_account FOR UPDATE;
  IF NOT FOUND THEN PERFORM wu._fail('WU404', 'Ордер не найден'); END IF;
  IF o.status <> 'open' OR o.type <> 'conditional' OR o.intent <> 'open' THEN
    PERFORM wu._fail('WU409', 'Ордер уже исполнен или отменён');
  END IF;
  SELECT * INTO i FROM wu.instruments WHERE symbol = o.instrument;
  IF p_price IS NULL OR p_price <= 0 THEN PERFORM wu._fail('WU400', 'Нет цены исполнения'); END IF;

  v_long := o.perp_side = 'long';
  v_margin := o.order_margin;
  v_fee := o.fee;
  v_liq := CASE WHEN v_long THEN p_price * (1 - 1.0 / o.leverage + p_mmr) ELSE p_price * (1 + 1.0 / o.leverage - p_mmr) END;

  IF (SELECT count(*) FROM wu.positions WHERE account_id = p_account AND status = 'open') >= 20 THEN
    PERFORM wu._fail('WU400', 'Слишком много открытых позиций');
  END IF;

  v_tx := wu._post('paper', p_account, 'perp_conditional_fill', p_key,
    jsonb_build_object('order', o.id, 'price', p_price, 'trigger', o.limit_price),
    jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'), 'side', 'D', 'amount', v_margin, 'memo', 'cond_fill_margin'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'margin'), 'side', 'C', 'amount', v_margin, 'memo', 'cond_fill_margin'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'locked'), 'side', 'D', 'amount', v_fee, 'memo', 'cond_fill_fee'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_fees'), 'side', 'C', 'amount', v_fee, 'memo', 'cond_fill_fee')
    ));

  UPDATE wu.orders
     SET status = 'filled', filled_qty = o.qty, avg_price = p_price, ledger_tx_id = v_tx
   WHERE id = o.id;

  INSERT INTO wu.fills (order_id, account_id, instrument, side, qty, price, fee, fee_asset, ledger_tx_id)
  VALUES (o.id, p_account, o.instrument, o.side, o.qty, p_price, v_fee, i.quote, v_tx);

  INSERT INTO wu.positions (
    account_id, instrument, side, qty, entry_price, leverage, margin, liq_price, tp, sl, open_fee, open_order_id
  ) VALUES (
    p_account, o.instrument, o.perp_side, o.qty, p_price, o.leverage, v_margin, v_liq,
    o.tp, o.sl, v_fee, o.id
  ) RETURNING id INTO v_pos;

  RETURN wu._finish(p_account, p_key, p_hash, 'fut_conditional_fill', v_tx, jsonb_build_object(
    'orderId', o.id, 'orderType', 'conditional', 'positionId', v_pos, 'symbol', o.instrument, 'side', o.perp_side,
    'leverage', o.leverage, 'margin', v_margin, 'entry', p_price, 'triggerPrice', o.limit_price,
    'qty', o.qty, 'fee', v_fee, 'status', 'filled'));
END $$;

CREATE OR REPLACE FUNCTION wu.paper_state(p_account bigint, p_history_limit int DEFAULT 100) RETURNS jsonb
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
    'orders', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', o.id, 'instrument', o.instrument, 'base', i.base, 'contractSize', i.contract_size,
               'side', o.perp_side, 'orderType', o.type, 'leverage', o.leverage, 'margin', o.order_margin,
               'qty', o.qty, 'limitPrice', CASE WHEN o.type = 'limit' THEN o.limit_price END,
               'triggerPrice', CASE WHEN o.type = 'conditional' THEN o.limit_price END,
               'fee', o.fee, 'tp', o.tp, 'sl', o.sl, 'status', o.status, 'createdAt', o.created_at)
             ORDER BY o.created_at DESC)
        FROM wu.orders o JOIN wu.instruments i ON i.symbol = o.instrument
       WHERE o.account_id = p_account AND o.status = 'open' AND o.type IN ('limit', 'conditional') AND o.intent = 'open'),
      '[]'::jsonb),
    'history', coalesce((
      SELECT jsonb_agg(result ORDER BY created_at DESC)
        FROM (SELECT result, created_at FROM wu.operations
               WHERE account_id = p_account AND op <> 'initial'
               ORDER BY created_at DESC LIMIT p_history_limit) h), '[]'::jsonb)
  )
$$;
