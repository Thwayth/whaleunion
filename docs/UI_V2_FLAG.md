# Флаг UI v2 (боевой деплой)

## Переменные (сервис `whaleunion`, API)

| Env | Значение | Эффект |
| --- | --- | --- |
| `UI_V2` | `off` | **По умолчанию (код + прод при сбое).** Все видят **legacy** UI (как до §1). |
| `UI_V2` | `admins` | V2 только у `ADMIN_ID` и `UI_V2_USERS`. |
| `UI_V2` | `all` | Все пользователи — V2. |
| `UI_V2_USERS` | `123,456` | Эти Telegram ID всегда получают V2, если `UI_V2 != off`. |

Фронт: `GET /api/me/ui-v2` → `{ enabled, mode }` (один запрос при входе, dedupe).

## Откат без релиза

На Render → **whaleunion** → Environment → `UI_V2=off` → Save (перезапуск API). Static пересобирать не нужно.

## Rollout

1. Деплой `main` с §1 под флагом, `UI_V2=admins`.
2. Вы (admin) проверяете §1 на боевом боте.
3. После «ок» → `UI_V2=all`.
4. Инцидент → сразу `UI_V2=off`, сообщить в чат.

## Legacy

Экраны до §1: `webapp/src/screens/legacy/*` (снимок `main` @ 66fbe81). Остальная навигация общая.