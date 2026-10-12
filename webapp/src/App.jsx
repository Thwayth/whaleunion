import { Component, useCallback, useEffect, useRef, useState } from "react";
import BottomNav from "./components/BottomNav";
import Toast from "./components/Toast";
import { setSpikes } from "./lib/admin";
import Onboarding from "./components/Onboarding";
import Splash from "./components/Splash";
import { getInitData, getTelegramUser, haptic, showBackButton } from "./lib/telegram";
import StrategiesScreen from "./screens/StrategiesScreen";
import AssetsScreen from "./screens/AssetsScreen";
import ConnectExchangeScreen from "./screens/ConnectExchangeScreen";
import ConnectWalletScreen from "./screens/ConnectWalletScreen";
import HomeScreen from "./screens/HomeScreen";
import AdminScreen from "./screens/AdminScreen";
import TradeScreen from "./screens/TradeScreen";
import UsdtWalletScreen from "./screens/UsdtWalletScreen";
import { ConnectionProvider } from "./state/connection";
import { PaperProvider } from "./paper/PaperContext";

/**
 * Простой роутер без зависимостей:
 *   tab    — активный нижний таб (home | assets | trade)
 *   screen — экран поверх табов (exchange | wallet | usdt), без нижней панели
 */
class ScreenGuard extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (this.state.error) {
      return (
        <div className="wu-card p-5 text-sm text-slate-300">
          Экран не открылся. Закройте вкладку и зайдите снова.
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
    const key = `wu-guide-${user?.id || "local"}`;
    if (!localStorage.getItem(key)) setGuide(true);
    const init = getInitData();
    if (!init) return;
    fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/me/hello`, {
      method: "POST",
      headers: { Authorization: `tma ${init}` },
    }).catch(() => {});
  }, []);

  const finishGuide = () => {
    const user = getTelegramUser();
    localStorage.setItem(`wu-guide-${user?.id || "local"}`, "1");
    setGuide(false);
  };
  const [screen, setScreen] = useState(null);
  const [tab, setTab] = useState("home");

  // Тосты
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

  // Нативная кнопка «Назад» Telegram на вложенных экранах
  useEffect(() => (screen ? showBackButton(closeScreen) : undefined), [screen, closeScreen]);

  // Каждый переход — наверх страницы
  useEffect(() => {
    const pull = async () => {
      try {
        const res = await fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/market/spikes`);
        const data = await res.json();
        setSpikes(data.spikes || {});
      } catch {
        /* график останется на обычной цене */
      }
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
  else if (screen === "strategies") content = <StrategiesScreen {...nav} />;
  else if (tab === "assets") content = <AssetsScreen {...nav} />;
  else if (tab === "trade") content = <TradeScreen {...nav} />;
  else content = <HomeScreen {...nav} />;

  return (
    <div
      className={`mx-auto min-h-screen w-full max-w-md px-4 pt-4 ${
        screen ? "pb-[calc(env(safe-area-inset-bottom)+28px)]" : "pb-[calc(env(safe-area-inset-bottom)+96px)]"
      }`}
    >
      {/* key — чтобы при смене экрана заново проигрывались анимации появления */}
      <div key={screen || tab}>
        <ScreenGuard resetKey={screen || tab}>{content}</ScreenGuard>
      </div>

      {splash && <Splash />}
      {guide && <Onboarding onDone={finishGuide} />}
      {!screen && <BottomNav active={tab} onChange={goTab} />}
      <Toast message={toast} raised={!screen} />
    </div>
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
