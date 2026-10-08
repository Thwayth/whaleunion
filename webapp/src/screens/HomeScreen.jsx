import ActionGrid from "../components/ActionGrid";
import BalanceCard from "../components/BalanceCard";
import Header from "../components/Header";
import { IconChevron, IconShield, IconWallet } from "../components/Icons";
import Skeleton from "../components/Skeleton";
import StatCards from "../components/StatCards";
import TradeHistory from "../components/TradeHistory";
import { usePaper } from "../paper/PaperContext";
import { PaperStatusNotice } from "../paper/ui";
import { AddFundsSheet } from "../paper/sheets";
import { useState } from "react";
import { portfolioValue, initialState } from "../paper/services";
import { getTelegramUser, haptic, hapticSuccess, openTelegramLink } from "../lib/telegram";
import { shortAddress, useConnections } from "../state/connection";

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";

/** Главная: баланс, PNL, мини-статы, действия, последние сделки. */
export default function HomeScreen({ notify, openScreen, goTab }) {
  // Главная показывает тренировочный (Paper) портфель — единый источник данных с «Активами» и «Торговлей»
  const paper = usePaper();
  const [addOpen, setAddOpen] = useState(false);
  const startValue = portfolioValue(initialState(), paper.now).total; // стартовый портфель по текущим ценам
  const today = new Date().toDateString();
  const data = {
    exchange: null,
    balance: paper.total,
    change24h: { value: paper.total - startValue, pct: startValue ? ((paper.total - startValue) / startValue) * 100 : 0 },
    unrealizedPnl: paper.unrealized,
    realizedPnl: paper.realized,
    openPositions: paper.positions.length,
    tradesToday: paper.history.filter((h) => (h.type.startsWith("spot") || h.type.startsWith("fut")) && new Date(h.timestamp).toDateString() === today).length,
    trades: paper.history
      .filter((h) => h.type === "fut_close")
      .slice(0, 10)
      .map((h) => ({ id: h.id, symbol: h.symbol, side: h.side === "long" ? "LONG" : "SHORT", leverage: h.leverage, entry: h.entry, exit: h.exit, pnl: h.pnl, closedAt: h.timestamp })),
  };
  const loading = paper.busy;
  const updatedAt = new Date(paper.now);
  const refresh = paper.refresh;
  const { exchange, wallet } = useConnections();
  const user = getTelegramUser();

  const status = exchange ? { name: `${exchange.name}${exchange.testnet ? " testnet" : ""} · ключ ожидает проверки` } : null;

  const handleRefresh = async () => {
    if (loading) return;
    haptic("light");
    await refresh();
    hapticSuccess();
    notify("Paper-портфель обновлён по демо-ценам");
  };

  return (
    <>
      <Header user={user} exchange={status} />

      <main className="mt-5 space-y-3">
        <PaperStatusNotice status={paper.status} message={paper.statusMessage} onRetry={paper.refresh} />
        {paper.status === "loading" ? (
          <Skeleton />
        ) : (
          <>
            {/* Цифры показываем только когда они пришли с сервера — никаких «0,00» и «−100 %» вне Telegram */}
            {paper.status === "ready" && (
              <>
                <BalanceCard data={data} loading={loading} demo badge="PAPER • не реальный баланс" changeLabel="с начала симуляции" />
                {/* Пополнение Paper-баланса: тот же AddFundsSheet → run("addFunds") → ledger */}
                <button
                  type="button"
                  onClick={() => {
                    haptic("light");
                    setAddOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-violet-400/30 bg-violet-500/10 px-4 py-3 text-sm font-semibold text-violet-100 transition hover:bg-violet-500/15 active:scale-[0.98] animate-fade-up"
                >
                  <span className="text-lg leading-none">+</span> Пополнить Paper-баланс
                </button>
                <StatCards openPositions={data.openPositions} tradesToday={data.tradesToday} />
              </>
            )}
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

            {paper.status === "ready" && (
              <TradeHistory trades={data.trades} demo badge="PAPER" emptyText="Закрытых paper-сделок пока нет — откройте позицию в «Торговле»" />
            )}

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
      <AddFundsSheet open={addOpen} onClose={() => setAddOpen(false)} initialAsset="USDT" />
    </>
  );
}
