import { useCallback, useEffect, useRef, useState } from "react";
import BottomNav from "./components/BottomNav";
import Toast from "./components/Toast";
import { haptic, showBackButton } from "./lib/telegram";
import AssetsScreen from "./screens/AssetsScreen";
import ConnectExchangeScreen from "./screens/ConnectExchangeScreen";
import ConnectWalletScreen from "./screens/ConnectWalletScreen";
import HomeScreen from "./screens/HomeScreen";
import TradeScreen from "./screens/TradeScreen";
import UsdtWalletScreen from "./screens/UsdtWalletScreen";
import { ConnectionProvider } from "./state/connection";
import { PaperProvider } from "./paper/PaperContext";

/**
 * Простой роутер без зависимостей:
 *   tab    — активный нижний таб (home | assets | trade)
 *   screen — экран поверх табов (exchange | wallet | usdt), без нижней панели
 */
function Shell() {
  const [tab, setTab] = useState("home");
  const [screen, setScreen] = useState(null);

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
    window.scrollTo({ top: 0 });
  }, [tab, screen]);

  const nav = { notify, openScreen, closeScreen, goTab };

  let content;
  if (screen === "exchange") content = <ConnectExchangeScreen {...nav} />;
  else if (screen === "wallet") content = <ConnectWalletScreen {...nav} />;
  else if (screen === "usdt") content = <UsdtWalletScreen {...nav} />;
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
      <div key={screen || tab}>{content}</div>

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
