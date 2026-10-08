-- Справочные данные: активы, инструменты, стартовый тренировочный портфель.

INSERT INTO wu.assets (code, scale) VALUES
  ('USDT', 6), ('USDC', 6),
  ('BTC', 8), ('ETH', 8), ('SOL', 8), ('BNB', 8), ('XRP', 8), ('DOGE', 8), ('ADA', 8), ('AVAX', 8),
  ('LINK', 8), ('DOT', 8), ('TON', 8), ('LTC', 8), ('SUI', 8), ('APT', 8), ('NEAR', 8),
  ('SHIB', 8), ('PEPE', 8), ('WIF', 8), ('BONK', 8), ('FLOKI', 8), ('BOME', 8), ('POPCAT', 8),
  ('MEW', 8), ('TURBO', 8)
ON CONFLICT (code) DO NOTHING;

-- Спот: все тикеры к USDT, без плеча
INSERT INTO wu.instruments (symbol, kind, base, quote, contract_size, qty_step, min_notional, max_leverage)
SELECT code || '-USDT', 'spot', code, 'USDT', 1, 0.00000001, 5, 1
  FROM wu.assets WHERE code NOT IN ('USDT', 'USDC')
ON CONFLICT (symbol) DO NOTHING;

-- Бессрочные фьючерсы. Монеты с очень маленькой ценой — контракт на 1000 монет.
INSERT INTO wu.instruments (symbol, kind, base, quote, contract_size, qty_step, min_notional, max_leverage)
SELECT CASE WHEN code IN ('SHIB', 'PEPE', 'BONK', 'FLOKI') THEN '1000' || code ELSE code END || '-USDT-PERP',
       'perp', code, 'USDT',
       CASE WHEN code IN ('SHIB', 'PEPE', 'BONK', 'FLOKI') THEN 1000 ELSE 1 END,
       0.000000000000000001, 5,
       CASE WHEN code = 'BTC' THEN 125
            WHEN code = 'ETH' THEN 100
            WHEN code IN ('SHIB', 'PEPE', 'WIF', 'BONK', 'FLOKI', 'BOME', 'POPCAT', 'MEW', 'TURBO') THEN 50
            ELSE 75 END
  FROM wu.assets WHERE code NOT IN ('USDT', 'USDC')
ON CONFLICT (symbol) DO NOTHING;

INSERT INTO wu.paper_defaults (asset, amount) VALUES
  ('USDT', 10000), ('USDC', 2500), ('BTC', 0.15), ('ETH', 1.8), ('SOL', 25), ('BNB', 3)
ON CONFLICT (asset) DO NOTHING;
