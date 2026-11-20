import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AUTH_EVENT, isAuthenticated } from "../lib/auth";
import { fetchMeSettings, patchMeSettings } from "../lib/settingsApi";
import { readSettingsCache, setHapticsEnabled, writeSettingsCache } from "../lib/settingsRuntime";
import { getTelegramUser, syncTelegramChromeFromTheme } from "../lib/telegram";
import { invalidateTerminalTheme } from "../components/terminal/terminalTheme";
import { APP_THEME } from "../lib/theme";

const DEFAULTS = {
  haptics: true,
  hideBalanceOnStart: false,
  notifyTrades: true,
  homePeriod: "24h",
};

const Ctx = createContext(null);

function applyTheme() {
  const root = document.querySelector(".app");
  if (root) root.setAttribute("data-theme", APP_THEME);
  document.documentElement.setAttribute("data-theme", APP_THEME);
  invalidateTerminalTheme();
  requestAnimationFrame(() => syncTelegramChromeFromTheme());
}

export function bootstrapSettingsTheme() {
  applyTheme();
}

export function UserSettingsProvider({ children, enabled }) {
  const [settings, setSettings] = useState(() => ({ ...DEFAULTS, ...readSettingsCache() }));
  const [consentOk, setConsentOk] = useState(true);
  const [ready, setReady] = useState(true);
  const [hideBalance, setHideBalance] = useState(() => Boolean(readSettingsCache()?.hideBalanceOnStart));

  const load = useCallback(async () => {
    if (!enabled || !isAuthenticated()) {
      setReady(true);
      return;
    }
    try {
      const data = await fetchMeSettings();
      const { theme: _theme, themeAt: _themeAt, ...rest } = data.settings || {};
      const s = { ...DEFAULTS, ...rest };
      setSettings(s);
      writeSettingsCache(s);
      setHapticsEnabled(s.haptics);
      applyTheme();
      setConsentOk(Boolean(data.consentOk));
      setHideBalance(s.hideBalanceOnStart);
    } catch {
      const cached = readSettingsCache();
      if (cached) {
        setSettings({ ...DEFAULTS, ...cached });
        applyTheme();
        setHapticsEnabled(cached.haptics !== false);
      }
    } finally {
      setReady(true);
    }
  }, [enabled]);

  useEffect(() => {
    load();
    window.addEventListener(AUTH_EVENT, load);
    return () => window.removeEventListener(AUTH_EVENT, load);
  }, [load]);

  useEffect(() => {
    if (!enabled) return undefined;
    const t = setTimeout(() => setReady(true), 10_000);
    return () => clearTimeout(t);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    setHapticsEnabled(settings.haptics);
    applyTheme();
  }, [enabled, settings.haptics]);

  const save = useCallback(
    async (patch) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      writeSettingsCache(next);
      if ("haptics" in patch) setHapticsEnabled(next.haptics);
      if ("hideBalanceOnStart" in patch) setHideBalance(next.hideBalanceOnStart);

      let lastErr;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await patchMeSettings(patch);
          return;
        } catch (e) {
          lastErr = e;
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          }
        }
      }
      throw lastErr;
    },
    [settings],
  );

  const value = useMemo(
    () => ({
      ready,
      settings,
      consentOk,
      setConsentOk,
      save,
      hideBalance,
      setHideBalance,
      user: getTelegramUser(),
    }),
    [ready, settings, consentOk, save, hideBalance],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUserSettings() {
  const v = useContext(Ctx);
  if (!v) {
    return {
      ready: true,
      settings: DEFAULTS,
      consentOk: true,
      save: async () => {},
      hideBalance: false,
      setHideBalance: () => {},
      user: getTelegramUser(),
    };
  }
  return v;
}