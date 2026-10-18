/** Единая палитра терминала (Bybit-like): один фон на всю вкладку торговли. */
export const TERMINAL = {
  bg: "#0B0E11",
  /** Панели и стакан — тот же фон, отличие только линией */
  panel: "#0B0E11",
  chartBg: "#0B0E11",
  chip: "#1E2329",
  borderSolid: "#1E2329",
  border: "rgba(30, 35, 41, 0.92)",
  grid: "rgba(148, 163, 184, 0.06)",
  axis: "#848E9C",
  cross: "#5E6673",
  text: "#EAECEF",
  muted: "#848E9C",
  dim: "#5E6673",
  up: "#20B26C",
  upDim: "rgba(32, 178, 108, 0.22)",
  down: "#EF454A",
  downDim: "rgba(239, 69, 74, 0.22)",
  ma7: "#EAB308",
  ma14: "#3B82F6",
  volUp: "rgba(32, 178, 108, 0.35)",
  volDown: "rgba(239, 69, 74, 0.35)",
  ruler: "#A78BFA",
  accent: "#F0B90B",
};

export const CHART_HEIGHT_VH = 48;

/** Общая обводка блоков терминала */
export const terminalBorderStyle = { borderColor: TERMINAL.borderSolid };
