import { memo, useState } from "react";
import { t } from "../../i18n";
import CompactOrderBook from "./CompactOrderBook";
import TradesTape from "./TradesTape";
import { TERMINAL } from "./terminalTheme";

function MarketBookColumn({ pair, depth, trades, live, onPickPrice, notify, fillHeight = false, kitUi = false, loadTimedOut, onRetry }) {
  const [tab, setTab] = useState("book");
  const bookTabs = [
    { id: "book", label: t("book") },
    { id: "tape", label: t("tape") },
  ];

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${fillHeight ? "h-full p-2" : ""}`}>
      {kitUi ? (
        <div className="term-tabs sm mb-1">
          {bookTabs.map((x) => (
            <button key={x.id} type="button" className={tab === x.id ? "on" : ""} onClick={() => setTab(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
      ) : (
        <div className="mb-1 grid shrink-0 grid-cols-2 gap-0.5 rounded-lg bg-ink p-0.5">
          {bookTabs.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setTab(x.id)}
              className="min-h-[36px] rounded-md py-1 text-[10px] font-semibold"
              style={{
                background: tab === x.id ? TERMINAL.chip : "transparent",
                color: tab === x.id ? TERMINAL.text : TERMINAL.muted,
              }}
            >
              {x.label}
            </button>
          ))}
        </div>
      )}
      {loadTimedOut && !depth?.bids?.length ? (
        <div className="card col gap8" style={{ padding: 12, textAlign: "center" }}>
          <p className="lbl t12">Не удалось загрузить · Повторить</p>
          <button type="button" className="btn btn-sec sm" onClick={() => onRetry?.()}>
            Повторить
          </button>
        </div>
      ) : null}
      {tab === "book" ? (
        <div className={fillHeight ? "min-h-0 flex-1 overflow-auto" : undefined}>
          <CompactOrderBook
            pair={pair}
            depth={depth}
            live={live}
            levels={fillHeight ? 16 : kitUi ? 4 : 6}
            onPickPrice={onPickPrice}
            notify={notify}
            kitUi={kitUi}
          />
        </div>
      ) : (
        <TradesTape pair={pair} trades={trades} live={live} className="flex-1" />
      )}
    </div>
  );
}

export default memo(
  MarketBookColumn,
  (a, b) =>
    a.depth === b.depth &&
    a.trades === b.trades &&
    a.pair?.key === b.pair?.key &&
    a.live === b.live &&
    a.onPickPrice === b.onPickPrice &&
    a.fillHeight === b.fillHeight,
);
