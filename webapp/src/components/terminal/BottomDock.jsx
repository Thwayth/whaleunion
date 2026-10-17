import { useState } from "react";
import { fmtPrice } from "../../data/markets";
import { signed } from "../../lib/format";
import { haptic, hapticSuccess } from "../../lib/telegram";
import { cleanInput, num } from "../../lib/tradeUtils";
import { usePaper } from "../../paper/PaperContext";
import { positionPnl } from "../../paper/services";
import { fmtUsd } from "../../paper/ui";

const TABS = [
  { id: "positions", label: "Позиции" },
  { id: "orders", label: "Ордера" },
  { id: "orderHist", label: "Ист. ордеров" },
  { id: "trades", label: "Сделки" },
  { id: "assets", label: "Активы" },
];

function PositionRow({ p, now, onClose, onSaveTpsl, busy }) {
  const { mark, pnl, roe } = positionPnl(p, now);
  const long = p.side === "long";
  const [edit, setEdit] = useState(false);
  const [tp, setTp] = useState(p.tp ? String(p.tp) : "");
  const [sl, setSl] = useState(p.sl ? String(p.sl) : "");
  const qty = p.qty ?? (p.margin * p.leverage) / p.entry;

  return (
    <div className="border-b border-line/40 px-3 py-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="font-semibold text-white">{p.symbol}</span>
          <span className={`ml-1.5 rounded px-1 py-0.5 text-[9px] font-bold ${long ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>
            {long ? "Long" : "Short"} {p.leverage}×
          </span>
        </div>
        <span className={`font-semibold tabular-nums ${pnl >= 0 ? "text-up" : "text-down"}`}>
          {signed(pnl)} ({roe > 0 ? "+" : ""}{roe.toFixed(2)}%)
        </span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-1 tabular-nums text-slate-400">
        <div>
          <div className="text-[9px] uppercase text-slate-600">Размер</div>
          {qty.toFixed(4)} {p.contractBase}
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-600">Вход</div>
          {fmtPrice(p.entry)}
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-600">Mark</div>
          {fmtPrice(mark)}
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-600">Liq</div>
          <span className="text-amber-300/90">{fmtPrice(p.liq)}</span>
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-600">Маржа</div>
          {fmtUsd(p.margin)}
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-600">TP / SL</div>
          {p.tp ? fmtPrice(p.tp) : "—"} / {p.sl ? fmtPrice(p.sl) : "—"}
        </div>
      </div>
      {edit ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input className="rounded border border-line bg-ink px-2 py-1 text-xs" placeholder="TP" value={tp} onChange={(e) => setTp(cleanInput(e.target.value))} />
          <input className="rounded border border-line bg-ink px-2 py-1 text-xs" placeholder="SL" value={sl} onChange={(e) => setSl(cleanInput(e.target.value))} />
          <button
            type="button"
            disabled={busy}
            className="col-span-2 rounded bg-accent/20 py-1.5 text-xs font-semibold text-accent-soft"
            onClick={async () => {
              await onSaveTpsl(p.id, num(tp) > 0 ? num(tp) : null, num(sl) > 0 ? num(sl) : null);
              setEdit(false);
            }}
          >
            Сохранить TP/SL
          </button>
        </div>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <button type="button" disabled={busy} onClick={() => onClose(p.id)} className="rounded border border-line py-1.5 text-[10px] font-semibold text-slate-200">
            Закрыть
          </button>
          <button type="button" onClick={() => setEdit(true)} className="rounded border border-line py-1.5 text-[10px] font-semibold text-slate-400">
            TP/SL
          </button>
        </div>
      )}
    </div>
  );
}

function OrderRow({ o, onCancel, busy }) {
  const long = o.side === "long";
  const isCond = o.orderType === "conditional";
  const label = isCond ? "Conditional" : "Limit";
  const price = isCond ? o.triggerPrice : o.limitPrice;
  return (
    <div className="border-b border-line/40 px-3 py-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="font-semibold text-white">{o.symbol}</span>
          <span className={`ml-1.5 rounded px-1 py-0.5 text-[9px] font-bold ${long ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>
            {label} · {long ? "Long" : "Short"} {o.leverage}×
          </span>
        </div>
        <span className="text-[10px] font-semibold uppercase text-amber-400/90">{o.status === "open" ? "Open" : o.status}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-x-2 tabular-nums text-slate-400">
        <div>
          <div className="text-[9px] uppercase text-slate-600">{isCond ? "Trigger" : "Цена"}</div>
          {fmtPrice(price)}
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-600">Маржа</div>
          {fmtUsd(o.margin)}
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-600">Qty</div>
          {(o.qty ?? 0).toFixed(4)}
        </div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => onCancel(o.id)}
        className="mt-2 w-full rounded border border-line py-1.5 text-[10px] font-semibold text-slate-300"
      >
        Отменить
      </button>
    </div>
  );
}

export default function BottomDock({ notify, filterSymbol }) {
  const { positions, orders, history, holdings, now, run, busy } = usePaper();
  const [tab, setTab] = useState("positions");

  const posList = filterSymbol ? positions.filter((p) => p.symbol === filterSymbol) : positions;
  const orderList = filterSymbol ? orders.filter((o) => o.symbol === filterSymbol) : orders;
  const orderHist = history.filter((h) =>
    [
      "fut_open",
      "fut_limit_place",
      "fut_limit_cancel",
      "fut_limit_fill",
      "fut_conditional_place",
      "fut_conditional_cancel",
      "fut_conditional_fill",
      "spot_buy",
      "spot_sell",
    ].includes(h.type),
  );
  const tradeHist = history.filter((h) => h.type === "fut_close" || h.type?.startsWith("spot"));

  const close = async (id) => {
    const r = await run("closeFutures", { positionId: id });
    if (r.ok) {
      hapticSuccess();
      notify?.(`Закрыто · PnL ${signed(r.record.pnl)} USDT`);
    } else if (!r.ignored) notify?.(r.error);
  };

  const saveTpsl = async (id, tp, sl) => {
    const r = await run("updateTpsl", { positionId: id, tp, sl });
    if (r.ok) {
      hapticSuccess();
      notify?.("TP/SL обновлены");
    } else if (!r.ignored) notify?.(r.error);
  };

  const cancelOrder = async (orderId) => {
    const r = await run("cancelLimitOrder", { orderId });
    if (r.ok) {
      hapticSuccess();
      notify?.("Лимитный ордер отменён · маржа возвращена");
    } else if (!r.ignored) notify?.(r.error);
  };

  const assets = Object.entries(holdings).filter(([, v]) => Math.abs(v) > 1e-8).sort((a, b) => b[1] - a[1]);

  return (
    <section className="mt-3 border-t border-line/50 bg-[#0B0E11]">
      <div className="flex overflow-x-auto border-b border-line/40 scrollbar-none">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              haptic("light");
              setTab(t.id);
            }}
            className={`shrink-0 px-3 py-2.5 text-[11px] font-semibold ${
              tab === t.id ? "border-b-2 border-accent text-white" : "text-slate-500"
            }`}
          >
            {t.label}
            {t.id === "positions" && posList.length > 0 ? ` (${posList.length})` : ""}
            {t.id === "orders" && orderList.length > 0 ? ` (${orderList.length})` : ""}
          </button>
        ))}
      </div>

      <div className="max-h-[280px] min-h-[120px] overflow-y-auto">
        {tab === "positions" &&
          (posList.length ? (
            posList.map((p) => <PositionRow key={p.id} p={p} now={now} onClose={close} onSaveTpsl={saveTpsl} busy={busy} />)
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Нет открытых позиций</p>
          ))}

        {tab === "orders" &&
          (orderList.length ? (
            orderList.map((o) => <OrderRow key={o.id} o={o} onCancel={cancelOrder} busy={busy} />)
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Нет активных лимитных ордеров</p>
          ))}

        {tab === "orderHist" &&
          (orderHist.length ? (
            orderHist.slice(0, 40).map((h) => (
              <div key={h.id} className="border-b border-line/30 px-3 py-2 text-[11px] text-slate-400">
                <span className="text-slate-200">{h.type}</span> · {h.symbol || h.asset}
                {h.triggerPrice != null
                  ? ` · trg ${fmtPrice(h.triggerPrice)}`
                  : h.limitPrice != null
                    ? ` · ${fmtPrice(h.limitPrice)}`
                    : h.entry != null
                      ? ` · ${fmtPrice(h.entry)}`
                      : ""}
                {h.status ? ` · ${h.status}` : ""} · {new Date(h.timestamp).toLocaleString("ru-RU")}
              </div>
            ))
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Пусто</p>
          ))}

        {tab === "trades" &&
          (tradeHist.length ? (
            tradeHist.slice(0, 40).map((h) => (
              <div key={h.id} className="flex justify-between border-b border-line/30 px-3 py-2 text-[11px]">
                <span className="text-slate-300">
                  {h.symbol} {h.side}
                </span>
                <span className={h.pnl >= 0 ? "text-up" : "text-down"}>{h.pnl != null ? signed(h.pnl) : "—"}</span>
              </div>
            ))
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Сделок пока нет</p>
          ))}

        {tab === "assets" &&
          (assets.length ? (
            assets.map(([asset, bal]) => (
              <div key={asset} className="flex justify-between border-b border-line/30 px-3 py-2 text-[11px] tabular-nums">
                <span className="font-medium text-slate-200">{asset}</span>
                <span>{bal.toLocaleString("ru-RU", { maximumFractionDigits: 8 })}</span>
              </div>
            ))
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Нет активов</p>
          ))}
      </div>
    </section>
  );
}
