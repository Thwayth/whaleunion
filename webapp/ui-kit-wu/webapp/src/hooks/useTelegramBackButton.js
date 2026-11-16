import { useEffect, useRef } from "react";
import { bindTelegramBackButton } from "../lib/telegram.js";

/** Единственный паттерн для Telegram BackButton — зависимость только от isOpen. */
export function useTelegramBackButton(isOpen, onClose) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return undefined;
    return bindTelegramBackButton(() => onCloseRef.current?.());
  }, [isOpen]);
}
