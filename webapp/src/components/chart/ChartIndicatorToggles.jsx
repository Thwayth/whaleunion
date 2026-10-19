import { haptic } from "../../lib/telegram";
import { TERMINAL } from "../terminal/terminalTheme";

const CHIPS = [
  { id: "lineChart", label: "Line", color: TERMINAL.text },
  { id: "ma7", label: "MA7", color: TERMINAL.ma7 },
  { id: "ma14", label: "MA14", color: TERMINAL.ma14 },
  { id: "ma28", label: "MA28", color: "#F97316" },
  { id: "ema12", label: "EMA", color: "#A78BFA" },
  { id: "boll", label: "BOLL", color: "#94A3B8" },
  { id: "mark", label: "Mark", color: "#60A5FA" },
  { id: "sar", label: "SAR", color: "#F472B6" },
  { id: "macd", label: "MACD", color: "#38BDF8" },
  { id: "rsi", label: "RSI", color: "#34D399" },
  { id: "volMa", label: "MAVol", color: TERMINAL.muted },
];

export const DEFAULT_CHART_IND = {
  lineChart: false,
  ma7: true,
  ma14: true,
  ma28: true,
  ema12: false,
  boll: false,
  mark: true,
  sar: false,
  macd: false,
  rsi: false,
  volMa: true,
};

const STORAGE_KEY = "wu-chart-ind-v2";

export function loadChartInd() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("wu-chart-ind-v1");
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

export default function ChartIndicatorToggles({ ind, onChange, compact = false }) {
  const toggle = (id) => {
    haptic("light");
    onChange((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (id === "lineChart" && next.lineChart) {
        /* line mode — ok */
      }
      saveChartInd(next);
      return next;
    });
  };

  return (
    <div
      className={`flex gap-1 ${compact ? "flex-wrap" : "overflow-x-auto scrollbar-none"}`}
      style={{ WebkitOverflowScrolling: "touch" }}
    >
      {CHIPS.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => toggle(c.id)}
          className="shrink-0 rounded px-2 py-0.5 text-[9px] font-semibold"
          style={{
            background: ind[c.id] ? "rgba(59, 130, 246, 0.18)" : TERMINAL.chip,
            color: ind[c.id] ? c.color : TERMINAL.muted,
            border: ind[c.id] ? `1px solid ${c.color}55` : "1px solid transparent",
          }}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
