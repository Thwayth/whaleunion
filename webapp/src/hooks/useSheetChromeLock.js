import { useEffect } from "react";
import { registerSheetOpen } from "../lib/sheetChromeLock.js";

/** Скрывает nav/trade-bar через body.sheet-open, пока открыта самописная шторка. */
export function useSheetChromeLock(open) {
  useEffect(() => {
    if (!open) return undefined;
    return registerSheetOpen();
  }, [open]);
}