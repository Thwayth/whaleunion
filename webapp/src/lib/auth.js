// Единый заголовок Authorization для Mini App и сайта.
// Mini App: tma <initData>. Сайт: web <токен> после «Войти через Telegram».

import { getInitData, isTelegram } from "./telegram";
import { AUTH_EVENT, clearWebSession, getWebSession } from "./webAuth";

export { AUTH_EVENT, clearWebSession, getWebSession, isTelegram };

/** `tma …` | `web …` | null */
export function getAuthHeader() {
  const init = getInitData();
  if (init) return `tma ${init}`;
  const session = getWebSession();
  if (session?.token) return `web ${session.token}`;
  return null;
}

export function isAuthenticated() {
  return Boolean(getAuthHeader());
}

/** Заголовки с Authorization, если пользователь вошёл. */
export function authHeaders(extra = {}) {
  const authorization = getAuthHeader();
  return authorization ? { Authorization: authorization, ...extra } : { ...extra };
}

/** Выйти только с сайта (в Mini App сессии нет — кнопка скрыта). */
export function logoutWeb() {
  if (isTelegram()) return;
  clearWebSession();
}
