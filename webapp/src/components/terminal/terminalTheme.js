/** Палитра терминала из CSS-переменных текущей темы (ocean / mono). */
const FALLBACK = {
  bg: "#0B1120",
  panel: "#111827",
  chartBg: "#0B1120",
  chip: "#1F2937",
  borderSolid: "#1F2937",
  border: "rgba(31, 41, 55, 0.85)",
  grid: "rgba(148, 163, 184, 0.06)",
  axis: "#64748B",
  cross: "#475569",
  text: "#E2E8F0",
  muted: "#94A3B8",
  dim: "#64748B",
  up: "#20B26C",
  upDim: "rgba(32, 178, 108, 0.22)",
  down: "#EF454A",
  downDim: "rgba(239, 69, 74, 0.22)",
  ma7: "#EAB308",
  ma14: "#3B82F6",
  volUp: "rgba(32, 178, 108, 0.35)",
  volDown: "rgba(239, 69, 74, 0.35)",
  ruler: "#A78BFA",
};

let cache = null;
let cacheKey = "";

function themeRoot() {
  return document.querySelector(".app") || document.documentElement;
}

export function readTerminalPalette() {
  const root = themeRoot();
  const st = getComputedStyle(root);
  const v = (name, fb) => st.getPropertyValue(name).trim() || fb;
  const up = v("--up", FALLBACK.up);
  const dn = v("--dn", FALLBACK.down);
  return {
    bg: v("--bg", FALLBACK.bg),
    panel: v("--s1", FALLBACK.panel),
    chartBg: v("--bg", FALLBACK.chartBg),
    chip: v("--s2", FALLBACK.chip),
    borderSolid: v("--bd", FALLBACK.borderSolid),
    border: v("--bd", FALLBACK.border),
    grid: "color-mix(in srgb, var(--mu) 12%, transparent)",
    axis: v("--mu", FALLBACK.axis),
    cross: v("--mu", FALLBACK.cross),
    text: v("--tx", FALLBACK.text),
    muted: v("--mu", FALLBACK.muted),
    dim: v("--mu", FALLBACK.dim),
    up,
    down: dn,
    upDim: v("--up-soft", FALLBACK.upDim),
    downDim: v("--dn-soft", FALLBACK.downDim),
    ma7: FALLBACK.ma7,
    ma14: v("--ac", FALLBACK.ma14),
    volUp: v("--up-soft", FALLBACK.volUp),
    volDown: v("--dn-soft", FALLBACK.volDown),
    ruler: FALLBACK.ruler,
  };
}

function palette() {
  const key = themeRoot().getAttribute("data-theme") || "";
  if (key !== cacheKey || !cache) {
    cache = readTerminalPalette();
    cacheKey = key;
  }
  return cache;
}

export function invalidateTerminalTheme() {
  cache = null;
  cacheKey = "";
}

export const TERMINAL = new Proxy(
  {},
  {
    get(_, prop) {
      if (prop === "then") return undefined;
      return palette()[prop];
    },
  },
);

export const CHART_HEIGHT_VH = 44;

export const terminalBorderStyle = { borderColor: "var(--bd)" };

if (typeof window !== "undefined") {
  const obs = new MutationObserver(() => invalidateTerminalTheme());
  queueMicrotask(() => {
    const root = document.querySelector(".app");
    if (root) obs.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  });
}