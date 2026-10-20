# v10: «Ваш личный океан» + онбординг

## Задача 1 — замена «торговой среды»

| Файл | Где | Было | Стало |
|------|-----|------|-------|
| `handlers/common.py` | `/start`, `/menu` | «ваша торговая среда» | «Ваш личный океан» + новый текст |
| `handlers/start.py` | «О проекте» | «торговая среда для фьючерсной» | «ваш личный океан для фьючерсной» |
| `keyboards/inline.py` | Кнопка WebApp | «Открыть терминал» | «Открыть WhaleUnion» |

## Задача 2 — API

- `GET /api/me` → `onboardingCompleted`, `onboardingVersion`
- `POST /api/me/onboarding/complete`
- `POST /api/me/onboarding/event` → лог сервера
- Миграция `013_onboarding.sql`: `wu.users.onboarding_completed_at`, `onboarding_version`

## Тест

- `?onboarding=force` в URL mini app — показ без записи complete (preview)
- Главная → «Как пользоваться WhaleUnion» — гид без сброса флага

Тексты карточек: `webapp/src/content/onboardingSlides.js`
