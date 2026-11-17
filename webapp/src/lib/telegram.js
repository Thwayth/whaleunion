// Обёртка над Telegram WebApp SDK.
// Вне Telegram (обычный браузер) — вход через Login Widget (см. webAuth.js).

import { getWebSession } from "./webAuth";
import { getHapticsEnabled } from "./settingsRuntime";

const tg = typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;

/** Запущено ли приложение внутри Telegram (есть подписанные initData). Функция — initData может появиться чуть позже ready(). */
export function isTelegram() {
  if (typeof window === "undefined") return false;
  const w = window.Telegram?.WebApp;
  return Boolean(w && w.initData);
}

/** HEX фона из --bg на .app (или fallback по data-theme). */
export function readThemeBgHex() {
  const root = document.querySelector(".app") || document.documentElement;
  const raw = getComputedStyle(root).getPropertyValue("--bg").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw) || /^#[0-9a-fA-F]{3}$/.test(raw)) return raw;
  const theme = root.getAttribute?.("data-theme");
  return theme === "mono" ? "#000000" : "#060A12";
}

/** Перекрасить шапку / фон Mini App под текущую тему. */
export function syncTelegramChromeFromTheme() {
  applyThemeColors(readThemeBgHex());
}

/** Подготовка окна Mini App: раскрыть на весь экран и покрасить шапку под тему. */
export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  syncTelegramChromeFromTheme();
  try {
    tg.disableVerticalSwipes?.();
  } catch {
    /* Bot API 7.7+ */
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

/** Пользователь для UI (имя/аватар). На сайте — из сессии после Login Widget.
 *  Для API доверять только заголовку Authorization, проверенному на сервере. */
export function getTelegramUser() {
  return tg?.initDataUnsafe?.user ?? getWebSession()?.user ?? null;
}

/** Сырая строка initData — уйдёт на бэкенд в заголовке для проверки подписи. */
export function getInitData() {
  return tg?.initData ?? "";
}

/** Лёгкая вибрация на нажатия. */
export function haptic(type = "light") {
  if (!getHapticsEnabled()) return;
  try {
    tg?.HapticFeedback?.impactOccurred(type);
  } catch {
    /* ignore */
  }
}

export function applyThemeColors(bg = "#060A12") {
  if (!tg) return;
  try {
    tg.setHeaderColor?.(bg);
    tg.setBackgroundColor?.(bg);
    tg.setBottomBarColor?.(bg);
  } catch {
    /* ignore */
  }
}

export function setVerticalSwipesEnabled(enabled) {
  if (!tg) return;
  try {
    if (enabled) tg.enableVerticalSwipes?.();
    else tg.disableVerticalSwipes?.();
  } catch {
    /* Bot API 7.7+ */
  }
}

export function hapticSuccess() {
  if (!getHapticsEnabled()) return;
  try {
    tg?.HapticFeedback?.notificationOccurred("success");
  } catch {
    /* ignore */
  }
}

/** Открыть ссылку t.me внутри Telegram (или в новой вкладке в браузере). */
export function openTelegramLink(url) {
  try {
    if (tg?.openTelegramLink) tg.openTelegramLink(url);
    else window.open(url, "_blank", "noopener");
  } catch {
    /* Mini App может бросить при возврате из share */
  }
  return Promise.resolve();
}

/** Открыть внешнюю ссылку (браузер / приложение кошелька). */
export function openExternal(url) {
  if (tg?.openLink) tg.openLink(url);
  else window.open(url, "_blank", "noopener");
}

let _backDepth = 0;
const _backHandlers = new Set();

/** Нативная кнопка «Назад» — ref-count, show/hide без мигания. */
export function bindTelegramBackButton(onBack) {
  if (!tg?.BackButton) return () => {};
  tg.BackButton.onClick(onBack);
  _backHandlers.add(onBack);
  if (_backDepth === 0) {
    try {
      tg.BackButton.show();
    } catch {
      /* ignore */
    }
  }
  _backDepth += 1;
  return () => {
    if (!_backHandlers.has(onBack)) return;
    try {
      tg.BackButton.offClick(onBack);
    } catch {
      /* ignore */
    }
    _backHandlers.delete(onBack);
    _backDepth = Math.max(0, _backDepth - 1);
    if (_backDepth === 0) {
      try {
        tg.BackButton.hide();
      } catch {
        /* ignore */
      }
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
