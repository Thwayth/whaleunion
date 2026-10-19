import { fmtPrice } from "../../data/markets";
import { haptic } from "../../lib/telegram";
import { t } from "../../i18n";
import { TERMINAL } from "./terminalTheme";

export default function StickyTradeBar({ price, onLong, onShort }) {
  return (
    <div
      className="fixed inset-x-0 bottom-[calc(52px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-2 border-t border-line/80 bg-[#0B1120]/95 px-3 py-2.5 backdrop-blur-md md:hidden"
      style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}
    >
      <div className="flex min-w-[88px] flex-col justify-center text-left leading-tight">
        <div className="text-[9px] text-slate-500">Mark</div>
        <div className="text-sm font-bold tabular-nums leading-snug text-white">{fmtPrice(price)}</div>
      </div>
      <button
        type="button"
        onClick={() => { haptic("light"); onLong(); }}
        className="min-h-[44px] flex-1 rounded-xl bg-up py-2.5 text-sm font-bold text-ink"
      >
        {t("long")}
      </button>
      <button
        type="button"
        onClick={() => { haptic("light"); onShort(); }}
        className="min-h-[44px] flex-1 rounded-xl bg-down py-2.5 text-sm font-bold text-white"
      >
        {t("short")}
      </button>
    </div>
  );
}
