import { haptic } from "../../lib/telegram";
import { TERMINAL } from "../terminal/terminalTheme";

const CHIPS = [
  { id: "ma7", label: "MA7", color: TERMINAL.ma7 },
  { id: "ma14", label: "MA14", color: TERMINAL.ma14 },
  { id: "ma28", label: "MA28", color: "#F97316" },
  { id: "ema12", label: "EMA12", color: "#A78BFA" },
  { id: "vwap", label: "VWAP", color: "#E879F9" },
  { id: "boll", label: "BOLL", color: "#94A3B8" },
  { id: "macd", label: "MACD", color: "#38BDF8" },
  { id: "rsi", label: "RSI", color: "#F472B6" },
  { id: "volMa", label: "MAVol", color: TERMINAL.muted },
];

export const DEFAULT_CHART_IND = {
  ma7: true,
  ma14: true,
  ma28: true,
  boll: false,
  macd: false,
  volMa: true,
  ema12: false,
  vwap: false,
  mark: false,
  sar: false,
  rsi: false,
  stoch: false,
  lineChart: false,
};

const STORAGE_KEY = "wu-chart-ind-v3";

export function loadChartInd() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("wu-chart-ind-v2");
    if (!raw) return { ...DEFAULT_CHART_IND };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_CHART_IND, ...parsed, lineChart: false, mark: false, sar: false };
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

export default function ChartIndicatorToggles({ ind, onChange, compact = false, kitUi = false }) {
  const toggle = (id) => {
    haptic("light");
    onChange((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveChartInd(next);
      return next;
    });
  };

  return (
    <div
      className={kitUi ? "flex flex-nowrap gap-1 overflow-x-auto scrollbar-none px-3" : "flex flex-nowrap gap-1 overflow-x-auto scrollbar-none"}
      style={{ WebkitOverflowScrolling: "touch" }}
    >
      {CHIPS.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => toggle(c.id)}
          className={
            kitUi
              ? `chip shrink-0 t11${ind[c.id] ? " ac" : " line"}`
              : "shrink-0 rounded px-2 py-0.5 text-[9px] font-semibold"
          }
          style={
            kitUi
              ? undefined
              : {
                  background: ind[c.id] ? "rgba(59, 130, 246, 0.18)" : TERMINAL.chip,
                  color: ind[c.id] ? c.color : TERMINAL.muted,
                  border: ind[c.id] ? `1px solid ${c.color}55` : "1px solid transparent",
                }
          }
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
