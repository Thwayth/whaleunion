# WhaleUnion Core API — backend

Phase 1: Paper-счёт на сервере. Источник правды — Postgres (double-entry ledger).
Архитектура и инварианты — в `../ARCHITECTURE.md`.

## Структура
```
backend/
  migrations/            SQL-миграции (схема wu, ledger, функции операций wu.*)
  wu_api/
    main.py              FastAPI: /health, /health/ready, /api/paper/*
    auth.py              проверка Telegram initData (HMAC, auth_date)
    core.py              Core: ExecutionProvider, PaperExecutionProvider (только интерфейсы, без бирж)
    prices.py            серверный ценовой оракул (Phase 1 — демо-формула, Phase 2 — реальный индекс)
    triggers.py          фоновое закрытие по ликвидации / SL / TP
    migrate.py           применение миграций
    db.py                пул asyncpg, ошибки WU4xx → HTTP
  tests/
    sql/core.test.ts     интеграционные тесты денежного ядра на настоящем Postgres (Bun)
    python/              юнит-тесты (unittest): initData, цены, триггеры, хэш запроса
```

## Локальный запуск
```bash
# 1. Postgres (любой способ), например Docker:
docker run -d --name wu-pg -e POSTGRES_PASSWORD=pg -p 5432:5432 postgres:16
export DATABASE_URL=postgresql://postgres:pg@localhost:5432/postgres

# 2. Зависимости и миграции
pip install -r requirements.txt
cd backend && python -m wu_api.migrate && cd ..

# 3. API + бот (в корне репозитория; BOT_TOKEN нужен и для проверки initData)
python bot.py                     # API на http://localhost:8080
curl localhost:8080/health
```
Mini App при локальной разработке: `VITE_API_URL=http://localhost:8080 npm run dev` в `webapp/`,
открывать через Telegram (initData есть только внутри Telegram).

## Тесты
```bash
# денежное ядро (нужен Postgres и Bun)
TEST_PG_URL=postgres://postgres:pg@localhost:5432 bun test backend/tests/sql
# юнит-тесты
cd backend && python -m unittest discover -s tests/python -v
```

## API
Все `/api/*` — с заголовком `Authorization: tma <initData>`. Мутации — с `Idempotency-Key`.
Деньги передаются строками.

| Метод | Путь | Тело |
|---|---|---|
| GET | `/api/paper/state` | — |
| POST | `/api/paper/funds/add` | `{asset, amount}` |
| POST | `/api/paper/funds/remove` | `{asset, amount}` |
| POST | `/api/paper/swap` | `{fromAsset, toAsset, amount}` |
| POST | `/api/paper/reset` | — |
| POST | `/api/paper/spot/orders` | `{instrument: "BTC-USDT", side, qty, limitPrice?}` |
| POST | `/api/paper/perp/positions` | `{instrument: "BTC-USDT-PERP", side, leverage, margin, tp?, sl?}` |
| POST | `/api/paper/perp/positions/{id}/close` | `{ qty? \| pct? }` — частичное или полное закрытие |

Ответ мутации: `{result, state, serverTime}`. Ошибки: `{error: {code, message}}`
(`WU400` неверные данные, `WU402` недостаточно средств → 409, `WU404`, `WU409` конфликт/повтор ключа).
