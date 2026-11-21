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

const monthKey = (ts) => {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${d.getMonth()}`;
};
const monthName = (ts) => {
  const m = new Date(ts).toLocaleDateString("ru-RU", { month: "long" });
  return m.charAt(0).toUpperCase() + m.slice(1);
};

/** Полный список закрытых сделок. */
export default function TradeHistoryScreen({ closeScreen }) {
  const { history } = usePaper();
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState(30);
  const [month, setMonth] = useState("all");
  const trades = useMemo(() => closedTradesFromHistory(history, 300), [history]);
  const wins = trades.filter((t) => Number(t.pnl) > 0).length;
  const pnl = trades.reduce((s, t) => s + (Number(t.pnl) || 0), 0);
  const winrate = trades.length ? Math.round((wins / trades.length) * 100) : 0;

  const months = useMemo(() => {
    const seen = new Map();
    for (const t of trades) {
      const k = monthKey(t.closedAt);
      if (k && !seen.has(k)) seen.set(k, monthName(t.closedAt));
    }
    return [...seen.entries()].map(([id, label]) => ({ id, label }));
  }, [trades]);

  const list = useMemo(() => {
    let out = trades;
    if (month !== "all") out = out.filter((t) => monthKey(t.closedAt) === month);
    if (filter === "win") return out.filter((t) => Number(t.pnl) > 0);
    if (filter === "loss") return out.filter((t) => Number(t.pnl) < 0);
    return out;
  }, [trades, filter, month]);
  const visible = list.slice(0, shown);
  const groups = useMemo(() => {
    const out = [];
    for (const t of visible) {
      const k = monthKey(t.closedAt);
      const last = out[out.length - 1];
      if (last && last.k === k) last.items.push(t);
      else out.push({ k, label: monthName(t.closedAt), items: [t] });
    }
    return out;
  }, [visible]);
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
      {months.length > 1 ? (
        <div className="hist-chips">
          {[{ id: "all", label: "Все месяцы" }, ...months].map((m) => (
            <button
              key={m.id}
              type="button"
              className={month === m.id ? "on" : ""}
              onClick={() => {
                haptic("light");
                setMonth(m.id);
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
      ) : null}
      {visible.length ? (
        groups.map((g) => (
          <section key={g.k} className="col gap8">
            <div className="notif-group">{g.label}</div>
            {g.items.map((t, i) => (
              <KitTradeRow key={t.id || i} t={t} onShare={shareTrade} />
            ))}
          </section>
        ))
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