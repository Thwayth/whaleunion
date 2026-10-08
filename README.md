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
