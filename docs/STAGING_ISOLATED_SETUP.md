# Изолированный staging (API + БД + бот)

Сейчас **whaleunion-app-staging** собирается с `VITE_API_URL=https://whaleunion.onrender.com` → **тот же боевой API и Postgres**. Для этапов **3+** (терминал, бот, вывод, ордера) нужна песочница.

## Целевая схема

| Компонент | Render / имя | Назначение |
| --- | --- | --- |
| **API** | `whaleunion-staging` (новый web Python) | Копия `whaleunion`, свои env |
| **БД** | Postgres `whaleunion-staging` | Пустая или сиды тестовых пользователей |
| **Статика** | `whaleunion-app-staging` | `VITE_API_URL=https://whaleunion-staging.onrender.com` |
| **Telegram** | Отдельный бот @… | `MINI_APP_URL` → staging static URL, `WEBHOOK`/токен от staging-бота |

## Что нужно от вас

1. **Render**
   - Создать **Postgres** (Free/Starter) для staging.
   - Создать **Web Service** `whaleunion-staging`: репозиторий `Thwayth/whaleunion`, ветка `fix/home-v2-safe` (или `staging-api`), `startCommand: python bot.py` / тот же что prod, **отдельные** env (см. ниже).
   - В `whaleunion-app-staging` → Environment → `VITE_API_URL` = URL нового API (пересборка static).

2. **Переменные окружения staging API** (от prod **не копировать** секреты казны на реальные кошельки)
   - `DATABASE_URL` → новая Postgres.
   - `TELEGRAM_BOT_TOKEN` → **тестовый** бот (BotFather).
   - `MINI_APP_URL` → `https://whaleunion-app-staging.onrender.com` (или ваш URL).
   - Тестовые **deposit addresses** / treasury — отдельные кошельки или заглушки.
   - `ENV=staging` (если добавим флаг в коде для отключения реальных выплат — опционально).

3. **BotFather**
   - Новый бот, Web App URL = staging static.
   - Для проверки UI открывать мини-апп **через staging-бота**, не через боевого.

4. **Данные**
   - Прогнать миграции на новой БД (`backend/migrations/*`).
   - 1–2 тестовых Telegram `user_id` с paper/балансом (ручное зачисление или сид).

5. **Доступ**
   - Дайте в чат: URL staging API, подтверждение что Postgres отдельная, имя тестового бота.

## До изоляции (текущее)

- Пункты **1–2** ТЗ: только **просмотр** на staging (без бота / ордеров / вывода).
- **Боевой** мини-апп на `main` — без мержа до «ок»; старый UI там **ожидаемо**.

## Blueprint (бэклог в репо)

В `render.yaml` можно добавить сервис `whaleunion-staging` после появления Postgres и секретов — отдельным коммитом.