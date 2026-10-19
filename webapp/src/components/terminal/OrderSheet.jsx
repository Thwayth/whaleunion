import { useEffect } from "react";
import { closingConfirmation } from "../../lib/telegram";
import BottomSheet from "../ui/BottomSheet";
import { t } from "../../i18n";
import FuturesOrderPanel from "./FuturesOrderPanel";

export default function OrderSheet({ open, side, onClose, pair, notify, bookPick }) {
  useEffect(() => {
    closingConfirmation(open);
    return () => closingConfirmation(false);
  }, [open]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={side === "short" ? t("short") : t("long")}
      zIndex={70}
    >
      <FuturesOrderPanel pair={pair} notify={notify} bookPick={bookPick} initialSide={side} embedded />
    </BottomSheet>
  );
}
