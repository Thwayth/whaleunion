import { getTelegramUser } from "../lib/telegram";

const LANG_KEY = "wu:lang";

const dict = {
  ru: {
    long: "Лонг",
    short: "Шорт",
    market: "Рыночный",
    limit: "Лимитный",
    conditional: "Условный",
    cross: "Кросс",
    isolated: "Изолированная",
    avail: "Доступно",
    openLong: "Открыть лонг",
    openShort: "Открыть шорт",
    depth: "Глубина",
    postOnly: "Только мейкер",
    reduceOnly: "Только сокращение",
    reduce: "Сократить",
    sending: "Отправка…",
    book: "Стакан",
    tape: "Сделки",
    pnlHistory: "История PnL",
    last: "Посл.",
    high24: "24ч макс.",
    low24: "24ч мин.",
    vol24: "Объём 24ч",
    mark: "Маркировка",
    funding: "Фандинг",
    fundingIn: "До funding",
  },
  en: {
    long: "Long",
    short: "Short",
    market: "Market",
    limit: "Limit",
    conditional: "Conditional",
    cross: "Cross",
    isolated: "Isolated",
    avail: "Avail",
    openLong: "Open Long",
    openShort: "Open Short",
    depth: "Depth",
    postOnly: "Post-Only",
    reduceOnly: "Reduce-Only",
    reduce: "Reduce",
    sending: "Sending…",
    book: "Order book",
    tape: "Trades",
    pnlHistory: "PnL history",
    last: "Last",
    high24: "24h High",
    low24: "24h Low",
    vol24: "Vol 24h",
    mark: "Mark",
    funding: "Funding",
    fundingIn: "Funding in",
  },
};

export function getLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "ru") return saved;
  } catch {
    /* ignore */
  }
  const code = getTelegramUser()?.language_code || "ru";
  return code.startsWith("en") ? "en" : "ru";
}

export function setLang(lang) {
  try {
    localStorage.setItem(LANG_KEY, lang === "en" ? "en" : "ru");
  } catch {
    /* ignore */
  }
}

export function t(key) {
  const lang = getLang();
  return dict[lang]?.[key] ?? dict.ru[key] ?? key;
}
