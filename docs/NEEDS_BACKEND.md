# Нужен бэкенд (раздел 15)

| Элемент | Экран | Что нужно |
| --- | --- | --- |
| Уведомления (лента, алерты) | notifications | API ленты событий и ценовых алертов |
| Колокольчик на главной | home | `GET /api/notifications` + `unreadCount` (FUNCTIONS.md §1.1) |
| Профиль / настройки | profile | `GET/PATCH /api/me/settings`, экран #profile (§13) |
| Экран #share (карточка сделки) | share | Полноэкранный шаринг §11 — пока Telegram share URL |