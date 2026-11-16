/** Справка — структура как в design-reference/build/onboarding.py HELP + STORY */

export const GUIDE_STORIES = [
  { slide: 0, label: "Старт" },
  { slide: 1, label: "Баланс" },
  { slide: 2, label: "График" },
  { slide: 3, label: "Сделка" },
  { slide: 4, label: "Защита" },
  { slide: 5, label: "Позиции" },
  { slide: 6, label: "Бот" },
  { slide: 7, label: "Полезное" },
];

export const GUIDE_SECTIONS = [
  { id: "home", title: "Главная", tab: "home", items: ["Баланс USDT", "Прибыль и убыток", "Открытые позиции", "Сделки за сегодня", "Торговый бот", "WhaleList"] },
  { id: "assets", title: "Активы", tab: "assets", items: ["Портфель", "Пополнить USDT", "WhaleList", "Кошелёк и подключения"] },
  { id: "trade", title: "Торговля", tab: "trade", items: ["Фьючерсы и спот", "Выбор пары", "Скрыть нижнее меню"] },
  { id: "chart", title: "График", tab: "trade", items: ["Таймфреймы", "Свечи / линия / Heikin", "Индикаторы", "Автомасштаб", "Полный экран"] },
  { id: "layers", title: "Стакан", tab: "trade", items: ["Глубина", "Лента", "Группировка цен", "Покупки / продажи"] },
  { id: "target", title: "Сделка", tab: "trade", items: ["Лонг и шорт", "Рыночный и лимитный", "Плечо и маржа", "TP / SL", "Цена ликвидации"] },
  { id: "history", title: "Позиции", tab: "trade", items: ["Позиции", "Ордера", "История PnL", "Частичное закрытие"] },
  { id: "bot", title: "Торговый бот", screen: "bot", items: ["Авто-выбор сетапа", "Ручной выбор", "История и статистика"] },
  { id: "users", title: "Рефералы", tab: "referral", items: ["Твоя ссылка", "Квалификация друга", "Начисления"] },
  { id: "wallet", title: "Кошелёк", tab: "usdt", items: ["Пополнение", "Вывод", "История транзакций"] },
];