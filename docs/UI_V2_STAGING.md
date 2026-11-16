# UI v2 — staging

## Боевой Mini App

- **URL:** `WEBAPP_URL` → `https://whaleunion-app.onrender.com` (Render `whaleunion-app`, ветка `main`)
- **BotFather:** не меняем, пока вы не проверите staging.
- **API:** `https://whaleunion.onrender.com` (`VITE_API_URL` при сборке)

## Staging

- **Ветка:** `feature/ui-v2`
- **Сервис Render (blueprint):** `whaleunion-app-staging`
- После `git push origin feature/ui-v2`: в Dashboard → **whaleunion-app-staging** → Deploy latest (или Blue Print sync).

В **CORS_ORIGINS** на сервисе `whaleunion` добавьте URL staging, когда он появится, например:

`https://whaleunion-app-staging.onrender.com`

## Локально

```bash
cd webapp && npm run dev
```

Токены UI v2: `webapp/src/styles/wu/tokens.css` (корень `.app`, `data-theme=ocean|mono`).