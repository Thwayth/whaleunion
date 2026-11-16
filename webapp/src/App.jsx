import { Component, useCallback, useEffect, useRef, useState } from "react";
import BottomNav from "./components/BottomNav";
import BottomNavLegacy from "./components/legacy/BottomNav";
import Toast from "./components/Toast";
import { setSpikes } from "./lib/admin";
import { TabGuide } from "./components/Onboarding";
import OceanOnboarding from "./components/OceanOnboarding.jsx";
import OceanOnboardingKit from "./components/OceanOnboardingKit.jsx";
import { fetchMe } from "./lib/onboardingApi.js";
import { injectImagePreloadLinks, preloadAllOnboardingImages } from "./onboarding/preloadOnboardingImages.js";
import { setDemoMode } from "./lib/demoMode.js";
import Splash from "./components/Splash";
import { AUTH_EVENT, getAuthHeader, isAuthenticated, isTelegram } from "./lib/auth";
import { BootError, BootSplash } from "./components/BootScreen";
import { startActivityTracker, trackNav } from "./lib/activityTracker";
import { haptic, syncTelegramChromeFromTheme } from "./lib/telegram";
import { rememberScroll, releaseBodyScrollLock, restoreScroll, scrollAppToTop } from "./lib/scrollChrome";
import { OverlayScreen } from "./components/kit/layout";
import PressHapticsRoot from "./components/motion/PressHapticsRoot";
import TabContentTransition from "./components/motion/TabContentTransition";
import { useTelegramBackButton } from "./hooks/useTelegramBackButton.js";
import StrategiesScreen from "./screens/StrategiesScreen";
import AssetsScreen from "./screens/AssetsScreen";
import ConnectExchangeScreen from "./screens/ConnectExchangeScreen";
import ConnectWalletScreen from "./screens/ConnectWalletScreen";
import HomeScreen from "./screens/HomeScreen";
import HomeScreenLegacy from "./screens/legacy/HomeScreen";
import AdminScreen from "./screens/AdminScreen";
import ReferralScreen from "./screens/ReferralScreen";
import ReferralScreenLegacy from "./screens/legacy/ReferralScreen";
import TradeScreen from "./screens/TradeScreen";
import TradeScreenLegacy from "./screens/legacy/TradeScreen";
import TradeHistoryScreen from "./screens/TradeHistoryScreen";
import TradeHistoryScreenLegacy from "./screens/legacy/TradeHistoryScreen";
import UsdtWalletScreen from "./screens/UsdtWalletScreen";
import UsdtWalletScreenLegacy from "./screens/legacy/UsdtWalletScreen";
import AssetsScreenLegacy from "./screens/legacy/AssetsScreen";
import LoginScreen from "./screens/LoginScreen";
import WebTopNav from "./components/WebTopNav";
import { ConnectionProvider } from "./state/connection";
import { PaperProvider } from "./paper/PaperContext";
import { BotStatusProvider } from "./context/BotStatusContext";
import { UiV2Provider, useUiV2 } from "./context/UiV2Context";
import { useTradeTabBar, TAB_NAV_HEIGHT } from "./hooks/useTradeTabBar.js";
import { useIsWebDesktop, isWebBrowser } from "./hooks/useIsWebDesktop.js";
import { TradeChromeContext } from "./context/TradeChromeContext.jsx";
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
  const { enabled: uiV2, ready: uiV2Ready } = useUiV2();
  const { consentOk, ready: settingsReady } = useUserSettings();
  const [onboarding, setOnboarding] = useState(null);
  const [splash, setSplash] = useState(true);
  const [bootStuck, setBootStuck] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), 1700);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setBootStuck(true), 10_000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    injectImagePreloadLinks();
    preloadAllOnboardingImages();
  }, []);

  useEffect(() => {
    if (!uiV2Ready) return undefined;
    const authorization = getAuthHeader();
    const force =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("onboarding") === "force";
    const api = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
    if (authorization) {
      startActivityTracker();
      fetch(`${api}/api/me/hello`, { method: "POST", headers: { Authorization: authorization } }).catch(() => {});
      fetchMe()
        .then((me) => {
          if (uiV2) {
            const stale =
              (me.onboardingV2CurrentVersion ?? 0) > (me.onboardingV2Version ?? 0);
            if (force || !me.onboardingV2Completed || stale) {
              setOnboarding({ open: true, preview: force, mode: "carousel", slide: 0 });
            }
          } else {
            const stale =
              (me.onboardingCurrentVersion ?? 0) > (me.onboardingVersion ?? 0);
            if (force || !me.onboardingCompleted || stale) {
              setOnboarding({ open: true, preview: force, mode: "carousel" });
            }
          }
        })
        .catch(() => {
          if (force) setOnboarding({ open: true, preview: true, mode: "carousel", slide: 0 });
        });
    } else if (force) {
      setOnboarding({ open: true, preview: true, mode: "carousel", slide: uiV2 ? 0 : undefined });
    }
    return undefined;
  }, [uiV2Ready, uiV2]);

  const [screen, setScreen] = useState(null);
  const [screenExiting, setScreenExiting] = useState(false);
  const [tab, setTab] = useState(() => (isWebBrowser() ? "trade" : "home"));
  const tradeChrome = useTradeTabBar(tab);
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
    if (uiV2 && screen) {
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
  }, [tab, uiV2, screen]);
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
    if (!uiV2 || !tg?.SettingsButton) return undefined;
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
  }, [uiV2, openScreen]);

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
  const Home = uiV2 ? HomeScreen : HomeScreenLegacy;
  const Referral = uiV2 ? ReferralScreen : ReferralScreenLegacy;
  const History = uiV2 ? TradeHistoryScreen : TradeHistoryScreenLegacy;
  const Wallet = uiV2 ? UsdtWalletScreen : UsdtWalletScreenLegacy;
  const Assets = uiV2 ? AssetsScreen : AssetsScreenLegacy;

  if (!uiV2Ready || (uiV2 && !settingsReady)) {
    if (bootStuck) return <BootError onRetry={() => window.location.reload()} />;
    return <BootSplash />;
  }

  if (uiV2 && !consentOk) {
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
  else if (screen === "bot") content = uiV2 ? <BotV2Screen {...nav} onBack={closeScreen} /> : null;
  else if (screen === "exchange") content = <ConnectExchangeScreen {...nav} />;
  else if (screen === "wallet") content = <ConnectWalletScreen {...nav} />;
  else if (screen === "admin") content = <AdminScreen {...nav} onBack={closeScreen} />;
  else if (screen === "referral") content = <Referral {...nav} onBack={closeScreen} />;
  else if (screen === "strategies") content = <StrategiesScreen {...nav} />;
  else if (screen === "history") content = <History {...nav} closeScreen={closeScreen} />;
  else if (tab === "assets") content = <Assets {...nav} />;
  else if (tab === "trade") content = uiV2 ? <TradeScreen {...nav} kitUi /> : <TradeScreenLegacy {...nav} />;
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

  const shellClass = tradeDesktop
    ? `flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-[var(--bg)] ${mainPb}`
    : desktop
      ? `mx-auto min-h-0 w-full max-w-6xl flex-1 overflow-x-hidden px-6 pt-4 ${mainPb}`
      : web
        ? `mx-auto min-h-0 w-full max-w-md flex-1 overflow-x-hidden px-4 pt-4 ${mainPb}`
        : `mx-auto min-h-screen w-full max-w-md overflow-x-hidden px-4 pt-4 ${mainPb}`;

  return (
    <TradeChromeContext.Provider value={tradeChrome}>
      <div
        className={`app${uiV2 ? " ui-v2" : ""}${tradeDesktop ? " trade-lock" : ""}`}
        data-theme="ocean"
      >
      <div className={web ? "flex h-[100dvh] min-h-0 flex-col overflow-hidden bg-[var(--bg)]" : undefined}>
        {web && !screen ? <WebTopNav active={tab} onChange={goTab} legacy={!uiV2} /> : null}
        <div className={shellClass || undefined} data-app-scroll={uiV2 && !screen && !tradeDesktop ? "main" : undefined}>
          {uiV2 && screen ? (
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

          {splash && <Splash />}
          {onboarding?.open ? (
            uiV2 ? (
              <OceanOnboardingKit
                mode={onboarding.mode || "carousel"}
                preview={onboarding.preview}
                initialStep={onboarding.slide ?? 0}
                onDone={closeOnboarding}
                onStartTrade={() => {
                  closeOnboarding();
                  goTab("trade");
                }}
              />
            ) : (
              <OceanOnboarding
                mode={onboarding.mode || "carousel"}
                preview={onboarding.preview}
                onDone={closeOnboarding}
                onGoHome={() => {
                  closeOnboarding();
                  goTab("home");
                }}
                onOpenWallet={() => {
                  closeOnboarding();
                  openScreen("usdt");
                }}
                onStartDemo={() => {
                  setDemoMode(true);
                  closeOnboarding();
                  goTab("trade");
                }}
                onStartTrade={() => {
                  closeOnboarding();
                  goTab("trade");
                }}
              />
            )
          ) : null}
          {tabGuideId && !web ? <TabGuide id={tabGuideId} /> : null}
          {uiV2 && !screen && TIP_COPY[tab] ? (
            <ScreenTip id={tab} title={TIP_COPY[tab].title} body={TIP_COPY[tab].body} />
          ) : null}
          {!screen && !web ? (
            uiV2 ? (
              <BottomNav active={tab} onChange={goTab} hidden={tab === "trade" && !tradeChrome.tabBarVisible} />
            ) : (
              <BottomNavLegacy active={tab} onChange={goTab} hidden={tab === "trade" && !tradeChrome.tabBarVisible} />
            )
          ) : null}
          <Toast message={toast} raised={!screen} />
        </div>
      </div>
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

  if (authTimedOut && isTelegram() && !isAuthenticated()) {
    return <BootError detail="Не удалось получить данные Telegram. Закройте и откройте мини-апп снова." />;
  }
  if (!ready) return <BootSplash label="WhaleUnion…" />;
  if (!authed) {
    if (isTelegram()) return <BootSplash label="Авторизация…" />;
    return <LoginScreen />;
  }
  return children;
}

function BotStatusOptional({ enabled, children }) {
  if (enabled) return <BotStatusProvider>{children}</BotStatusProvider>;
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
  const { enabled: uiV2 } = useUiV2();

  useEffect(() => {
    const html = document.documentElement;
    if (uiV2) {
      html.classList.add("ui-v2");
      import("./styles/wu/index.css");
    } else {
      html.classList.remove("ui-v2");
    }
    return () => html.classList.remove("ui-v2");
  }, [uiV2]);

  return (
    <ScreenGuard resetKey={uiV2 ? "ui-v2" : "legacy"} onHome={undefined}>
      <PaperProvider>
        <UserSettingsProvider enabled={uiV2}>
          <BotStatusOptional enabled={uiV2}>
            <PressHapticsRoot>
              <Shell />
            </PressHapticsRoot>
          </BotStatusOptional>
        </UserSettingsProvider>
      </PaperProvider>
    </ScreenGuard>
  );
}
