import { createContext, useContext } from "react";
import { TAB_NAV_HEIGHT, TRADE_BAR_HEIGHT } from "../hooks/useTradeTabBar.js";

const defaults = {
  tabBarVisible: true,
  prefHide: false,
  setHideTradeTabBar: async () => {},
  tradeBarBottom: TAB_NAV_HEIGHT,
  bottomInsetPx: TAB_NAV_HEIGHT + TRADE_BAR_HEIGHT,
};

export const TradeChromeContext = createContext(defaults);

export function useTradeChrome() {
  return useContext(TradeChromeContext);
}
