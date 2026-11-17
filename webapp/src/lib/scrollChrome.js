/** Сброс прокрутки и снятие залипших блокировок после шторок / обучения. */

const scrollPositions = new Map();

export function getAppScrollEl() {
  if (typeof document === "undefined") return null;
  return document.querySelector('[data-app-scroll="main"]');
}

function readMainScrollTop() {
  const main = getAppScrollEl();
  if (main) return main.scrollTop;
  return window.scrollY || document.documentElement.scrollTop || 0;
}

function writeMainScrollTop(y) {
  const main = getAppScrollEl();
  if (main) main.scrollTop = y;
  else window.scrollTo(0, y);
}

export function rememberScroll(key) {
  if (!key) return;
  scrollPositions.set(key, readMainScrollTop());
  document.querySelectorAll("[data-app-scroll]").forEach((el) => {
    scrollPositions.set(`${key}:${el.dataset.appScroll || "main"}`, el.scrollTop);
  });
}

export function restoreScroll(key) {
  if (!key) return;
  const y = scrollPositions.get(key) ?? 0;
  requestAnimationFrame(() => {
    writeMainScrollTop(y);
    document.querySelectorAll("[data-app-scroll]").forEach((el) => {
      const k = `${key}:${el.dataset.appScroll || "main"}`;
      if (scrollPositions.has(k)) el.scrollTop = scrollPositions.get(k);
    });
  });
}

export function scrollAppToTop() {
  requestAnimationFrame(() => {
    writeMainScrollTop(0);
    document.querySelectorAll("[data-app-scroll]").forEach((el) => {
      el.scrollTop = 0;
    });
  });
}

/** Снять position:fixed с body, если шторка не разморозила его. */
export function releaseBodyScrollLock() {
  const b = document.body;
  if (!b) return;
  const top = b.style.top;
  if (b.style.position === "fixed" && top) {
    const y = Math.abs(parseInt(top, 10) || 0);
    b.style.overflow = "";
    b.style.position = "";
    b.style.top = "";
    b.style.width = "";
    window.scrollTo(0, y);
    return;
  }
  if (b.style.overflow === "hidden" && b.style.position === "fixed") {
    b.style.overflow = "";
    b.style.position = "";
    b.style.top = "";
    b.style.width = "";
    window.scrollTo(0, 0);
  }
}