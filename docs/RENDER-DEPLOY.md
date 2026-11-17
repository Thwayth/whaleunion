# Render: whaleunion-app

**Автодеплой с `main` отключён вручную** (после инцидента P0 — чёрный экран из‑за портала chrome).

Перед деплоем Mini App:

1. Локально: `cd webapp && npm run build && npm run test:boot`
2. Проверить `webapp/screenshots-p0-fix/*.png` (5 вкладок + шторка пополнения)
3. Deploy только после явного «ок» от владельца

В [Render Dashboard](https://dashboard.render.com) → **whaleunion-app** → Settings → **Auto-Deploy** → **Off** (ветка `main`).

Деплой вручную: **Manual Deploy** → выбрать коммит с зелёным `test:boot`.