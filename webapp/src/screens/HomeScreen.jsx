import { useEffect, useState } from "react";
import ActionGrid from "../components/ActionGrid";
import BalanceCard from "../components/BalanceCard";
import Header from "../components/Header";
import MarketCard from "../components/MarketCard";
import StatCards from "../components/StatCards";
import TradeHistory from "../components/TradeHistory";
import BotScreen from "../components/BotScreen";
import ListingInfoSheet from "../components/ListingInfoSheet";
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

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(id);
  }, []);

  return (
    <>
      <Header user={user} exchange={status} onConnect={() => openScreen("exchange")} />
      <main className="mt-5 space-y-3">
        <PaperStatusNotice status={paper.status} message={paper.statusMessage} onRetry={paper.refresh} />
        <BalanceCard total={paper.total} pnl={paper.unrealized} onOpenWallet={() => openScreen("usdt")} />
        <StatCards total={paper.total} pnl={paper.unrealized} positions={paper.positions?.length || 0} />
        <ActionGrid onTrade={() => notify("Вкладка Торговля")} onBot={() => setBotOpen(true)} onAssets={() => notify("Вкладка Счёт")} onWallet={() => openScreen("usdt")} />
        <MarketCard now={now} onInfo={() => setInfoOpen(true)} />
        <TradeHistory items={paper.history || []} />
        {isAdmin(user) && (
          <button type="button" onClick={() => openScreen("admin")} className="wu-card w-full px-3.5 py-3 text-left text-sm font-semibold text-slate-100">Админ</button>
        )}
      </main>
      <ListingInfoSheet open={infoOpen} onClose={() => setInfoOpen(false)} />
      {botOpen && <BotScreen balance={paper.total} onClose={() => setBotOpen(false)} onFinish={(pnl) => notify(`Сессия: ${pnl} USDT`)} />}
    </>
  );
}
