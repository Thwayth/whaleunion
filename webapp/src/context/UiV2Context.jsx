import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { AUTH_EVENT, isAuthenticated } from "../lib/auth";
import { fetchUiV2 } from "../lib/uiV2Api";

const UI_V2_TIMEOUT_MS = 3000;

const UiV2Context = createContext({ enabled: false, mode: "off", ready: false });

export function UiV2Provider({ children }) {
  const [state, setState] = useState({ enabled: false, mode: "off", ready: false });

  useEffect(() => {
    let cancelled = false;
    let settled = false;

    const finish = (patch) => {
      if (cancelled || settled) return;
      settled = true;
      const enabled = patch.enabled === true;
      setState({ enabled, mode: patch.mode || "off", ready: true });
    };

    const timeout = setTimeout(() => finish({ enabled: false, mode: "off" }), UI_V2_TIMEOUT_MS);

    const load = () => {
      if (!isAuthenticated()) {
        finish({ enabled: false, mode: "off" });
        return;
      }
      fetchUiV2()
        .then((data) => finish({ enabled: data.enabled, mode: data.mode }))
        .catch(() => finish({ enabled: false, mode: "off" }));
    };

    load();
    window.addEventListener(AUTH_EVENT, load);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      window.removeEventListener(AUTH_EVENT, load);
    };
  }, []);

  const value = useMemo(() => state, [state.enabled, state.mode, state.ready]);
  return <UiV2Context.Provider value={value}>{children}</UiV2Context.Provider>;
}

export function useUiV2() {
  return useContext(UiV2Context);
}