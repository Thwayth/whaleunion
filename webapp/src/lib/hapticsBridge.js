import { getHapticsEnabled } from "./settingsRuntime";

const tg = typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;

export function hapticSelect() {
  if (!getHapticsEnabled()) return;
  try {
    tg?.HapticFeedback?.selectionChanged();
  } catch {
    /* ignore */
  }
}

export function hapticError() {
  if (!getHapticsEnabled()) return;
  try {
    tg?.HapticFeedback?.notificationOccurred("error");
  } catch {
    /* ignore */
  }
}