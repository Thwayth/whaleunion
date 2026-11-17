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
      header={
        kitUi ? (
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
