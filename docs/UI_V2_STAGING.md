# UI v2 — staging

## Боевой Mini App

- **URL:** `WEBAPP_URL` → `https://whaleunion-app.onrender.com` (Render `whaleunion-app`, ветка `main`)
- **BotFather:** не меняем, пока вы не проверите staging.
- **API:** `https://whaleunion.onrender.com` (`VITE_API_URL` при сборке)

## Staging

- **Ветка:** `fix/home-v2-safe`
- **URL:** [https://whaleunion-app-staging.onrender.com](https://whaleunion-app-staging.onrender.com)
- **Сервис Render:** `whaleunion-app-staging`
- После `git push origin fix/home-v2-safe`: Deploy latest на **whaleunion-app-staging** (или Blue Print sync).
- Проверка в Telegram: отдельный staging-бот или BotFather → тестовый Mini App URL = staging URL выше (боевой `@WhaleUniobot` не трогаем).

В **CORS_ORIGINS** на сервисе `whaleunion` добавьте URL staging, когда он появится, например:

`https://whaleunion-app-staging.onrender.com`

## Локально

```bash
cd webapp && npm run dev
```

Токены UI v2: `webapp/src/styles/wu/tokens.css` (корень `.app`, `data-theme=ocean|mono`).