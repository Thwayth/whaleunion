# Preview: ветка `fix-scroll-terminal` (iPhone)

Прод **whaleunion-app** и боевой бот **не трогаем.**

## URL

После деплоя staging с ветки `fix-scroll-terminal`:

**https://whaleunion-app-staging.onrender.com**

API тот же, что у staging: `VITE_API_URL=https://whaleunion.onrender.com` (боевой API — см. [STAGING_SAFETY.md](./STAGING_SAFETY.md)).

## Render (один раз)

1. [Render Dashboard](https://dashboard.render.com) → Static Site **whaleunion-app-staging**.
2. **Settings** → **Branch** → `fix-scroll-terminal` → Save.
3. **Manual Deploy** → Deploy latest commit.
4. Дождаться **Live** (5–10 мин).

Вернуть ветку на `fix/home-v2-safe` или `main` после проверки — по желанию.

## Telegram

**Вариант A — тестовый Mini App (рекомендуется)**  
У staging-бота в BotFather: **Menu Button / Web App URL** = `https://whaleunion-app-staging.onrender.com`.  
Открывать мини-апп **только через этого бота**, не через боевого.

**Вариант B — без смены боевого бота**  
В Safari / Chrome на iPhone: открыть URL staging → «Открыть в Telegram» **не** подставит initData как у Mini App; для scroll/UI допустимо, для API-логина нет. Для полной проверки нужен вариант A.

**Вариант C — inline**  
Если у тестового бота настроен `startapp`, ссылка вида `https://t.me/<staging_bot>?startapp` (имя бота — ваш staging).

## CORS

На сервисе **whaleunion** в `CORS_ORIGINS` должен быть `https://whaleunion-app-staging.onrender.com` (если ещё нет).

## Проверка сборки

В DevTools / View Source: meta `whaleunion-build` и коммит ветки `fix-scroll-terminal`.