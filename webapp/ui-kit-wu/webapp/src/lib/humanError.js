/** Сообщения об ошибках для UI — без сырого «Load failed» из WebView. */
export function humanError(err, fallback = "Не удалось выполнить операцию") {
  const raw = typeof err === "string" ? err : err?.message;
  if (!raw || typeof raw !== "string") return fallback;
  const m = raw.trim();
  if (/^load failed$/i.test(m) || /^failed to fetch$/i.test(m) || /^network error$/i.test(m)) {
    return "Нет связи с сервером. Проверьте интернет и нажмите «Обновить».";
  }
  if (/^typeerror:/i.test(m) && /fetch/i.test(m)) {
    return "Сервер временно недоступен. Попробуйте обновить через минуту.";
  }
  if (/^ошибка сервера/i.test(m)) return m;
  return m.length > 160 ? fallback : m;
}
