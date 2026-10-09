import { useEffect, useState } from "react";
import ActionGrid from "../components/ActionGrid";
import BalanceCard from "../components/BalanceCard";
import Header from "../components/Header";
import MarketCard from "../components/MarketCard";
import StatCards from "../components/StatCards";
import TradeHistory from "../components/TradeHistory";
import BotScreen from "../components/BotScreen";
import ListingInfoSheet from "../components/ListingInfoSheet";
import { FUTURES_PAIRS, livePair } from "../data/markets";
import { usePaper } from "../paper/PaperContext";
import { PaperStatusNotice } from "../paper/ui";
import { isAdmin } from "../lib/admin";
import { getTelegramUser } from "../lib/telegram";
import { useConnections } from "../state/connection";

export default function HomeScreen({ notify, openScreen }) {
  const paper = usePaper();
  const { status } = useConnections();
  const user = getTelegramUser();
  const [botOpen, setBotOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const pair = livePair(FUTURES_PAIRS.major[0], now);
  const total = Number(paper.total) || 0;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(id);
  }, []);

  return (
    <>
      <Header user={user} exchange={status} />
      <main className="mt-5 space-y-3">
        <PaperStatusNotice status={paper.status} message={paper.statusMessage} onRetry={paper.refresh} />
        <BalanceCard
          data={{
            balance: total,
            change24h: { value: Number(paper.unrealized) || 0, pct: total ? ((Number(paper.unrealized) || 0) / total) * 100 : 0 },
            unrealizedPnl: Number(paper.unrealized) || 0,
            realizedPnl: Number(paper.realized) || 0,
          }}
          loading={paper.status === "loading"}
          onInfo={() => setInfoOpen(true)}
        />
        <StatCards openPositions={paper.positions?.length || 0} tradesToday={paper.history?.length || 0} />
        <ActionGrid onConnect={() => openScreen("exchange")} connected={status === "connected"} />
        <MarketCard pair={pair} onOpenPicker={() => notify("Вкладка Торговля")} exchange={status} />
        <TradeHistory trades={paper.history || []} />
        <button type="button" onClick={() => setBotOpen(true)} className="wu-card w-full px-3.5 py-3 text-left text-sm font-semibold text-slate-100">Бот</button>
        {isAdmin(user) && (
          <button type="button" onClick={() => openScreen("admin")} className="wu-card w-full px-3.5 py-3 text-left text-sm font-semibold text-slate-100">Админ</button>
        )}
      </main>
      <ListingInfoSheet open={infoOpen} onClose={() => setInfoOpen(false)} />
      {botOpen && <BotScreen balance={total} onClose={() => setBotOpen(false)} onFinish={(pnl) => notify(`Сессия: ${pnl} USDT`)} />}
    </>
  );
}
