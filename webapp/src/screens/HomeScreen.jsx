import ActionGrid from "../components/ActionGrid";
import BalanceCard from "../components/BalanceCard";
import Header from "../components/Header";
import { IconChevron, IconShield, IconWallet } from "../components/Icons";
import Skeleton from "../components/Skeleton";
import StatCards from "../components/StatCards";
import TradeHistory from "../components/TradeHistory";
import { useDashboard } from "../data/useDashboard";
import { getTelegramUser, haptic, hapticSuccess, openTelegramLink } from "../lib/telegram";
import { shortAddress, useConnections } from "../state/connection";

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";

/** Главная: баланс, PNL, мини-статы, действия, последние сделки. */
export default function HomeScreen({ notify, openScreen, goTab }) {
  const { data, loading, updatedAt, refresh } = useDashboard();
  const { exchange, wallet } = useConnections();
  const user = getTelegramUser();

  const status = exchange ? { name: `${exchange.name}${exchange.testnet ? " testnet" : ""} · ключ ожидает проверки` } : null;

  const handleRefresh = async () => {
    if (loading) return;
    haptic("light");
    await refresh();
    hapticSuccess();
    notify("Данные обновлены");
  };

  return (
    <>
      <Header user={user} exchange={status} />

      <main className="mt-5 space-y-3">
        {!data ? (
          <Skeleton />
        ) : (
          <>
            <BalanceCard data={data} loading={loading} demo={!data.exchange} />
            <StatCards openPositions={data.openPositions} tradesToday={data.tradesToday} />
            <ActionGrid
              onRefresh={handleRefresh}
              refreshing={loading}
              onStrategies={() => {
                haptic("light");
                goTab("trade");
              }}
              onConnect={() => openScreen("exchange")}
              onSupport={() => {
                haptic("light");
                openTelegramLink(`https://t.me/${BOT_USERNAME}`);
              }}
              connected={Boolean(exchange)}
            />

            {/* Второй способ подключения — свой кошелёк (только чтение) */}
            <button
              type="button"
              onClick={() => openScreen("wallet")}
              className="wu-card wu-press flex w-full items-center gap-3 px-3.5 py-3 text-left animate-fade-up"
              style={{ animationDelay: "380ms" }}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent-soft">
                <IconWallet size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-100">
                  {wallet ? "Мой кошелёк" : "Подключить кошелёк"}
                </span>
                <span className="block truncate text-[11px] text-slate-500">
                  {wallet ? shortAddress(wallet.address) + " · только чтение" : "MetaMask, Trust, Rabby · только чтение баланса"}
                </span>
              </span>
              <IconChevron size={18} className="text-slate-600" />
            </button>

            <TradeHistory trades={data.trades} demo={!exchange || exchange.demo} />

            {updatedAt && (
              <p className="text-center text-[11px] text-slate-600">
                Обновлено в {updatedAt.toLocaleTimeString("ru-RU")}
              </p>
            )}
          </>
        )}

        <div className="flex gap-2.5 rounded-2xl border border-line/60 px-3.5 py-3 text-[11px] leading-relaxed text-slate-500">
          <IconShield size={16} className="mt-0.5 shrink-0 text-accent-soft" />
          <span>
            Средства всегда остаются на твоём аккаунте биржи или в твоём кошельке. WhaleUnion не
            принимает депозиты и не может выводить средства.
          </span>
        </div>
      </main>
    </>
  );
}
