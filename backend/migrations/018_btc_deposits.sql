-- Пополнение в Bitcoin: адрес казны BTC + сеть 'btc' в заявках на пополнение.
-- Автопроверки нет — зачисляется админом вручную (/credit USER_ID СУММА btc TX).

ALTER TABLE wallet.deposits DROP CONSTRAINT IF EXISTS deposits_network_check;
ALTER TABLE wallet.deposits ADD CONSTRAINT deposits_network_check
  CHECK (network IN ('bep20', 'erc20', 'trc20', 'sol', 'btc', 'gateway'));

ALTER TABLE wallet.treasury DROP CONSTRAINT IF EXISTS treasury_network_check;
ALTER TABLE wallet.treasury ADD CONSTRAINT treasury_network_check
  CHECK (network IN ('bep20', 'erc20', 'trc20', 'sol', 'btc'));
