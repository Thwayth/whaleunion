import { useEffect, useState } from "react";
import { isTelegram } from "../lib/telegram";

const MQ = "(min-width: 1024px)";

/** Сайт в браузере на широком экране — полноэкранный терминал как у Bybit. Mini App остаётся мобильным. */
export function useIsWebDesktop() {
  const [wide, setWide] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(MQ).matches : false,
  );

  useEffect(() => {
    const mql = window.matchMedia(MQ);
    const onChange = () => setWide(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return !isTelegram() && wide;
}

export function isWebBrowser() {
  return !isTelegram();
}
