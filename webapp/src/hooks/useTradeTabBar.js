import { useCallback, useEffect, useState } from "react";
import { loadHideTradeTabBar, saveHideTradeTabBar } from "../lib/tradeUiPrefs.js";

/** Высота нижней nav — дублирует --nav-chrome-height в tokens.css (для px-математики в JS). */
export const TAB_NAV_HEIGHT = 82;
export const TRADE_BAR_HEIGHT = 96;
export const TAB_BAR_TRANSITION_MS = 200;

export function useTradeTabBar(activeTab) {
  const [prefHide, setPrefHide] = useState(false);
  const onTrade = activeTab === "trade";

  useEffect(() => {
    loadHideTradeTabBar().then(setPrefHide);
  }, []);

  const tabBarVisible = !onTrade || !prefHide;

  const setHideTradeTabBar = useCallback(async (on) => {
    setPrefHide(on);
    await saveHideTradeTabBar(on);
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
