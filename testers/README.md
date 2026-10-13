# Test Avatars

10 виртуальных пользователей (Alice–Jack), которые ходят в живой API и проверяют основные сценарии.

## Что проверяют
- `/health`
- `/api/me/hello` — создание счёта
- `/api/paper/state` — баланс USDT для торговли
- `/api/wallet` — реальные депозиты
- `/api/referral` — реферальный код
- `/api/me/override` — процент листинга

## Запуск локально
```bash
BOT_TOKEN=your_token API_URL=https://whaleunion.onrender.com python testers/avatars.py
```

## GitHub Actions
Workflow `.github/workflows/avatars.yml` запускается каждые 6 часов и вручную.

Нужен секрет `BOT_TOKEN` в Settings → Secrets and variables → Actions.
