import { Component, useCallback, useEffect, useRef, useState } from "react";
import BottomNav from "./components/BottomNav";
import Toast from "./components/Toast";
import { setSpikes } from "./lib/admin";
import Onboarding, { TabGuide } from "./components/Onboarding";
import Splash from "./components/Splash";
import { getInitData, getTelegramUser, haptic } from "./lib/telegram";
import { useTelegramBackButton } from "./hooks/useTelegramBackButton.js";
import StrategiesScreen from "./screens/StrategiesScreen";
import AssetsScreen from "./screens/AssetsScreen";
import ConnectExchangeScreen from "./screens/ConnectExchangeScreen";
import ConnectWalletScreen from "./screens/ConnectWalletScreen";
import HomeScreen from "./screens/HomeScreen";
import AdminScreen from "./screens/AdminScreen";
import ReferralScreen from "./screens/ReferralScreen";
import TradeScreen from "./screens/TradeScreen";
import UsdtWalletScreen from "./screens/UsdtWalletScreen";
import { ConnectionProvider } from "./state/connection";
import { PaperProvider } from "./paper/PaperContext";
import { useTradeTabBar, TAB_NAV_HEIGHT } from "./hooks/useTradeTabBar.js";
import { TradeChromeContext } from "./context/TradeChromeContext.jsx";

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
        <div className="wu-card space-y-3 p-5 text-sm text-slate-300">
          <p>Экран не открылся. Можно попробовать снова.</p>
          {this.state.detail ? (
            <p className="break-all font-mono text-[11px] text-amber-400/90">{this.state.detail}</p>
          ) : null}
          <button
            type="button"
            className="w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-white"
            onClick={() => this.setState({ error: null, detail: null })}
          >
            Повторить
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function Shell() {
  const [guide, setGuide] = useState(false);
  const [splash, setSplash] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), 1700);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const user = getTelegramUser();
    const key = `wu-seen-${user?.id || "local"}`;
    let s = {};
    try { s = JSON.parse(localStorage.getItem(key) || "{}"); } catch {}
    if (!s.home) setGuide(true);
    const init = getInitData();
    if (!init) return;
    fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/me/hello`, {
      method: "POST",
      headers: { Authorization: `tma ${init}` },
    }).catch(() => {});
  }, []);

  const finishGuide = () => {
    const user = getTelegramUser();
    const key = `wu-seen-${user?.id || "local"}`;
    let s = {};
    try { s = JSON.parse(localStorage.getItem(key) || "{}"); } catch {}
    s.home = 1;
    localStorage.setItem(key, JSON.stringify(s));
    setGuide(false);
  };
  const [screen, setScreen] = useState(null);
  const [tab, setTab] = useState("home");
  const tradeChrome = useTradeTabBar(tab);

  const [toast, setToast] = useState(null);
  const timer = useRef();
  const notify = useCallback((text) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), text });
    timer.current = setTimeout(() => setToast(null), 2400);
  }, []);

  const openScreen = useCallback((name) => {
    haptic("light");
    setScreen(name);
  }, []);
  const closeScreen = useCallback(() => setScreen(null), []);
  const goTab = useCallback((id) => {
    setScreen(null);
    setTab(id);
  }, []);

  useTelegramBackButton(!!screen, closeScreen);

  useEffect(() => {
    const pull = async () => {
      try {
        const res = await fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/market/spikes`);
        const data = await res.json();
        setSpikes(data.spikes || {});
      } catch {}
    };
    pull();
    const id = setInterval(pull, 2000);
    return () => clearInterval(id);
  }, []);

  const nav = { notify, openScreen, closeScreen, goTab };

  let content;
  if (screen === "exchange") content = <ConnectExchangeScreen {...nav} />;
  else if (screen === "wallet") content = <ConnectWalletScreen {...nav} />;
  else if (screen === "usdt") content = <UsdtWalletScreen {...nav} />;
  else if (screen === "admin") content = <AdminScreen {...nav} onBack={closeScreen} />;
  else if (screen === "referral") content = <ReferralScreen {...nav} onBack={closeScreen} />;
  else if (screen === "strategies") content = <StrategiesScreen {...nav} />;
  else if (tab === "assets") content = <AssetsScreen {...nav} />;
  else if (tab === "trade") content = <TradeScreen {...nav} />;
  else if (tab === "referral") content = <ReferralScreen {...nav} />;
  else content = <HomeScreen {...nav} />;

  const tabGuideId = !screen && (tab === "assets" || tab === "trade") ? tab : null;

  const mainPb = screen
    ? "pb-[calc(env(safe-area-inset-bottom)+28px)]"
    : tab === "trade"
      ? `pb-[calc(env(safe-area-inset-bottom)+${tradeChrome.tabBarVisible ? TAB_NAV_HEIGHT : 0}px)]`
      : "pb-[calc(env(safe-area-inset-bottom)+96px)]";

  return (
    <TradeChromeContext.Provider value={tradeChrome}>
      <div className={`mx-auto min-h-screen w-full max-w-md overflow-x-hidden px-4 pt-4 ${mainPb}`}>
        <div key={screen || tab}>
          <ScreenGuard resetKey={screen || tab}>{content}</ScreenGuard>
        </div>

        {splash && <Splash />}
        {guide && <Onboarding onDone={finishGuide} />}
        {tabGuideId && <TabGuide id={tabGuideId} />}
        {!screen && <BottomNav active={tab} onChange={goTab} hidden={tab === "trade" && !tradeChrome.tabBarVisible} />}
        <Toast message={toast} raised={!screen} />
      </div>
    </TradeChromeContext.Provider>
  );
}

export default function App() {
  return (
    <ConnectionProvider>
      <PaperProvider>
        <Shell />
      </PaperProvider>
    </ConnectionProvider>
  );
}
