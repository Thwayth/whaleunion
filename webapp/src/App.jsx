import { Component, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import BottomNav from "./components/BottomNav";
import Toast from "./components/Toast";
import { setSpikes } from "./lib/admin";
import { TabGuide } from "./components/Onboarding";
import OceanOnboardingKit from "./components/OceanOnboardingKit.jsx";
import { fetchMe } from "./lib/onboardingApi.js";
import { injectImagePreloadLinks, preloadAllOnboardingImages } from "./onboarding/preloadOnboardingImages.js";
import { bootComplete, dismissBootWhenPainted } from "./lib/bootProgress";
import {
  isOnboardingDoneLocal,
  loadOnboardingCloud,
  ONBOARDING_V2_VERSION,
  pickOnboardingDone,
  readOnboardingLocal,
} from "./lib/onboardingStorage";
import ThemePickScreen from "./screens/ThemePickScreen";
import { hasThemeChosen } from "./lib/themeStorage";
import { AUTH_EVENT, getAuthHeader, isAuthenticated, isTelegram } from "./lib/auth";
import { BootError } from "./components/BootScreen";
import { startActivityTracker, trackNav } from "./lib/activityTracker";
import { haptic, syncTelegramChromeFromTheme } from "./lib/telegram";
import { rememberScroll, releaseBodyScrollLock, restoreScroll, scrollAppToTop } from "./lib/scrollChrome";
import { OverlayScreen } from "./components/kit/layout";
import PressHapticsRoot from "./components/motion/PressHapticsRoot";
import TabContentTransition from "./components/motion/TabContentTransition";
import ChromePortal from "./components/ChromePortal";
import { useTelegramBackButton } from "./hooks/useTelegramBackButton.js";
import StrategiesScreen from "./screens/StrategiesScreen";
import AssetsScreen from "./screens/AssetsScreen";
import ConnectExchangeScreen from "./screens/ConnectExchangeScreen";
import ConnectWalletScreen from "./screens/ConnectWalletScreen";
import HomeScreen from "./screens/HomeScreen";
import AdminScreen from "./screens/AdminScreen";
import ReferralScreen from "./screens/ReferralScreen";
import TradeScreen from "./screens/TradeScreen";
import TradeHistoryScreen from "./screens/TradeHistoryScreen";
import UsdtWalletScreen from "./screens/UsdtWalletScreen";
import LoginScreen from "./screens/LoginScreen";
import WebTopNav from "./components/WebTopNav";
import { ConnectionProvider } from "./state/connection";
import { PaperProvider, usePaper } from "./paper/PaperContext";
import { BotStatusProvider } from "./context/BotStatusContext";
import { UiV2Provider } from "./context/UiV2Context";
import { useTradeTabBar, TAB_NAV_HEIGHT } from "./hooks/useTradeTabBar.js";
import { useIsWebDesktop, isWebBrowser } from "./hooks/useIsWebDesktop.js";
import { TradeChromeContext } from "./context/TradeChromeContext.jsx";
import { useKeyboardChromeHide } from "./hooks/useKeyboardChromeHide.js";
import { UserSettingsProvider, useUserSettings } from "./context/UserSettingsContext";
import ProfileScreen from "./screens/ProfileScreen";
import ConsentScreen from "./screens/ConsentScreen";
import GuideScreen from "./screens/GuideScreen";
import LegalScreen from "./screens/LegalScreen";
import TermsScreen from "./screens/TermsScreen";
import ShareScreen from "./screens/ShareScreen";
import BotV2Screen from "./screens/BotV2Screen";
import { ScreenTip, TIP_COPY } from "./components/kit/ScreenTip";

class ScreenGuard extends Component {
  state = { error: null, detail: null };
  static getDerivedStateFromError(error) {
    return { error, detail: error?.message || String(error) };
  }
  componentDidCatch(error, info) {
    console.error("[ScreenGuard]", error, info?.componentStack);
  }
  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null, detail: null });
  }
  render() {
    if (this.state.error) {
      return (
        <BootError
          detail={this.state.detail}
          onRetry={() => this.setState({ error: null, detail: null })}
        />
      );
    }
    return this.props.children;
  }
}

