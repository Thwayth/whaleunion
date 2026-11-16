-- Paper audit: reset отменяет висящие ордера, partial close пересчитывает liq, TP/SL идемпотентно.

CREATE OR REPLACE FUNCTION wu.paper_reset(p_account bigint, p_key text, p_hash text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; v_tx bigint; v_entries jsonb;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;

  UPDATE wu.orders SET status = 'cancelled'
   WHERE account_id = p_account AND status = 'open' AND intent = 'open' AND type IN ('limit', 'conditional');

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

DROP FUNCTION IF EXISTS wu.paper_perp_close(bigint, text, text, uuid, numeric, numeric, text, numeric);

CREATE FUNCTION wu.paper_perp_close(
  p_account bigint, p_key text, p_hash text, p_position uuid,
  p_price numeric, p_fee_rate numeric, p_reason text,
  p_close_qty numeric DEFAULT NULL,
  p_mmr numeric DEFAULT 0.004
)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_prev jsonb; v_tx bigint; p wu.positions; i wu.instruments; v_dir int; v_gross numeric;
  v_fee numeric; v_loss numeric; v_profit numeric; v_entries jsonb; v_realized numeric;
  v_order uuid; v_scale int;
  v_close_qty numeric; v_ratio numeric; v_margin_part numeric; v_open_fee_part numeric;
  v_partial boolean; v_remain_qty numeric; v_remain_margin numeric; v_liq numeric;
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

  v_close_qty := coalesce(p_close_qty, p.qty);
  IF v_close_qty <= 0 THEN PERFORM wu._fail('WU400', 'Размер закрытия должен быть больше нуля'); END IF;
  IF v_close_qty > p.qty THEN PERFORM wu._fail('WU400', 'Размер закрытия больше позиции'); END IF;
  IF p_reason = 'liq' AND v_close_qty < p.qty THEN PERFORM wu._fail('WU400', 'Ликвидация только полностью'); END IF;

  v_partial := v_close_qty < p.qty;
  v_ratio := v_close_qty / p.qty;
  v_margin_part := round(p.margin * v_ratio, v_scale);
  v_open_fee_part := round(p.open_fee * v_ratio, v_scale);

  v_dir   := CASE p.side WHEN 'long' THEN 1 ELSE -1 END;
  v_gross := round((p_price - p.entry_price) * v_close_qty * v_dir, v_scale);

  IF p_reason = 'liq' THEN
    v_fee := 0; v_loss := p.margin; v_profit := 0;
    v_entries := jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'margin'), 'side', 'D', 'amount', p.margin, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_counterparty'), 'side', 'C', 'amount', p.margin, 'memo', 'pnl'));
  ELSE
    v_fee    := round(v_close_qty * p_price * p_fee_rate, v_scale);
    v_profit := greatest(v_gross, 0);
    v_loss   := least(greatest(-v_gross, 0), v_margin_part);
    v_fee    := least(v_fee, v_margin_part - v_loss + v_profit);
    v_entries := jsonb_build_array(
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'margin'), 'side', 'D', 'amount', v_margin_part, 'memo', 'release'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'C', 'amount', v_margin_part, 'memo', 'release'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_counterparty'), 'side', 'D', 'amount', v_profit, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'C', 'amount', v_profit, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'D', 'amount', v_loss, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_counterparty'), 'side', 'C', 'amount', v_loss, 'memo', 'pnl'),
      jsonb_build_object('la', wu._la('paper', p_account, i.quote, 'available'), 'side', 'D', 'amount', v_fee, 'memo', 'fee'),
      jsonb_build_object('la', wu._la('paper', NULL, i.quote, 'system_fees'), 'side', 'C', 'amount', v_fee, 'memo', 'fee'));
  END IF;

  v_tx := wu._post('paper', p_account, CASE WHEN p_reason = 'liq' THEN 'perp_liquidation' ELSE 'perp_close' END, p_key,
    jsonb_build_object('position', p.id, 'reason', p_reason, 'closeQty', v_close_qty, 'partial', v_partial), v_entries);

  v_realized := v_profit - v_loss - v_fee - v_open_fee_part;

  INSERT INTO wu.orders (account_id, instrument, side, type, intent, qty, status, filled_qty, avg_price, fee, operation_key, ledger_tx_id)
  VALUES (p_account, p.instrument, CASE WHEN p.side = 'long' THEN 'sell' ELSE 'buy' END, 'market', 'close',
          v_close_qty, 'filled', v_close_qty, p_price, v_fee, p_key, v_tx)
  RETURNING id INTO v_order;
  INSERT INTO wu.fills (order_id, account_id, instrument, side, qty, price, fee, fee_asset, ledger_tx_id)
  VALUES (v_order, p_account, p.instrument, CASE WHEN p.side = 'long' THEN 'sell' ELSE 'buy' END, v_close_qty, p_price, v_fee, i.quote, v_tx);

  IF v_partial THEN
    v_remain_qty := p.qty - v_close_qty;
    v_remain_margin := p.margin - v_margin_part;
    IF v_remain_qty <= 0 OR v_remain_margin <= 0 THEN
      PERFORM wu._fail('WU400', 'После закрытия позиция должна остаться положительной');
    END IF;
    v_liq := CASE WHEN p.side = 'long'
      THEN p.entry_price * (1 - 1.0 / p.leverage + p_mmr)
      ELSE p.entry_price * (1 + 1.0 / p.leverage - p_mmr) END;
    UPDATE wu.positions
       SET qty = v_remain_qty,
           margin = v_remain_margin,
           open_fee = p.open_fee - v_open_fee_part,
           liq_price = v_liq
     WHERE id = p.id;
  ELSE
    UPDATE wu.positions
       SET status = CASE WHEN p_reason = 'liq' THEN 'liquidated' ELSE 'closed' END,
           exit_price = p_price, realized_pnl = v_realized, close_reason = p_reason,
           close_order_id = v_order, closed_at = now()
     WHERE id = p.id;
  END IF;

  RETURN wu._finish(p_account, p_key, p_hash, 'fut_close', v_tx, jsonb_build_object(
    'positionId', p.id, 'symbol', p.instrument, 'side', p.side, 'leverage', p.leverage,
    'entry', p.entry_price, 'exit', p_price, 'qty', v_close_qty, 'pnl', v_realized, 'reason', p_reason, 'fee', v_fee,
    'margin', v_margin_part,
    'partial', v_partial,
    'remainingQty', CASE WHEN v_partial THEN p.qty - v_close_qty ELSE NULL END,
    'remainingMargin', CASE WHEN v_partial THEN p.margin - v_margin_part ELSE NULL END));
