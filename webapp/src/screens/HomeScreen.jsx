import { useEffect, useState } from "react";
import ActionGrid from "../components/ActionGrid";
import BalanceCard from "../components/BalanceCard";
import Header from "../components/Header";
import { IconChevron, IconShield, IconWallet } from "../components/Icons";
import BotScreen from "../components/BotScreen";
import ListingInfoSheet from "../components/ListingInfoSheet";
import Skeleton from "../components/Skeleton";
import StatCards from "../components/StatCards";
import TradeHistory from "../components/TradeHistory";
import { TabGuide } from "../components/Onboarding";
import { usePaper } from "../paper/PaperContext";
import { PaperStatusNotice } from "../paper/ui";
import { portfolioValue, initialState } from "../paper/services";
import { isAdmin } from "../lib/admin";
import { getInitData, getTelegramUser, haptic, hapticSuccess, openTelegramLink } from "../lib/telegram";
import { walletApi } from "../lib/walletApi";
import { shortAddress, useConnections } from "../state/connection";

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";
const CREDITED_KEY = "wu-bot-credited";

export default function HomeScreen({ notify, openScreen, goTab }) {
  const paper = usePaper();
  const { exchange, wallet } = useConnections();
  const user = getTelegramUser();
  const [deposit, setDeposit] = useState(0);
  const [rate, setRate] = useState(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [botOpen, setBotOpen] = useState(false);
  const today = new Date().toDateString();

  const paperUsdt = Number(paper.holdings?.USDT) || 0;
  const totalBalance = Math.max(deposit, paperUsdt);

  const data = {
    exchange: null,
    balance: totalBalance,
    change24h: { value: paper.realized, pct: totalBalance ? (paper.realized / totalBalance) * 100 : 0 },
    unrealizedPnl: paper.unrealized,
    realizedPnl: paper.realized,
    openPositions: paper.positions.length,
    tradesToday: (paper.history || []).filter((h) => (h.type?.startsWith("spot") || h.type?.startsWith("fut")) && new Date(h.timestamp).toDateString() === today).length,
    trades: (paper.history || [])
      .filter((h) => h.type === "fut_close")
      .slice(0, 10)
      .map((h) => ({ id: h.id, symbol: h.symbol, side: h.side === "long" ? "LONG" : "SHORT", leverage: h.leverage, entry: h.entry, exit: h.exit, pnl: h.pnl, closedAt: h.timestamp })),
  };
  const loading = paper.busy;
  const updatedAt = new Date(paper.now);
  const refresh = paper.refresh;

  useEffect(() => {
    walletApi.overview()
      .then((overview) => setDeposit(Number(overview.balance.deposited) || 0))
      .catch(() => setDeposit(0));
    fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/me/override`, {
      headers: { Authorization: `tma ${getInitData()}` },
    })
      .then((res) => res.json())
      .then((data) => setRate(data.listingRate ?? null))
      .catch(() => setRate(null));
  }, [paper.now]);

  const status = exchange ? { name: `${exchange.name}${exchange.testnet ? " testnet" : ""} · ключ ожидает проверки` } : null;

  const handleRefresh = async () => {
    if (loading) return;
    haptic("light");
    await refresh();
    hapticSuccess();
    notify("Баланс обновлён");
  };

  const startBot = async (margin) => {
    const m = Number(margin) || 0;
    if (m <= 0) return;
    const result = await paper.run("removeFunds", { asset: "USDT", amount: String(m.toFixed(2)) });
    if (!result.ok) {
      throw new Error(result.error || "Не удалось снять маржу с баланса");
    }
    notify(`Маржа ${m.toFixed(2)} USDT снята`);
  };

  const finishBot = async (sessionId, pnl, margin) => {
    const n = Number(pnl) || 0;
    const m = Number(margin) || 0;
    if (!sessionId || m <= 0) return;
    const credited = JSON.parse(localStorage.getItem(CREDITED_KEY) || "[]");
    if (credited.includes(sessionId)) return;
    const cap = m * 0.15;
    const capped = Math.max(-m * 0.3, Math.min(n, cap));
    const returned = Math.max(0, m + capped);
    if (returned > 0) {
      const result = await paper.run("addFunds", { asset: "USDT", amount: String(returned.toFixed(2)) });
      if (!result.ok) {
        notify("Ошибка возврата маржи, попробуйте обновить баланс");
        return;
      }
    }
    credited.push(sessionId);
    localStorage.setItem(CREDITED_KEY, JSON.stringify(credited.slice(-50)));
    const sign = capped >= 0 ? "+" : "";
    notify(`Сессия завершена: ${sign}${capped.toFixed(2)} USDT`);
  };

  return (
    <>
      <Header user={user} exchange={status} />

      <main className="mt-5 space-y-3">
        <button
          type="button"
          onClick={() => openScreen("usdt")}
          className="wu-card wu-press flex w-full items-center gap-3 border-violet-400/30 px-3.5 py-3 text-left animate-fade-up"
          style={{ animationDelay: "40ms" }}
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-200">
            <IconWallet size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-100">Кошелёк USDT</span>
            <span className="block truncate text-[11px] text-slate-500">Пополнить · Вывести · История транзакций</span>
          </span>
          <IconChevron size={18} className="text-slate-600" />
        </button>

        <button
          type="button"
          onClick={() => openScreen("referral")}
          className="wu-card wu-press flex w-full items-center gap-3 px-3.5 py-3 text-left"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-300">
            <span className="text-lg">🎁</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-100">Реферальная программа</span>
            <span className="block truncate text-[11px] text-slate-500">20 USDT за друга · до 500 USDT</span>
          </span>
          <IconChevron size={18} className="text-slate-600" />
        </button>

        <PaperStatusNotice status={paper.status} message={paper.statusMessage} onRetry={paper.refresh} />
        {paper.status === "loading" ? (
          <Skeleton />
        ) : (
          <>
            {paper.status === "ready" && (
              <>
                <BalanceCard
                  data={data}
                  loading={loading}
                  demo={false}
                  changeLabel="за 24 ч"
                  deposit={totalBalance}
                  rate={rate}
                  onInfo={() => setInfoOpen(true)}
                />
                <StatCards openPositions={data.openPositions} tradesToday={data.tradesToday} />
            <button
              type="button"
              onClick={() => setBotOpen(true)}
              className="wu-card wu-press flex w-full items-center gap-3 px-3.5 py-3 text-left"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent-soft text-sm font-semibold">B</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-100">Торговый бот</span>
                <span className="block text-[11px] text-slate-500">Автоматические сделки по вашему балансу</span>
              </span>
              <IconChevron size={18} className="text-slate-600" />
            </button>
              </>
            )}
            <ActionGrid
              onRefresh={handleRefresh}
              refreshing={loading}
              onStrategies={() => openScreen("strategies")}
              onConnect={() => openScreen("exchange")}
              onSupport={() => {
                const url = `https://t.me/${BOT_USERNAME}?start=support`;
                const tg = window.Telegram?.WebApp;
                if (tg?.openTelegramLink) tg.openTelegramLink(url);
                else openTelegramLink(url);
                setTimeout(() => tg?.close?.(), 300);
              }}
              connected={Boolean(exchange)}
            />

            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className="wu-card wu-press flex w-full items-center gap-3 px-3.5 py-3 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-100">Условия начисления</span>
                <span className="block text-[11px] text-slate-500">Пороги депозита</span>
              </span>
              <IconChevron size={18} className="text-slate-600" />
            </button>

            {paper.status === "ready" && (
              <TradeHistory trades={data.trades} demo={false} emptyText="Закрытых сделок пока нет" />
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
            Пополнение USDT в сетях TRC20 / BEP20 / ERC20 зачисляется автоматически по точной сумме из заявки в «Кошельке USDT».
          </span>
        </div>
      </main>
      {isAdmin(user) && (
        <button type="button" onClick={() => openScreen("admin")} className="wu-card w-full px-3.5 py-3 text-left text-sm font-semibold text-slate-100">
          Админ
        </button>
      )}
      {botOpen && (
        <>
          <BotScreen
            balance={paperUsdt}
            onClose={() => setBotOpen(false)}
            onStart={(margin) => startBot(margin)}
            onFinish={(sessionId, pnl, margin) => finishBot(sessionId, pnl, margin)}
            onDeposit={() => openScreen("usdt")}
          />
          <TabGuide id="bot" />
        </>
      )}
      <ListingInfoSheet open={infoOpen} onClose={() => setInfoOpen(false)} rate={rate} />
    </>
  );
}
