import { useCallback, useRef, useState } from "react";
import ActionGrid from "./components/ActionGrid";
import BalanceCard from "./components/BalanceCard";
import Header from "./components/Header";
import { IconShield } from "./components/Icons";
import Skeleton from "./components/Skeleton";
import StatCards from "./components/StatCards";
import Toast from "./components/Toast";
import TradeHistory from "./components/TradeHistory";
import { useDashboard } from "./data/useDashboard";
import { getTelegramUser, haptic, hapticSuccess, openTelegramLink } from "./lib/telegram";

// Username бота для кнопки «Поддержка» (можно переопределить в VITE_BOT_USERNAME)
const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";

export default function App() {
  const { data, loading, updatedAt, refresh } = useDashboard();
  const user = getTelegramUser();

  // Тосты
  const [toast, setToast] = useState(null);
  const timer = useRef();
  const notify = useCallback((text) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), text });
    timer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  const handleRefresh = async () => {
    if (loading) return;
    haptic("light");
    await refresh();
    hapticSuccess();
    notify("Данные обновлены");
  };

  const soon = (what) => () => {
    haptic("light");
    notify(`${what} — на следующем этапе`);
  };

  const handleSupport = () => {
    haptic("light");
    openTelegramLink(`https://t.me/${BOT_USERNAME}`);
  };

  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-4 pb-[calc(env(safe-area-inset-bottom)+28px)] pt-4">
      <Header user={user} exchange={data?.exchange} />

      <main className="mt-5 space-y-3">
        {!data ? (
          <Skeleton />
        ) : (
          <>
            <BalanceCard data={data} loading={loading} />
            <StatCards openPositions={data.openPositions} tradesToday={data.tradesToday} />
            <ActionGrid
              onRefresh={handleRefresh}
              refreshing={loading}
              onStrategies={soon("Стратегии")}
              onConnect={soon("Подключение биржи")}
              onSupport={handleSupport}
              connected={Boolean(data.exchange)}
            />
            <TradeHistory trades={data.trades} demo={!data.exchange} />

            {updatedAt && (
              <p className="text-center text-[11px] text-slate-600">
                Обновлено в {updatedAt.toLocaleTimeString("ru-RU")}
              </p>
            )}
          </>
        )}

        {/* Принцип безопасности платформы */}
        <div className="flex gap-2.5 rounded-2xl border border-line/60 px-3.5 py-3 text-[11px] leading-relaxed text-slate-500">
          <IconShield size={16} className="mt-0.5 shrink-0 text-accent-soft" />
          <span>
            Средства всегда остаются на твоём аккаунте биржи. WhaleUnion подключается по
            API-ключу только с правами чтения и торговли — без права вывода.
          </span>
        </div>
      </main>

      <Toast message={toast} />
    </div>
  );
}