END $$;

CREATE OR REPLACE FUNCTION wu.paper_perp_tpsl_update(
  p_account bigint, p_key text, p_hash text, p_position uuid,
  p_tp numeric, p_sl numeric, p_mmr numeric DEFAULT 0.004
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_prev jsonb; p wu.positions; v_long boolean; v_liq numeric;
BEGIN
  v_prev := wu._begin(p_account, p_key, p_hash);
  IF v_prev IS NOT NULL THEN RETURN v_prev; END IF;

  SELECT * INTO p FROM wu.positions WHERE id = p_position AND account_id = p_account FOR UPDATE;
  IF NOT FOUND THEN PERFORM wu._fail('WU404', 'Позиция не найдена'); END IF;
  IF p.status <> 'open' THEN PERFORM wu._fail('WU409', 'Позиция уже закрыта'); END IF;

  v_long := p.side = 'long';
  v_liq := CASE WHEN v_long
    THEN p.entry_price * (1 - 1.0 / p.leverage + p_mmr)
    ELSE p.entry_price * (1 + 1.0 / p.leverage - p_mmr) END;

  IF p_tp IS NOT NULL AND (CASE WHEN v_long THEN p_tp <= p.entry_price ELSE p_tp >= p.entry_price END) THEN
    PERFORM wu._fail('WU400', CASE WHEN v_long THEN 'TP должен быть выше цены входа' ELSE 'TP должен быть ниже цены входа' END);
  END IF;
  IF p_sl IS NOT NULL AND (CASE WHEN v_long THEN p_sl >= p.entry_price ELSE p_sl <= p.entry_price END) THEN
    PERFORM wu._fail('WU400', CASE WHEN v_long THEN 'SL должен быть ниже цены входа' ELSE 'SL должен быть выше цены входа' END);
  END IF;
  IF p_sl IS NOT NULL AND (CASE WHEN v_long THEN p_sl <= v_liq ELSE p_sl >= v_liq END) THEN
    PERFORM wu._fail('WU400', 'SL за ценой ликвидации');
  END IF;

  UPDATE wu.positions SET tp = p_tp, sl = p_sl WHERE id = p.id;

  RETURN wu._finish(p_account, p_key, p_hash, 'fut_tpsl', NULL, jsonb_build_object(
    'positionId', p.id, 'symbol', p.instrument, 'tp', p_tp, 'sl', p_sl));
END $$;
