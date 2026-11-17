import { createContext, useContext, useMemo } from "react";

/** Ветка ui-v2: единственный UI, без флага и legacy. */
const UiV2Context = createContext({ enabled: true, mode: "all", ready: true });

export function UiV2Provider({ children }) {
  const value = useMemo(() => ({ enabled: true, mode: "all", ready: true }), []);
  return <UiV2Context.Provider value={value}>{children}</UiV2Context.Provider>;
}

export function useUiV2() {
  return useContext(UiV2Context);
}