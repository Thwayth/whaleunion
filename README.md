# 🐋 WhaleUnion — Telegram-бот (aiogram 3.x)

## Запуск
```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # заполните BOT_TOKEN и ADMIN_ID
python bot.py
```
Важно: админ должен один раз написать боту /start, иначе Telegram не даст боту прислать ему обращение.

## Структура
```
bot.py               точка входа, Dispatcher, глобальные ошибки
config.py            настройки из .env (BOT_TOKEN, ADMIN_ID, ключи бирж)
database/db.py       SQLite: пользователи/баланс, связь обращений с юзерами
services/exchange.py заглушка биржи (сюда подключается Binance/Bybit)
keyboards/inline.py  inline-клавиатуры (CallbackData)
handlers/start.py    /start, /menu, баланс, запуск, стратегии, настройки
handlers/support.py  поддержка: сторона пользователя (FSM)
handlers/admin.py    поддержка: ответы админа (reply или кнопка)
handlers/errors.py   обработчик ошибок + fallback
```

## Деплой на Render
Сервис типа Web Service (Python, регион Frankfurt):
- Build: `pip install -r requirements.txt`
- Start: `python bot.py`
- Environment: `BOT_TOKEN`, `ADMIN_ID` (задаются в дашборде Render, не в коде)

Бот поднимает health-сервер на `$PORT` (`/health`), без него Render не считает сервис живым.
Пока `BOT_TOKEN` не задан, сервис работает в режиме ожидания и не падает.
Внимание: файловая система Render стирается при редеплое, SQLite-база обнулится. Для постоянных данных — Render Postgres.
