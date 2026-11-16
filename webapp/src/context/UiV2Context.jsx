import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { AUTH_EVENT, isAuthenticated } from "../lib/auth";
import { fetchUiV2 } from "../lib/uiV2Api";

const UiV2Context = createContext({ enabled: false, mode: "admins", ready: false });

export function UiV2Provider({ children }) {
  const [state, setState] = useState({ enabled: false, mode: "admins", ready: false });

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (!isAuthenticated()) {
        if (!cancelled) setState({ enabled: false, mode: "off", ready: true });
        return;
      }
      fetchUiV2()
        .then((data) => {
          if (!cancelled) setState({ enabled: data.enabled, mode: data.mode, ready: true });
        })
        .catch(() => {
          if (!cancelled) setState({ enabled: false, mode: "admins", ready: true });
        });
    };
    load();
    window.addEventListener(AUTH_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_EVENT, load);
    };
  }, []);

  const value = useMemo(() => state, [state.enabled, state.mode, state.ready]);
  return <UiV2Context.Provider value={value}>{children}</UiV2Context.Provider>;
}

export function useUiV2() {
  return useContext(UiV2Context);
}