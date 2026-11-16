const KEY = "wu:demoMode";

/** Режим «ДЕМО» — отдельный флаг UI (торговля остаётся paper ledger). */
export function isDemoMode() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoMode(on) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
