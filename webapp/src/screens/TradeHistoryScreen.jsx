import { useCallback, useMemo, useState } from "react";
import { fetchReferralLink } from "../lib/referralShare";
import { shareTradeInTelegram } from "../lib/shareTrade";
import { haptic } from "../lib/telegram";
import { KitScreen, KitTopBar } from "../components/kit/layout";
import { KitTradeRow } from "../components/kit/trades";
import { signed } from "../lib/format";
import { closedTradesFromHistory } from "../lib/tradeHistory";
import { usePaper } from "../paper/PaperContext";

const FILTERS = [
  { id: "all", label: "Все" },
  { id: "win", label: "Прибыль" },
  { id: "loss", label: "Убыток" },
];

/** Полный список закрытых сделок. */
export default function TradeHistoryScreen({ closeScreen }) {
  const { history } = usePaper();
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState(30);
  const trades = useMemo(() => closedTradesFromHistory(history, 300), [history]);
  const wins = trades.filter((t) => Number(t.pnl) > 0).length;
  const pnl = trades.reduce((s, t) => s + (Number(t.pnl) || 0), 0);
  const winrate = trades.length ? Math.round((wins / trades.length) * 100) : 0;

  const list = useMemo(() => {
    if (filter === "win") return trades.filter((t) => Number(t.pnl) > 0);
    if (filter === "loss") return trades.filter((t) => Number(t.pnl) < 0);
    return trades;
  }, [trades, filter]);
  const visible = list.slice(0, shown);
  const shareTrade = useCallback(async (t) => {
    haptic("light");
    const link = await fetchReferralLink();
    shareTradeInTelegram(t, link || undefined);
  }, []);

  return (
    <KitScreen noNav>
      <KitTopBar title="История сделок" onBack={closeScreen} />
      <div className="card g3 vdiv num" style={{ padding: "14px 4px", gap: 0 }}>
        <div style={{ padding: "0 12px" }}>
          <div className="lbl">Сделок</div>
          <div className="h t18">{trades.length}</div>
        </div>
        <div style={{ padding: "0 12px" }}>
          <div className="lbl">Винрейт</div>
          <div className="h t18">{winrate}%</div>
        </div>
        <div style={{ padding: "0 12px" }}>
          <div className="lbl">Итог, USDT</div>
          <div className={`h t18 ${pnl >= 0 ? "up" : "dn"}`}>{signed(pnl)}</div>
        </div>
      </div>
      <div className="seg sm" role="tablist">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" className={filter === f.id ? "on" : ""} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="col gap8">
          {visible.map((t, i) => (
            <KitTradeRow key={t.id || i} t={t} onShare={shareTrade} />
          ))}
        </div>
      ) : (
        <div className="lbl" style={{ textAlign: "center", padding: 32 }}>
          Закрытых сделок пока нет
        </div>
      )}
      {list.length > shown ? (
        <button type="button" className="btn btn-ghost plain" style={{ fontWeight: 700 }} onClick={() => setShown((n) => n + 30)}>
          Загрузить ещё
        </button>
      ) : null}
    </KitScreen>
  );
}