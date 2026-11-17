import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AUTH_EVENT, isAuthenticated } from "../lib/auth";
import { fetchMeSettings, patchMeSettings } from "../lib/settingsApi";
import { readSettingsCache, setHapticsEnabled, writeSettingsCache } from "../lib/settingsRuntime";
import { getTelegramUser, syncTelegramChromeFromTheme } from "../lib/telegram";
import { invalidateTerminalTheme } from "../components/terminal/terminalTheme";
import { loadCloudTheme, persistThemeEverywhere, readLocalTheme, writeLocalTheme } from "../lib/themeStorage";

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
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", t);
  }
  invalidateTerminalTheme();
  requestAnimationFrame(() => syncTelegramChromeFromTheme());
}

/** До React: кэш с прошлого визита — без мигания темы */
export function bootstrapSettingsTheme() {
  const t = readLocalTheme() || readSettingsCache()?.theme;
  if (t) applyTheme(t);
  else syncTelegramChromeFromTheme();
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
      const cloudTheme = await loadCloudTheme();
      const localTheme = readLocalTheme();
      const s = { ...DEFAULTS, ...(data.settings || {}) };
      if (localTheme) s.theme = localTheme;
      else if (cloudTheme) s.theme = cloudTheme;
      setSettings(s);
      writeSettingsCache(s);
      writeLocalTheme(s.theme);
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
    if (!enabled) return undefined;
    const t = setTimeout(() => setReady(true), 10_000);
    return () => clearTimeout(t);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    setHapticsEnabled(settings.haptics);
    applyTheme(settings.theme);
  }, [enabled, settings.theme, settings.haptics]);

  const save = useCallback(
    async (patch) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      writeSettingsCache(next);
      if ("theme" in patch) {
        writeLocalTheme(next.theme);
        persistThemeEverywhere(next.theme);
        applyTheme(next.theme);
      }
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
      const themeOnly = Object.keys(patch).length === 1 && "theme" in patch;
      if (themeOnly) return;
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