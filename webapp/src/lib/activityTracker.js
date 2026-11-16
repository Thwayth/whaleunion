// Клиентский трекер UI: вкладки, экраны, клики → POST /api/activity пакетами.
import { getAuthHeader } from "./auth";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const FLUSH_MS = 2000;
const MAX_BATCH = 30;

let queue = [];
let timer = null;
let started = false;
let lastNavKey = "";

function push(kind, label, payload = {}) {
  if (!getAuthHeader()) return;
  queue.push({
    source: "ui",
    kind,
    label: String(label || kind).slice(0, 240),
    path: typeof window !== "undefined" ? window.location.pathname : "",
    payload: { ...payload, t: Date.now() },
  });
  if (queue.length >= MAX_BATCH) flush();
  else schedule();
}

function schedule() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    flush();
  }, FLUSH_MS);
}

export async function flush() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const authorization = getAuthHeader();
  if (!authorization || !queue.length) {
    queue = [];
    return;
  }
  const events = queue.splice(0, MAX_BATCH);
  try {
    await fetch(`${API_URL}/api/activity`, {
      method: "POST",
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ events }),
      keepalive: true,
    });
  } catch {
    // не возвращаем в очередь — не раздуваем при офлайне
  }
}

/** Смена вкладки / экрана. */
export function trackNav(place, extra = {}) {
  const key = `${place}:${JSON.stringify(extra)}`;
  if (key === lastNavKey) return;
  lastNavKey = key;
  push("ui.nav", `Экран: ${place}`, { place, ...extra });
}

export function trackAction(label, payload = {}) {
  push("ui.action", label, payload);
}

function clickLabel(el) {
  if (!el) return "";
  const explicit = el.getAttribute?.("data-wu-track");
  if (explicit) return explicit;
  const aria = el.getAttribute?.("aria-label");
  if (aria) return aria.slice(0, 80);
  const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  if (text) return text.slice(0, 80);
  return el.tagName?.toLowerCase?.() || "click";
}

function onClick(e) {
  const t = e.target?.closest?.("button, a, [role='button'], [data-wu-track]");
  if (!t) return;
  // не логируем каждый тик админки/графика
  if (t.closest?.("[data-wu-no-track]")) return;
  trackAction(`Клик: ${clickLabel(t)}`, {
    tag: t.tagName?.toLowerCase?.(),
  });
}

function onVisibility() {
  push("ui.visibility", document.visibilityState === "visible" ? "Вкладка активна" : "Вкладка скрыта", {
    state: document.visibilityState,
  });
}

/** Один раз при старте приложения после входа. */
export function startActivityTracker() {
  if (started || typeof window === "undefined") return;
  started = true;
  document.addEventListener("click", onClick, true);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", () => {
    flush();
  });
  push("ui.session", "Сессия UI открыта", {
    ua: navigator.userAgent.slice(0, 120),
    w: window.innerWidth,
    h: window.innerHeight,
  });
}
