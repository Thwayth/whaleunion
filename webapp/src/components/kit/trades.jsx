import { useMemo, useState } from "react";
import { signed, tradeTime } from "../../lib/format";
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
        <div className="row gap6" style={{ alignItems: "center" }}>
          {onShare ? (
            <button type="button" className="ib bare" aria-label="Поделиться" onClick={() => onShare(t)} style={{ width: 28, height: 28 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          ) : null}
          <span className="lbl t11">{t.closedAt ? tradeTime(t.closedAt) : ""}</span>
        </div>
      </div>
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
        <span className="lbl">{safe.length} сделок</span>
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