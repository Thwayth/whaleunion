-- Доступно к выводу = USDT available на paper-счёте (депозиты, админ, торговля, бот, листинги).
-- Списание при заявке на вывод уже уходит через paper ledger (debit_usdt).

CREATE OR REPLACE FUNCTION wallet.paper_usdt_available(p_tg bigint)
RETURNS numeric LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    (SELECT sum(la.balance)
       FROM wu.users u
       JOIN wu.accounts ac ON ac.user_id = u.id AND ac.book = 'paper'
       JOIN wu.ledger_accounts la ON la.account_id = ac.id AND la.book = 'paper'
                                 AND la.asset = 'USDT' AND la.kind = 'available'
      WHERE u.telegram_id = p_tg),
    0)
$$;

CREATE OR REPLACE FUNCTION wallet.balance(p_tg bigint)
RETURNS TABLE (deposited numeric, withdrawn numeric, pending_out numeric, available numeric)
LANGUAGE sql STABLE AS $$
  WITH d AS (
    SELECT coalesce(sum(amount), 0) AS v FROM wallet.deposits
     WHERE telegram_id = p_tg AND status = 'credited'
  ),
  w AS (
    SELECT coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0) AS paid,
           coalesce(sum(amount) FILTER (WHERE status = 'pending'), 0) AS pend
      FROM wallet.withdrawals WHERE telegram_id = p_tg
  )
  SELECT d.v, w.paid, w.pend, greatest(0, wallet.paper_usdt_available(p_tg))
    FROM d, w
$$;
