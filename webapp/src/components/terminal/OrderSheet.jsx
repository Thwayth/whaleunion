import BottomSheet from "../ui/BottomSheet";
import { Segmented } from "../ui";
import { haptic } from "../../lib/telegram";
import { t } from "../../i18n";
import FuturesOrderPanel from "./FuturesOrderPanel";

export default function OrderSheet({ open, side, onClose, pair, notify, bookPick, onSideChange, bestAsk, bestBid, kitUi = false }) {
  const active = side === "short" ? "short" : "long";
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      zIndex={70}
      kitUi={kitUi}
      showClose={!kitUi}
      header={
        kitUi ? (
          <div className="col gap12 w-full">
          <div className="between">
            <span className="h t20">{pair?.contractBase}/USDT</span>
            <button type="button" className="ib" aria-label="Закрыть" onClick={onClose}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div className="side w-full">
            {[
              { id: "long", label: t("long") },
              { id: "short", label: t("short") },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`${opt.id} ${active === opt.id ? "on" : ""}`}
                onClick={() => {
                  haptic("light");
                  onSideChange?.(opt.id);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          </div>
        ) : (
          <Segmented
            size="lg"
            value={active}
            onChange={(v) => {
              haptic("light");
              onSideChange?.(v);
            }}
            options={[
              { id: "long", label: t("long"), tone: "up" },
              { id: "short", label: t("short"), tone: "down" },
            ]}
          />
        )
      }
    >
      <div className={kitUi ? "term-kit" : undefined}>
        <FuturesOrderPanel
          pair={pair}
          notify={notify}
          bookPick={bookPick}
          initialSide={side}
          embedded
          sheetSide={side}
          bestAsk={bestAsk}
          bestBid={bestBid}
          kitUi={kitUi}
        />
      </div>
    </BottomSheet>
  );
}
