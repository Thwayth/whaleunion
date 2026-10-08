// Обёртка над Telegram WebApp SDK.
// Вне Telegram (обычный браузер) всё работает, просто без haptic и initData.

const tg = typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;

/** Запущено ли приложение внутри Telegram (есть подписанные initData). */
export const isTelegram = Boolean(tg && tg.initData);

/** Подготовка окна Mini App: раскрыть на весь экран и покрасить шапку под тему. */
export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor("#0B1120");
    tg.setBackgroundColor("#0B1120");
  } catch {
    /* старые клиенты Telegram не поддерживают — не критично */
  }
}

/** Пользователь из initDataUnsafe — ТОЛЬКО для отображения имени/аватара.
 *  Доверять можно лишь initData, проверенной на сервере (этап 2). */
export function getTelegramUser() {
  return tg?.initDataUnsafe?.user ?? null;
}

/** Сырая строка initData — уйдёт на бэкенд в заголовке для проверки подписи. */
export function getInitData() {
  return tg?.initData ?? "";
}

/** Лёгкая вибрация на нажатия. */
export function haptic(type = "light") {
  try {
    tg?.HapticFeedback?.impactOccurred(type);
  } catch {
    /* ignore */
  }
}

export function hapticSuccess() {
  try {
    tg?.HapticFeedback?.notificationOccurred("success");
  } catch {
    /* ignore */
  }
}

/** Открыть ссылку t.me внутри Telegram (или в новой вкладке в браузере). */
export function openTelegramLink(url) {
  if (tg?.openTelegramLink) tg.openTelegramLink(url);
  else window.open(url, "_blank", "noopener");
}
