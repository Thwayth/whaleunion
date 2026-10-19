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
  try {
    tg.disableVerticalSwipes?.();
  } catch {
    /* Bot API 7.7+ */
  }
  try {
    tg.setBottomBarColor?.("#0B1120");
  } catch {
    /* Bot API 7.10+ */
  }
}

/** Подтверждение закрытия Mini App (Bot API 6.2+). */
export function closingConfirmation(enabled) {
  if (!tg) return;
  try {
    if (enabled) tg.enableClosingConfirmation?.();
    else tg.disableClosingConfirmation?.();
  } catch {
    /* ignore */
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

/** Открыть внешнюю ссылку (браузер / приложение кошелька). */
export function openExternal(url) {
  if (tg?.openLink) tg.openLink(url);
  else window.open(url, "_blank", "noopener");
}

let _backHandler = null;

/** Нативная кнопка «Назад» — один обработчик, без накопления onClick. */
export function bindTelegramBackButton(onBack) {
  if (!tg?.BackButton) return () => {};
  if (_backHandler) {
    try {
      tg.BackButton.offClick(_backHandler);
    } catch {
      /* ignore */
    }
  }
  _backHandler = onBack;
  tg.BackButton.onClick(onBack);
  tg.BackButton.show();
  return () => {
    if (_backHandler === onBack) {
      try {
        tg.BackButton.offClick(onBack);
        tg.BackButton.hide();
      } catch {
        /* ignore */
      }
      _backHandler = null;
    }
  };
}

/** @deprecated используйте bindTelegramBackButton */
export function showBackButton(onBack) {
  return bindTelegramBackButton(onBack);
}

/** Копирование в буфер с фолбэком для старых WebView. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