function Shell() {
  const { consentOk, settings } = useUserSettings();
  const [onboarding, setOnboarding] = useState(null);
  const [themePick, setThemePick] = useState(() => !hasThemeChosen());
  const bootDismissed = useRef(false);

  useLayoutEffect(() => {
    if (bootDismissed.current) return undefined;
    bootDismissed.current = true;
    dismissBootWhenPainted(1100);
    return undefined;
  }, []);

  useEffect(() => {
    injectImagePreloadLinks();
    preloadAllOnboardingImages();
  }, []);

  useEffect(() => {
    const authorization = getAuthHeader();
    const force =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("onboarding") === "force";
    const shot =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("screenshot") === "onboarding";
    const api = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
    if (authorization) {
      startActivityTracker();
      fetch(`${api}/api/me/hello`, { method: "POST", headers: { Authorization: authorization } }).catch(() => {});
      const localDone = isOnboardingDoneLocal();
      if (force || shot) {
        setOnboarding({ open: true, preview: force || shot, mode: "carousel", slide: Number(new URLSearchParams(window.location.search).get("slide") || 0) });
        return undefined;
      }
      if (localDone) return undefined;
      Promise.all([fetchMe(), loadOnboardingCloud()])
        .then(([me, cloud]) => {
          const cur = me.onboardingV2CurrentVersion ?? ONBOARDING_V2_VERSION;
          const done = pickOnboardingDone(
            readOnboardingLocal(),
            cloud,
            me.onboardingV2Completed,
            me.onboardingV2Version,
            cur,
          );
          if (done) return;
          const stale = cur > (me.onboardingV2Version ?? 0);
          if (!me.onboardingV2Completed || stale) {
            setOnboarding({
              open: true,
              preview: false,
              mode: "carousel",
              slide: Number(new URLSearchParams(window.location.search).get("slide") || 0),
            });
          }
        })
        .catch(() => {
          if (!isOnboardingDoneLocal()) {
            setOnboarding({ open: true, preview: false, mode: "carousel", slide: 0 });
          }
        });
    } else if (force || shot) {
      setOnboarding({ open: true, preview: true, mode: "carousel", slide: 0 });
    }
    return undefined;
  }, []);

  const [screen, setScreen] = useState(null);
  const [screenExiting, setScreenExiting] = useState(false);
  const [tab, setTab] = useState(() => (isWebBrowser() ? "trade" : "home"));
  const tradeChrome = useTradeTabBar(tab);
  useKeyboardChromeHide();
  const desktop = useIsWebDesktop();
  const web = isWebBrowser();

  const [toast, setToast] = useState(null);
  const timer = useRef();
  const notify = useCallback((text) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), text });
    timer.current = setTimeout(() => setToast(null), 2000);
  }, []);

  const closeOnboarding = useCallback(() => {
    releaseBodyScrollLock();
    syncTelegramChromeFromTheme();
    setOnboarding(null);
    if (!hasThemeChosen()) setThemePick(true);
  }, []);

  useEffect(() => {
    const place = screen || tab;
    if (place) trackNav(place, { screen: screen || null, tab });
  }, [screen, tab]);

  const openScreen = useCallback(
    (name) => {
      haptic("light");
      rememberScroll(screen ? `screen:${screen}` : `tab:${tab}`);
      if (name === "usdt") {
        setScreen(null);
        setTab("usdt");
        scrollAppToTop();
        return;
      }
      setScreen(name);
      scrollAppToTop();
    },
    [screen, tab],
  );
  const closeScreen = useCallback(() => {
    if (screen) {
      setScreenExiting(true);
      window.setTimeout(() => {
        setScreen(null);
        setScreenExiting(false);
        restoreScroll(`tab:${tab}`);
      }, 240);
      return;
    }
    setScreen(null);
    restoreScroll(`tab:${tab}`);
  }, [tab, screen]);
  const goTab = useCallback(
    (id) => {
      rememberScroll(screen ? `screen:${screen}` : `tab:${tab}`);
      setScreen(null);
      setTab(id);
      scrollAppToTop();
    },
    [screen, tab],
  );

  useTelegramBackButton(!!screen, closeScreen);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (!tg?.SettingsButton) return undefined;
    tg.SettingsButton.show();
    const onSettings = () => openScreen("profile");
    tg.SettingsButton.onClick(onSettings);
    return () => {
      try {
        tg.SettingsButton.offClick(onSettings);
        tg.SettingsButton.hide();
      } catch {
        /* ignore */
      }
    };
  }, [openScreen]);

  useEffect(() => {
    const pull = async () => {
      try {
        const res = await fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/market/spikes`);
        const data = await res.json();
        setSpikes(data.spikes || {}, data.serverTime, data.wicks || []);
      } catch {}
    };
    pull();
    const id = setInterval(pull, 400);
    return () => clearInterval(id);
  }, []);

  const nav = { notify, openScreen, closeScreen, goTab };
  const Home = HomeScreen;
  const Referral = ReferralScreen;
  const History = TradeHistoryScreen;
  const Wallet = UsdtWalletScreen;
  const Assets = AssetsScreen;

  if (themePick && !onboarding?.open) {
    return (
      <ThemePickScreen
        onDone={() => {
          setThemePick(false);
        }}
      />
    );
  }

  if (!consentOk) {
    return (
      <ConsentScreen
        consentVersion={1}
        notify={notify}
        openScreen={openScreen}
        onDone={() => goTab("home")}
      />
    );
  }

  let content;
  if (screen === "profile") content = <ProfileScreen {...nav} onBack={closeScreen} />;
  else if (screen === "guide")
    content = (
      <GuideScreen
        {...nav}
        onBack={closeScreen}
        goTab={goTab}
        openGuide={(opts) =>
          setOnboarding({
            open: true,
            preview: true,
            mode: "carousel",
            slide: typeof opts === "object" && opts?.slide != null ? opts.slide : 0,
          })
        }
      />
    );
  else if (screen === "legal") content = <LegalScreen onBack={closeScreen} />;
  else if (screen === "terms") content = <TermsScreen onBack={closeScreen} />;
  else if (screen === "share") content = <ShareScreen onBack={closeScreen} notify={notify} />;
  else if (screen === "bot") content = <BotV2Screen {...nav} onBack={closeScreen} />;
  else if (screen === "exchange") content = <ConnectExchangeScreen {...nav} />;
  else if (screen === "wallet") content = <ConnectWalletScreen {...nav} />;
  else if (screen === "admin") content = <AdminScreen {...nav} onBack={closeScreen} />;
  else if (screen === "referral") content = <Referral {...nav} onBack={closeScreen} />;
  else if (screen === "strategies") content = <StrategiesScreen {...nav} />;
  else if (screen === "history") content = <History {...nav} closeScreen={closeScreen} />;
  else if (tab === "assets") content = <Assets {...nav} />;
  else if (tab === "trade") content = <TradeScreen {...nav} kitUi />;
  else if (tab === "referral") content = <Referral {...nav} onBack={undefined} />;
  else if (tab === "usdt") content = <Wallet {...nav} />;
  else
    content = (
      <Home
        {...nav}
        openGuide={(opts) =>
          setOnboarding({
            open: true,
            preview: true,
            mode: "carousel",
            slide: typeof opts === "object" && opts?.slide != null ? opts.slide : 0,
          })
        }
      />
    );

  const tabGuideId = !screen && (tab === "assets" || tab === "trade") ? tab : null;

  const tradeDesktop = desktop && tab === "trade" && !screen;
  const mainPb = tradeDesktop
    ? "pb-0"
    : screen
      ? "pb-[calc(env(safe-area-inset-bottom)+28px)]"
      : tab === "trade"
        ? `pb-[calc(env(safe-area-inset-bottom)+${tradeChrome.tabBarVisible && !web ? TAB_NAV_HEIGHT : 0}px)]`
        : web
          ? "pb-8"
          : "pb-[calc(env(safe-area-inset-bottom)+112px)]";

  const scrollShellClass = tradeDesktop
    ? `flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-[var(--bg)] ${mainPb}`
    : [
        "app-shell-scroll",
        desktop
          ? "mx-auto min-h-0 w-full max-w-6xl flex-1 px-6 pt-4"
          : "mx-auto min-h-0 w-full max-w-md flex-1 px-4 pt-4",
        mainPb,
      ].join(" ");

  return (
    <TradeChromeContext.Provider value={tradeChrome}>
      <div
        className={`app ui-v2${tradeDesktop ? " trade-lock" : ""}`}
        data-theme={settings.theme === "mono" ? "mono" : "ocean"}
      >
        <div className={`app-frame flex min-h-0 flex-1 flex-col ${web ? "h-[100dvh]" : ""}`}>
          {web && !screen ? <WebTopNav active={tab} onChange={goTab} /> : null}
          <div
            className={scrollShellClass}
            data-app-scroll={!screen && !tradeDesktop ? "main" : undefined}
          >
            {screen ? (
              <ScreenGuard resetKey={screen} onHome={() => { closeScreen(); goTab("home"); }}>
                <OverlayScreen exiting={screenExiting}>{content}</OverlayScreen>
              </ScreenGuard>
            ) : (
              <TabContentTransition activeKey={tab} fill={tradeDesktop} quiet={tradeDesktop || web}>
                <div className={tradeDesktop ? "flex min-h-0 flex-1 flex-col overflow-hidden" : undefined}>
                  <ScreenGuard resetKey={tab} onHome={() => goTab("home")}>
                    {content}
                  </ScreenGuard>
                </div>
              </TabContentTransition>
            )}
            {tabGuideId && !web && !onboarding?.open ? <TabGuide id={tabGuideId} /> : null}
            {!screen && !onboarding?.open && TIP_COPY[tab] ? (
              <ScreenTip id={tab} title={TIP_COPY[tab].title} body={TIP_COPY[tab].body} />
            ) : null}
          </div>
          {onboarding?.open ? (
            <OceanOnboardingKit
              mode={onboarding.mode || "carousel"}
              preview={onboarding.preview}
              initialStep={onboarding.slide ?? 0}
              onDone={closeOnboarding}
            />
          ) : null}
        </div>
        {!screen && !web && !onboarding?.open ? (
          <ChromePortal>
            <BottomNav active={tab} onChange={goTab} hidden={tab === "trade" && !tradeChrome.tabBarVisible} />
          </ChromePortal>
        ) : null}
        <ChromePortal>
          <Toast message={toast} raised={!screen} tab={tab} tradeChrome={tradeChrome} web={web} />
        </ChromePortal>
      </div>
    </TradeChromeContext.Provider>
  );
}

function AuthGate({ children }) {
  const [authed, setAuthed] = useState(() => isAuthenticated());
  const [ready, setReady] = useState(() => !isTelegram() || isAuthenticated());
  const [authTimedOut, setAuthTimedOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      setAuthed(isAuthenticated());
      if (isAuthenticated() || !isTelegram()) setReady(true);
    };
    sync();
    const poll = setInterval(sync, 250);
    const deadline = setTimeout(() => {
      if (!cancelled) {
        setAuthTimedOut(true);
        setReady(true);
      }
    }, 10_000);
    window.addEventListener(AUTH_EVENT, sync);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearTimeout(deadline);
      window.removeEventListener(AUTH_EVENT, sync);
    };
  }, []);

  useEffect(() => {
    if (authed) bootComplete("auth");
  }, [authed]);


  if (authTimedOut && isTelegram() && !isAuthenticated()) {
    return <BootError detail="Не удалось получить данные Telegram. Закройте и откройте мини-апп снова." />;
  }

  if (!ready) return null;

  if (!authed) {
    if (isTelegram()) return null;
    return <LoginScreen />;
  }
  return children;
}

export default function App() {
  return (
    <ConnectionProvider>
      <AuthGate>
        <UiV2Provider>
          <AppWithUiV2 />
        </UiV2Provider>
      </AuthGate>
    </ConnectionProvider>
  );
}

function AppWithUiV2() {
  useEffect(() => {
    document.documentElement.classList.add("ui-v2");
    import("./styles/wu/index.css");
  }, []);

  return (
    <ScreenGuard resetKey="ui-v2" onHome={undefined}>
      <PaperProvider>
        <UserSettingsProvider enabled>
          <BotStatusProvider>
            <PressHapticsRoot>
              <Shell />
            </PressHapticsRoot>
          </BotStatusProvider>
        </UserSettingsProvider>
      </PaperProvider>
    </ScreenGuard>
  );
}
