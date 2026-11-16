import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AUTH_EVENT, isAuthenticated } from "../lib/auth";
import { fetchMeSettings, patchMeSettings } from "../lib/settingsApi";
import { readSettingsCache, setHapticsEnabled, writeSettingsCache } from "../lib/settingsRuntime";
import { applyThemeColors, getTelegramUser } from "../lib/telegram";

const DEFAULTS = {
  theme: "ocean",
  haptics: true,
  hideBalanceOnStart: false,
  notifyTrades: true,
  homePeriod: "24h",
};

const Ctx = createContext(null);

function applyTheme(theme) {
  const t = theme === "mono" ? "mono" : "ocean";
  const root = document.querySelector(".app");
  if (root) root.setAttribute("data-theme", t);
  const bg = t === "mono" ? "#000000" : "#060A12";
  applyThemeColors(bg);
}

/** До React: кэш с прошлого визита — без мигания темы */
export function bootstrapSettingsTheme() {
  const cached = readSettingsCache();
  if (cached?.theme) applyTheme(cached.theme);
}

export function UserSettingsProvider({ children, enabled }) {
  const [settings, setSettings] = useState(() => ({ ...DEFAULTS, ...readSettingsCache() }));
  const [consentOk, setConsentOk] = useState(true);
  const [ready, setReady] = useState(!enabled);
  const [hideBalance, setHideBalance] = useState(() => Boolean(readSettingsCache()?.hideBalanceOnStart));

  const load = useCallback(async () => {
    if (!enabled || !isAuthenticated()) {
      setReady(true);
      return;
    }
    try {
      const data = await fetchMeSettings();
      const s = { ...DEFAULTS, ...(data.settings || {}) };
      setSettings(s);
      writeSettingsCache(s);
      setHapticsEnabled(s.haptics);
      applyTheme(s.theme);
      setConsentOk(Boolean(data.consentOk));
      setHideBalance(s.hideBalanceOnStart);
    } catch {
      const cached = readSettingsCache();
      if (cached) {
        setSettings({ ...DEFAULTS, ...cached });
        applyTheme(cached.theme);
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
    if (!enabled) return;
    setHapticsEnabled(settings.haptics);
    applyTheme(settings.theme);
  }, [enabled, settings.theme, settings.haptics]);

  const save = useCallback(
    async (patch) => {
      const prev = settings;
      const next = { ...prev, ...patch };
      setSettings(next);
      writeSettingsCache(next);
      if ("haptics" in patch) setHapticsEnabled(next.haptics);
      if ("theme" in patch) applyTheme(next.theme);
      if ("hideBalanceOnStart" in patch) setHideBalance(next.hideBalanceOnStart);
      try {
        await patchMeSettings(patch);
      } catch (e) {
        setSettings(prev);
        writeSettingsCache(prev);
        if ("haptics" in patch) setHapticsEnabled(prev.haptics);
        if ("theme" in patch) applyTheme(prev.theme);
        throw e;
      }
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