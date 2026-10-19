const HIGH_LEV_ACK = "wu:highLevRiskAck";
const SKIP_MARKET_CONFIRM = "wu:skipMarketOrderConfirm";

export function hasHighLeverageAck() {
  try {
    return localStorage.getItem(HIGH_LEV_ACK) === "1";
  } catch {
    return false;
  }
}

export function setHighLeverageAck() {
  try {
    localStorage.setItem(HIGH_LEV_ACK, "1");
  } catch {
    /* ignore */
  }
}

export function skipMarketOrderConfirm() {
  try {
    return localStorage.getItem(SKIP_MARKET_CONFIRM) === "1";
  } catch {
    return false;
  }
}

export function setSkipMarketOrderConfirm(on) {
  try {
    if (on) localStorage.setItem(SKIP_MARKET_CONFIRM, "1");
    else localStorage.removeItem(SKIP_MARKET_CONFIRM);
  } catch {
    /* ignore */
  }
}
