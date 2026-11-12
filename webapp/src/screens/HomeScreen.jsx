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
import { isAdmin } from "../lib/admin";
import { startBotSession, finishBotSession, fetchBotHistory } from "../lib/botApi";
import { changeLast24h, closedTradesFromHistory, realizedFromHistory } from "../lib/tradeHistory";
import { getAuthHeader } from "../lib/auth";
import { getTelegramUser, haptic, hapticSuccess, openTelegramLink } from "../lib/telegram";
import { shortAddress, useConnections } from "../state/connection";

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";

export default function HomeScreen({ notify, openScreen, goTab, openGuide }) {
  const paper = usePaper();
  const { exchange } = useConnections();
  const user = getTelegramUser();
  const [rate, setRate] = useState(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [botOpen, setBotOpen] = useState(false);
  const today = new Date().toDateString();
  const [botSessions, setBotSessions] = useState([]);

  useEffect(() => {
    if (paper.status !== "ready") return;
    fetchBotHistory().then(setBotSessions).catch(() => setBotSessions([]));
  }, [paper.status, paper.history?.[0]?.id, paper.now]);

  const usdtBalance = Number(paper.holdings?.USDT) || 0;
  const realizedPnl = realizedFromHistory(paper.history, botSessions);
  const change24Value = changeLast24h(paper.history, paper.now);

  const data = {
    exchange: null,
    balance: usdtBalance,
    change24h: { value: change24Value, pct: usdtBalance ? (change24Value / usdtBalance) * 100 : 0 },
    unrealizedPnl: paper.unrealized,
    realizedPnl,
    openPositions: paper.positions.length,
    tradesToday: (paper.history || []).filter((h) => h.type === "fut_close" && new Date(h.timestamp).toDateString() === today).length,
    trades: closedTradesFromHistory(paper.history, 300),
  };
  const loading = paper.busy;
  const updatedAt = new Date(paper.now);
  const refresh = paper.refresh;

  useEffect(() => {
    const authorization = getAuthHeader();
    if (!authorization) {
      setRate(null);
      return;
    }
    fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/me/override`, {
      headers: { Authorization: authorization },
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

  const startBot = async (margin, sessionId) => {
    const m = Number(margin) || 0;
    if (m <= 0 || !sessionId) throw new Error("Неверные параметры сетапа");
    const data = await startBotSession(sessionId, m);
    if (data?.state) {
      paper.syncFromServer(data);
    } else {
      paper.refresh().catch(() => {});
    }
    if (!data?.result?.idempotent) {
      notify(`Маржа ${m.toFixed(2)} USDT зарезервирована`);
    }
    return data;
  };

  const finishBot = async (sessionId, pnl, margin, meta = {}) => {
    const m = Number(margin) || 0;
    if (!sessionId || m <= 0) return;
    let data;
    try {
      data = await finishBotSession({
        sessionId,
        margin: m,
        pnl: Number(pnl) || 0,
        symbol: meta.symbol,
        side: meta.side,
        leverage: meta.leverage,
        trades: meta.trades,
      });
    } catch (e) {
      if (e?.status === 409) return;
      throw e;
    }
    if (data?.state) paper.syncFromServer(data);
    else paper.refresh().catch(() => {});
    fetchBotHistory().then(setBotSessions).catch(() => setBotSessions([]));
    const capped = Number(data?.result?.pnl ?? 0);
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
          className="wu-card wu-press flex w-full items-center gap-3 px-3.5 py-3 text-left animate-fade-up"
          style={{ animationDelay: "40ms" }}
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-600">
            <IconWallet size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-900">Кошелёк USDT</span>
            <span className="block truncate text-[11px] text-slate-500">Пополнить · Вывести · История транзакций</span>
          </span>
          <IconChevron size={18} className="text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => openScreen("referral")}
          className="wu-card wu-press flex w-full items-center gap-3 px-3.5 py-3 text-left"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600">
            <span className="text-lg">🎁</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-900">Реферальная программа</span>
            <span className="block truncate text-[11px] text-slate-500">20 USDT за друга · до 500 USDT</span>
          </span>
          <IconChevron size={18} className="text-slate-400" />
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
                  deposit={usdtBalance}
                  rate={rate}
                  onInfo={() => setInfoOpen(true)}
                />
                <StatCards openPositions={data.openPositions} tradesToday={data.tradesToday} />
            <button
              type="button"
              onClick={() => setBotOpen(true)}
              className="wu-card wu-press flex w-full items-center gap-3 px-3.5 py-3 text-left"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent text-sm font-semibold">B</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">Торговый бот</span>
                <span className="block text-[11px] text-slate-500">Автоматические сделки по вашему балансу</span>
              </span>
              <IconChevron size={18} className="text-slate-400" />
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

            {openGuide ? (
              <button
                type="button"
                onClick={() => {
                  haptic("light");
                  openGuide();
                }}
                className="wu-card wu-press flex w-full items-center gap-3 px-3.5 py-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">Как пользоваться WhaleUnion</span>
                  <span className="block text-[11px] text-slate-500">Гид по функциям · ваш личный океан</span>
                </span>
                <IconChevron size={18} className="text-slate-400" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className="wu-card wu-press flex w-full items-center gap-3 px-3.5 py-3 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">Условия начисления</span>
                <span className="block text-[11px] text-slate-500">Пороги депозита</span>
              </span>
              <IconChevron size={18} className="text-slate-400" />
            </button>

            {paper.status === "ready" && (
              <TradeHistory
                trades={data.trades}
                pageSize={10}
                onShowAll={() => openScreen("history")}
                emptyText="Закрытых сделок пока нет"
              />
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
        <button type="button" onClick={() => openScreen("admin")} className="wu-card w-full px-3.5 py-3 text-left text-sm font-semibold text-slate-900">
          Админ
        </button>
      )}
      {botOpen && (
        <>
          <BotScreen
            balance={usdtBalance}
            onClose={() => setBotOpen(false)}
            onStart={(margin, sessionId) => startBot(margin, sessionId)}
            onFinish={(sessionId, pnl, margin, meta) => finishBot(sessionId, pnl, margin, meta)}
            onDeposit={() => openScreen("usdt")}
          />
          <TabGuide id="bot" />
        </>
      )}
      <ListingInfoSheet open={infoOpen} onClose={() => setInfoOpen(false)} rate={rate} />
    </>
  );
}
