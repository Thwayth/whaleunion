import { useMemo } from "react";
import { ScreenHeader } from "../components/ui";
import TradeHistory from "../components/TradeHistory";
import { closedTradesFromHistory } from "../lib/tradeHistory";
import { usePaper } from "../paper/PaperContext";

/** Полный список закрытых сделок (открывается из «Активы → Посмотреть все сделки»). */
export default function TradeHistoryScreen({ closeScreen, onBack }) {
  const { history } = usePaper();
  const trades = useMemo(() => closedTradesFromHistory(history, 300), [history]);
  const wins = trades.filter((t) => Number(t.pnl) > 0).length;
  const pnl = trades.reduce((s, t) => s + (Number(t.pnl) || 0), 0);
  const subtitle = trades.length
    ? `${trades.length} сделок · ${wins} в плюс · итог ${pnl >= 0 ? "+" : "−"}${Math.abs(pnl).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} USDT`
    : "Закрытых сделок пока нет";

  return (
    <>
      <ScreenHeader title="Все сделки" subtitle={subtitle} onBack={onBack || closeScreen} />
      <main className="mt-5">
        <TradeHistory title="История сделок" trades={trades} pageSize={30} emptyText="Закрытых сделок пока нет" />
      </main>
    </>
  );
}
