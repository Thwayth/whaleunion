// Сессия сайта: вход кнопкой «Войти через Telegram» вне Mini App.
// Сервер проверяет подпись Telegram и выдаёт токен; дальше он уходит в заголовке
// Authorization: web <token>. Счёт тот же, что в боте — он привязан к Telegram ID.

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const KEY = "wu:web-session";

/** Событие window: сессия появилась или пропала (вход, выход, истёк срок). */
export const AUTH_EVENT = "wu-auth";

let cached; // undefined — ещё не читали localStorage

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s && typeof s.token === "string" && Number.isFinite(s.expiresAt) && s.user?.id) return s;
  } catch {
    /* повреждённая запись — считаем, что сессии нет */
  }
  return null;
}

/** Действующая сессия сайта: { token, expiresAt, user } или null. */
export function getWebSession() {
  if (cached === undefined) cached = read();
  if (cached && cached.expiresAt <= Date.now()) clearWebSession();
  return cached;
}

function setWebSession(session) {
  cached = session;
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    else localStorage.removeItem(KEY);
  } catch {
    /* приватный режим: сессия проживёт до закрытия вкладки */
  }
  window.dispatchEvent(new Event(AUTH_EVENT));
}

/** Выход: забыть сессию на этом устройстве. */
export function clearWebSession() {
  if (cached === null) return;
  setWebSession(null);
}

/** Обменять данные Telegram Login Widget на сессию. */
export async function loginWithTelegram(widgetUser) {
  let res;
  try {
    res = await fetch(`${API_URL}/api/auth/telegram`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(widgetUser),
    });
  } catch {
    throw new Error("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) {
    const detail =
      data?.error?.message ||
      (typeof data?.detail === "string" ? data.detail : null) ||
      `Не удалось войти (${res.status})`;
    throw new Error(detail);
  }
  setWebSession({
    token: data.token,
    expiresAt: Number(data.expiresAt),
    // Имя и аватар — только для отображения; сервер берёт пользователя из токена
    user: {
      id: data.user.id,
      first_name: widgetUser.first_name || data.user.first_name || "",
      last_name: widgetUser.last_name || "",
      username: widgetUser.username || data.user.username || "",
      photo_url: widgetUser.photo_url || "",
    },
  });
}

// Вход или выход в соседней вкладке
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    cached = read();
    window.dispatchEvent(new Event(AUTH_EVENT));
  });
}
