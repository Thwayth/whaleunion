-- Обнуление всех депозитов: все зачисленные пополнения помечаются как cancelled.
-- Баланс = Σ credited − Σ withdrawals, поэтому после этого доступно станет 0 (если нет выводов).

UPDATE wallet.deposits
   SET status = 'cancelled',
       note = coalesce(note, '') || ' [reset 2026-10-13]'
 WHERE status = 'credited';
