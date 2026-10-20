import { ONBOARDING_SLIDES } from "./content/slides.js";

/** Явное имя файла на слайд (public/onboarding/). */
export const SLIDE_IMAGE_FILE = {
  welcome: "welcome.jpg",
  wallet: "wallet.jpg",
  chart: "chart.jpg",
  trade: "trade.jpg",
  risk: "risk.jpg",
  positions: "positions.png",
  bot: "bot.jpg",
  more: "more.jpg",
};

const urlCache = new Map();
const loadPromises = new Map();

function publicUrl(filename) {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}onboarding/${filename}`.replace(/\/{2,}/g, "/").replace(":/", "://");
}

export function slideImageUrl(slideId) {
  const file = SLIDE_IMAGE_FILE[slideId];
  return file ? publicUrl(file) : null;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "sync";
    img.onload = () => resolve(url);
    img.onerror = () => reject(new Error(`onboarding image: ${url}`));
    img.src = url;
  });
}

/** Синхронно после preload. */
export function getCachedSlideImageUrl(slideId) {
  return urlCache.get(slideId) ?? null;
}

export async function preloadSlideImage(slideId) {
  if (urlCache.has(slideId)) return urlCache.get(slideId);
  if (loadPromises.has(slideId)) return loadPromises.get(slideId);

  const url = slideImageUrl(slideId);
  if (!url) return null;

  const p = loadImage(url)
    .then((resolved) => {
      urlCache.set(slideId, resolved);
      loadPromises.delete(slideId);
      return resolved;
    })
    .catch((err) => {
      loadPromises.delete(slideId);
      console.warn(err);
      return null;
    });

  loadPromises.set(slideId, p);
  return p;
}

export async function preloadAllOnboardingImages() {
  const ids = ONBOARDING_SLIDES.map((s) => s.id);
  await Promise.all(ids.map(preloadSlideImage));
  return ids.map((id) => urlCache.get(id)).filter(Boolean);
}

export function injectImagePreloadLinks() {
  if (typeof document === "undefined") return;
  ONBOARDING_SLIDES.forEach((s) => {
    const href = slideImageUrl(s.id);
    if (!href || document.querySelector(`link[rel="preload"][href="${href}"]`)) return;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = href;
    document.head.appendChild(link);
  });
}
