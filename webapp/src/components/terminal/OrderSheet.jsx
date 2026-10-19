import BottomSheet from "../ui/BottomSheet";
import { Segmented } from "../ui";
import { haptic } from "../../lib/telegram";
import { t } from "../../i18n";
import FuturesOrderPanel from "./FuturesOrderPanel";

export default function OrderSheet({ open, side, onClose, pair, notify, bookPick, onSideChange, bestAsk, bestBid }) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      zIndex={70}
      header={
        <Segmented
          size="lg"
          value={side === "short" ? "short" : "long"}
          onChange={(v) => {
            haptic("light");
            onSideChange?.(v);
          }}
          options={[
            { id: "long", label: t("long"), tone: "up" },
            { id: "short", label: t("short"), tone: "down" },
          ]}
        />
      }
    >
      <FuturesOrderPanel
        pair={pair}
        notify={notify}
        bookPick={bookPick}
        initialSide={side}
        embedded
        sheetSide={side}
        bestAsk={bestAsk}
        bestBid={bestBid}
      />
    </BottomSheet>
  );
}
