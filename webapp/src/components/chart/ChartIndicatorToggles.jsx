import { haptic } from "../../lib/telegram";
import { TERMINAL } from "../terminal/terminalTheme";

const CHIPS = [
  { id: "ma7", label: "MA7", color: TERMINAL.ma7 },
  { id: "ma14", label: "MA14", color: TERMINAL.ma14 },
  { id: "ma28", label: "MA28", color: "#F97316" },
  { id: "ema12", label: "EMA12", color: "#A78BFA" },
  { id: "boll", label: "BOLL", color: "#94A3B8" },
  { id: "macd", label: "MACD", color: "#38BDF8" },
  { id: "volMa", label: "VolMA", color: TERMINAL.muted },
];

export const DEFAULT_CHART_IND = {
  ma7: true,
  ma14: true,
  ma28: true,
  ema12: false,
  boll: false,
  macd: false,
  volMa: true,
};

const STORAGE_KEY = "wu-chart-ind-v1";

export function loadChartInd() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHART_IND };
    return { ...DEFAULT_CHART_IND, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CHART_IND };
  }
}

export function saveChartInd(ind) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ind));
  } catch {
    /* ignore */
  }
}

export default function ChartIndicatorToggles({ ind, onChange }) {
  const toggle = (id) => {
    haptic("light");
    onChange((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveChartInd(next);
      return next;
    });
  };

  return (
    <div className="flex flex-wrap gap-1 px-1 pb-0.5">
      {CHIPS.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => toggle(c.id)}
          className="rounded px-1.5 py-0.5 text-[9px] font-semibold"
          style={{
            background: ind[c.id] ? "rgba(59, 130, 246, 0.18)" : TERMINAL.chip,
            color: ind[c.id] ? c.color : TERMINAL.muted,
            border: ind[c.id] ? `1px solid ${c.color}44` : "1px solid transparent",
          }}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
