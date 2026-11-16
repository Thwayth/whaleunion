import { useCallback, useEffect, useState } from "react";
import { loadHideTradeTabBar, saveHideTradeTabBar } from "../lib/tradeUiPrefs.js";

/** Высоты нижнего chrome (px), без safe-area. */
export const TAB_NAV_HEIGHT = 56;
export const TRADE_BAR_HEIGHT = 96;
export const TAB_BAR_TRANSITION_MS = 200;

export function useTradeTabBar(activeTab) {
  const [prefHide, setPrefHide] = useState(false);
  const [scrollHidden, setScrollHidden] = useState(false);
  const onTrade = activeTab === "trade";

  useEffect(() => {
    loadHideTradeTabBar().then(setPrefHide);
  }, []);

  useEffect(() => {
    if (!onTrade || prefHide) {
      setScrollHidden(false);
      return undefined;
    }
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y < 24) setScrollHidden(false);
        else if (y > lastY + 8) setScrollHidden(true);
        else if (y < lastY - 8) setScrollHidden(false);
        lastY = y;
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [onTrade, prefHide]);

  const tabBarVisible = !onTrade || (!prefHide && !scrollHidden);

  const setHideTradeTabBar = useCallback(async (on) => {
    setPrefHide(on);
    await saveHideTradeTabBar(on);
    if (on) setScrollHidden(false);
  }, []);

  const tradeBarBottom = tabBarVisible ? TAB_NAV_HEIGHT : 0;

  return {
    tabBarVisible,
    prefHide,
    setHideTradeTabBar,
    tradeBarBottom,
    bottomInsetPx: tradeBarBottom + TRADE_BAR_HEIGHT,
  };
}
