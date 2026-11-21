import { useMemo, useState } from "react";
import { signed, tradeTime, tradesCount } from "../../lib/format";
import { AssetIcon } from "../../paper/ui";

const FILTERS = [
  { id: "all", label: "Все" },
  { id: "win", label: "Прибыль" },
  { id: "loss", label: "Убыток" },
];

function priceStr(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("ru-RU", { maximumFractionDigits: n < 1 ? 4 : 2 });
}

export function KitTradeRow({ t, onShare }) {
  const symbol = String(t.symbol || t.asset || "—").replace(/USDT$/i, "");
  const long = String(t.side || "").toUpperCase() === "LONG";
  const pnl = Number(t.pnl) || 0;
  const sideClass = long ? "up" : "dn";
  const pnlClass = pnl >= 0 ? "up" : "dn";
  return (
    <div className="card tight row" style={{ gap: 10 }}>
      <span className="coin" style={{ width: 38, height: 38 }}>
        <AssetIcon symbol={symbol} size={38} />
      </span>
      <div className="grow">
        <div className="b ellipsis">
          {symbol}
          <span className="mu" style={{ fontWeight: 600 }}>
            USDT
          </span>
        </div>
        <div className="row gap6" style={{ marginTop: 3 }}>
          <span className={`chip ${sideClass}`}>
            {long ? "LONG" : "SHORT"} {t.leverage}×
          </span>
          <span className="lbl num ellipsis">
            {priceStr(t.entry)} → {priceStr(t.exit)}
          </span>
        </div>
      </div>
      <div className="col" style={{ textAlign: "right", flex: "none", gap: 4, alignItems: "flex-end" }}>
        <div className={`xb ${pnlClass}`}>{signed(pnl)}</div>
        <span className="lbl t11 num">{t.closedAt ? tradeTime(t.closedAt) : ""}</span>
      </div>
      {onShare ? (
        <button type="button" className="ib bare" aria-label="Поделиться сделкой" onClick={() => onShare(t)} style={{ width: 32, height: 32, marginRight: -4 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 15V4m0 0-4 4m4-4 4 4M5 13v6h14v-6" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}

export function KitTradesBlock({
  trades = [],
  title = "Последние сделки",
  emptyText = "Закрытых сделок пока нет",
  limit = 3,
  onShowAll,
  showAllLabel,
  onShare,
}) {
  const [filter, setFilter] = useState("all");
  const safe = Array.isArray(trades) ? trades : [];
  const list = useMemo(() => {
    if (filter === "win") return safe.filter((t) => Number(t.pnl) > 0);
    if (filter === "loss") return safe.filter((t) => Number(t.pnl) < 0);
    return safe;
  }, [safe, filter]);
  const visible = list.slice(0, limit);

  return (
    <section className="col gap10" aria-label={title}>
      <div className="sec-title">
        <h2>{title}</h2>
        <span className="lbl">{tradesCount(safe.length)}</span>
      </div>
      <div className="seg sm" role="tablist">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={filter === f.id ? "on" : ""} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="col gap8">
          {visible.map((t, i) => (
            <KitTradeRow key={t.id || i} t={t} onShare={onShare} />
          ))}
        </div>
      ) : (
        <div className="lbl" style={{ textAlign: "center", padding: "24px 0" }}>
          {emptyText}
        </div>
      )}
      {onShowAll && safe.length > 0 ? (
        <button type="button" className="btn btn-ghost plain" style={{ fontWeight: 700 }} onClick={onShowAll}>
          {showAllLabel || `Все сделки · ${safe.length}`}
        </button>
      ) : null}
    </section>
  );
}