import { useEffect, useMemo, useRef, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { formatPercent, formatQty, signed, signedMoney } from "../../lib/format";
import { haptic, hapticSuccess } from "../../lib/telegram";
import { cleanInput, num } from "../../lib/tradeUtils";
import { sanitizeClosePnl } from "../../lib/tradeHistory";
import { usePaper } from "../../paper/PaperContext";
import { estimateClosePnl, FUTURES_FEE, positionPnl } from "../../paper/services";
import { positionQty } from "../../lib/perpPosition";
import { liveUnitPrice } from "../../lib/liveMarks";
import { AssetIcon, fmtUsd } from "../../paper/ui";
import { Button } from "../ui";
import BottomSheet from "../ui/BottomSheet";
import { useSheetChromeLock } from "../../hooks/useSheetChromeLock.js";
import { KitTradeRow } from "../kit/trades";
import { IconLayers } from "../Icons";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";
import TpSlEditorSheet from "./TpSlEditorSheet";

const CLOSE_PCTS = [25, 50, 75, 100];

function kitTradeFromHistory(h) {
  return {
    symbol: h.symbol,
    side: h.side,
    leverage: h.leverage,
    entry: h.entry,
    exit: h.exit,
    pnl: sanitizeClosePnl(h),
    closedAt: h.closedAt || h.timestamp,
  };
}

function ClosePositionDialog({ position, onDismiss, onConfirm, busy, markPrice, kitUi = false }) {
  useSheetChromeLock(!kitUi);
  const maxQty = positionQty(position);
  const mark = markPrice > 0 ? markPrice : positionPnl(position).mark;
  const [pct, setPct] = useState(kitUi ? 50 : 100);
  const [qtyMode, setQtyMode] = useState(false);
  const [qtyText, setQtyText] = useState("");

  const closeQty = useMemo(() => {
    if (qtyMode) {
      const q = num(qtyText);
      if (!(q > 0)) return 0;
      return Math.min(q, maxQty);
    }
    return (maxQty * pct) / 100;
  }, [qtyMode, qtyText, maxQty, pct]);

  const isFull = !qtyMode && pct >= 100;
  const valid = closeQty > 0 && closeQty <= maxQty * (1 + 1e-9);
  const estPnl = closeQty > 0 ? estimateClosePnl(position, mark, closeQty) : 0;
  const estGross =
    closeQty > 0
      ? (mark - Number(position.entry)) * closeQty * (position.side === "long" ? 1 : -1)
      : 0;
  const showEstGross = closeQty > 0 && Math.abs(estGross - estPnl) >= 0.05;

  const body = (
    <div className={kitUi ? "col gap8" : "w-full max-w-sm rounded-xl border border-line/60 bg-card p-4 shadow-xl"}>
        {!kitUi ? (
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Закрыть {position.symbol}</h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Размер позиции: {maxQty.toFixed(4)} {position.contractBase}
              </p>
              <p className="mt-1 text-[10px] leading-snug text-slate-500">
                Кнопки 25–100% — закрыть часть или всю позицию по рынку. PnL в списке уже с учётом комиссий открытия и закрытия.
              </p>
            </div>
            <button type="button" onClick={onDismiss} className="text-slate-500 hover:text-slate-300" aria-label="Закрыть">
              ✕
            </button>
          </div>
        ) : (
          <>
            <p className="lbl t12">
              Размер позиции: {maxQty.toFixed(4)} {position.contractBase}. Выберите долю 25–100% или введите количество.
            </p>
          </>
        )}

        {!qtyMode ? (
          <div className={kitUi ? "lev-presets mt-3" : "mt-3 grid grid-cols-4 gap-1"}>
            {CLOSE_PCTS.map((p) => (
              <button
                key={p}
                type="button"
                data-haptic="select"
                onClick={() => {
                  haptic("light");
                  setPct(p);
                }}
                className={
                  kitUi
                    ? pct === p
                      ? "on"
                      : ""
                    : `rounded-md py-2 text-[11px] font-semibold ${
                        pct === p ? "bg-accent text-white" : "bg-ink text-slate-400"
                      }`
                }
              >
                {p}%
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-3">
            <label className="text-[10px] font-medium uppercase text-slate-500">Количество</label>
            <input
              className="mt-1 w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm tabular-nums text-white"
              inputMode="decimal"
              placeholder={maxQty.toFixed(4)}
              value={qtyText}
              onChange={(e) => setQtyText(cleanInput(e.target.value))}
            />
          </div>
        )}

        <button
          type="button"
          className="mt-2 text-[10px] font-semibold text-accent-soft"
          onClick={() => {
            setQtyMode((v) => !v);
            setQtyText("");
          }}
        >
          {qtyMode ? "← Выбрать процент" : "Ввести количество"}
        </button>

        <p className="mt-2 text-[11px] tabular-nums text-slate-400">
          Закрыть: <span className="font-semibold text-slate-200">{closeQty > 0 ? closeQty.toFixed(4) : "—"}</span> {position.contractBase}
          {!isFull && closeQty > 0 ? " · частично" : ""}
        </p>
        {closeQty > 0 ? (
          <p className={`mt-1 text-[11px] font-semibold tabular-nums ${estPnl >= 0 ? "text-up" : "text-down"}`}>
            Оценка PnL: {signed(estPnl)} USDT · mark {fmtPrice(mark)}
            <span className="mt-0.5 block text-[9px] font-normal text-slate-500">
              Комиссия закрытия ≈ {(closeQty * mark * FUTURES_FEE).toFixed(2)} USDT
              {showEstGross ? ` · без комис. ${signed(estGross)} USDT` : ""}
            </span>
          </p>
        ) : null}

        <div className={kitUi ? "mt-4 col gap8" : "mt-4 grid grid-cols-2 gap-2"}>
          <Button variant="ghost" className="text-xs" onClick={onDismiss} disabled={busy}>
            Отмена
          </Button>
          <Button
            variant="primary"
            className={kitUi ? "btn btn-pri btn-block" : "text-xs"}
            disabled={busy || !valid}
            onClick={() => {
              if (qtyMode) onConfirm({ qty: closeQty });
              else if (pct >= 100) onConfirm({});
              else onConfirm({ pct });
            }}
          >
            {busy ? "…" : "Закрыть по рынку"}
          </Button>
        </div>
      </div>
  );

  if (kitUi) {
    const long = position.side === "long";
    const full = pct >= 100;
    return (
      <BottomSheet
        open
        kitUi
        fit
        showClose={false}
        zIndex={90}
        onClose={onDismiss}
        header={
          <div className="between w-full" style={{ alignItems: "flex-start" }}>
            <div className="grow">
              <div className="h t20">Закрыть часть позиции</div>
              <div className="lbl t13 num" style={{ marginTop: 2 }}>
                {position.symbol} · {long ? "LONG" : "SHORT"} {position.leverage}× · {formatQty(maxQty, 0.0001)} {position.contractBase}
              </div>
            </div>
            <button type="button" className="ib" aria-label="Закрыть" onClick={onDismiss}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        }
        footer={
          <button
            type="button"
            className="btn btn-pri lg btn-block"
            disabled={busy || !valid}
            onClick={() => (full ? onConfirm({}) : onConfirm({ pct }))}
          >
            {busy ? "Закрываем…" : full ? "Закрыть всю позицию" : `Закрыть ${pct}%`}
          </button>
        }
      >
        <div className="col gap14" style={{ paddingTop: 6 }}>
          <div className="between" style={{ alignItems: "baseline" }}>
            <span className="lbl t14">Сколько закрыть</span>
            <b className="h t22 num">{pct}%</b>
          </div>
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={pct}
            className="close-range"
            style={{ "--p": `${pct}%` }}
            aria-label="Доля позиции для закрытия"
            onChange={(e) => setPct(Number(e.target.value))}
          />
          <div className="close-pcts">
            {CLOSE_PCTS.map((p) => (
              <button
                key={p}
                type="button"
                className={pct === p ? "on" : ""}
                onClick={() => {
                  haptic("light");
                  setPct(p);
                }}
              >
                {p}%
              </button>
            ))}
          </div>
          <div className="card dep-rows">
            <div className="between">
              <span className="lbl t14">Будет закрыто</span>
              <span className="b num">
                {formatQty(closeQty, 0.0001)} {position.contractBase}
              </span>
            </div>
            <div className="between">
              <span className="lbl t14">Оценка PnL</span>
              <span className={`b num ${estPnl >= 0 ? "up" : "dn"}`}>{signed(estPnl)} USDT</span>
            </div>
            <div className="between">
              <span className="lbl t14">Комиссия ≈</span>
              <span className="b num">{(closeQty * mark * FUTURES_FEE).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT</span>
            </div>
          </div>
        </div>
      </BottomSheet>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" role="dialog" aria-modal="true">
      {body}
    </div>
  );
}

const TABS = [
  { id: "positions", label: "Позиции" },
  { id: "orders", label: "Ордера" },
  { id: "orderHist", label: "Ист. ордеров" },
  { id: "trades", label: "История PnL" },
  { id: "assets", label: "Активы" },
];

function PositionRow({ p, now, onRequestClose, onQuickClose, onReverse, onSaveTpsl, onEditTpsl, busy, markOverride, kitUi = false }) {
  const { mark, pnl, grossPnl, roe } = positionPnl(p, now, markOverride);
  const margin = Number(p.margin) || 0;
  const grossRoe = margin > 0 ? (grossPnl / margin) * 100 : 0;
  const showGross = Math.abs(grossPnl - pnl) >= 0.05;
  const long = p.side === "long";
  const [edit, setEdit] = useState(false);
  const [tp, setTp] = useState(p.tp ? String(p.tp) : "");
  const [sl, setSl] = useState(p.sl ? String(p.sl) : "");
  const qty = positionQty(p);

  if (kitUi) {
    return (
      <article className="pos-card card hl tight">
        <div className="between">
          <div className="row gap8" style={{ alignItems: "center" }}>
            <span className="coin" style={{ width: 32, height: 32 }}>
              <AssetIcon symbol={p.contractBase || p.base} size={32} />
            </span>
            <span className="b t15">{p.symbol}</span>
            <span className={`chip ${long ? "up" : "dn"}`}>
              {long ? "LONG" : "SHORT"} {p.leverage}×
            </span>
          </div>
        </div>
        <div>
          <div className="lbl t11">Нереализ. PnL</div>
          <div className={`pnl-hero num ${pnl >= 0 ? "up" : "dn"}`}>{signedMoney(pnl)}</div>
          <div className="lbl num t11">
            {roe > 0 ? "+" : ""}
            {roe.toFixed(2)}% ROE
          </div>
        </div>
        <div className="stat3 num">
          <div>
            <div className="k">Размер</div>
            {qty.toFixed(4)} {p.contractBase}
          </div>
          <div>
            <div className="k">Маржа</div>
            {fmtUsd(p.margin)}
          </div>
          <div>
            <div className="k">Вход</div>
            {fmtPrice(p.entry)}
          </div>
          <div>
            <div className="k">Ликвидация</div>
            <span className="dn">{fmtPrice(p.liq)}</span>
          </div>
          <div>
            <div className="k">Маркировка</div>
            {fmtPrice(mark)}
          </div>
          <button type="button" className="tpsl-cell" onClick={() => onEditTpsl?.(p)}>
            <div className="k">TP / SL</div>
            {p.tp || p.sl ? (
              <>
                <span className="up">{p.tp ? fmtPrice(p.tp) : "—"}</span> / <span className="dn">{p.sl ? fmtPrice(p.sl) : "—"}</span>
              </>
            ) : (
              <span className="add">+ Добавить</span>
            )}
          </button>
        </div>
        <div className="act3">
          <button type="button" className="btn-tpsl" disabled={busy} onClick={() => onEditTpsl?.(p)}>
            TP/SL
          </button>
          <button type="button" disabled={busy} onClick={() => onRequestClose(p)}>
            Закрыть часть
          </button>
          <button type="button" className="btn-close" disabled={busy} onClick={() => onQuickClose?.(p)}>
            Закрыть
          </button>
        </div>
      </article>
    );
  }

  return (
    <div className="border-b border-line/40 px-3 py-2.5 text-[11px]">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="min-w-0 shrink">
          <span className="font-semibold text-white">{p.symbol}</span>
          <span className={`ml-1.5 rounded px-1 py-0.5 text-[9px] font-bold ${long ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>
            {long ? "Long" : "Short"} {p.leverage}×
          </span>
        </div>
        <div className="min-w-0 text-right">
          <div className={`truncate font-semibold tabular-nums ${pnl >= 0 ? "text-up" : "text-down"}`}>
            {signed(pnl)}
          </div>
          <div className="truncate text-[10px] tabular-nums text-slate-400">
            {roe > 0 ? "+" : ""}
            {roe.toFixed(2)}% uPnL
          </div>
        </div>
      </div>
      {showGross ? (
        <div className={`mt-1 truncate text-[9px] tabular-nums ${grossPnl >= 0 ? "text-up/80" : "text-down/80"}`}>
          без комис.: {signed(grossPnl)} · {grossRoe > 0 ? "+" : ""}
          {grossRoe.toFixed(2)}%
        </div>
      ) : null}
      <div className="mt-2 grid min-w-0 grid-cols-3 gap-x-2 gap-y-2 tabular-nums text-slate-400">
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
        <div className="min-w-0 overflow-hidden">
          <div className="text-[9px] uppercase text-slate-600">Маржа</div>
          <span className="block truncate">{fmtUsd(p.margin)}</span>
        </div>
        <div className="min-w-0 overflow-hidden">
          <div className="text-[9px] uppercase text-slate-600">Liq</div>
          <span className="text-amber-300/90">{fmtPrice(p.liq)}</span>
        </div>
        <div className="min-w-0 overflow-hidden">
          <div className="text-[9px] uppercase text-slate-600">TP / SL</div>
          <span className="block truncate">
            {p.tp ? fmtPrice(p.tp) : "—"} / {p.sl ? fmtPrice(p.sl) : "—"}
          </span>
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
        <div className="mt-2 grid grid-cols-3 gap-1">
          <button type="button" disabled={busy} onClick={() => onRequestClose(p)} className="rounded border border-line py-1.5 text-[10px] font-semibold text-slate-200">
            Закрыть
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onReverse(p)}
            className="rounded border border-accent/40 py-1.5 text-[10px] font-semibold text-accent-soft"
          >
            Перевернуть
          </button>
          <button type="button" onClick={() => (onEditTpsl ? onEditTpsl(p) : setEdit(true))} className="rounded border border-line py-1.5 text-[10px] font-semibold text-slate-400">
            TP/SL
          </button>
        </div>
      )}
    </div>
  );
}

function OrderRow({ o, onCancel, busy, kitUi = false }) {
  const long = o.side === "long";
  const isCond = o.orderType === "conditional";
  const label = isCond ? "Conditional" : "Limit";
  const price = isCond ? o.triggerPrice : o.limitPrice;

  if (kitUi) {
    const when = o.timestamp ? new Date(o.timestamp).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : "";
    return (
      <article className="ord-card card tight">
        <div className="between">
          <div className="row gap6" style={{ flexWrap: "wrap" }}>
            <span className="b">{o.symbol}</span>
            <span className={`chip ${long ? "up" : "dn"}`}>
              {long ? "LONG" : "SHORT"} {o.leverage}×
            </span>
            <span className="chip mu">{label}</span>
          </div>
          <span className="lbl num t11">{when}</span>
        </div>
        <div className="stat3 num" style={{ marginTop: 10 }}>
          <div>
            <div className="k">{isCond ? "Триггер" : "Цена"}</div>
            {fmtPrice(price)}
          </div>
          <div>
            <div className="k">Кол-во</div>
            {(o.qty ?? 0).toFixed(4)}
          </div>
          <div>
            <div className="k">Маржа</div>
            {fmtUsd(o.margin)}
          </div>
        </div>
        <div className="ord-foot" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-sec btn-block sm" disabled={busy} onClick={() => onCancel(o.id)}>
            Отменить
          </button>
        </div>
      </article>
    );
  }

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

function OrderHistRow({ h, kitUi = false }) {
  const side =
    h.side === "long" ? "LONG" : h.side === "short" ? "SHORT" : h.side === "buy" ? "BUY" : h.side === "sell" ? "SELL" : "";
  const long = h.side === "long" || h.side === "buy";
  const typeMap = {
    fut_open: "Рыночный",
    fut_limit_place: "Лимит",
    fut_limit_fill: "Лимит",
    fut_conditional_place: "Stop",
    fut_conditional_fill: "Stop",
    spot_buy: "Спот",
    spot_sell: "Спот",
  };
  const kind = typeMap[h.type] || "Ордер";
  const status =
    h.status === "open"
      ? "Открыт"
      : h.status === "filled" || h.type?.includes("fill") || h.type === "fut_open"
        ? "Исполнен"
        : h.status === "cancelled" || h.type?.includes("cancel")
          ? "Отменён"
          : "Исполнен";
  const sym = (h.symbol || h.asset || "BTC").replace(/-USDT-PERP$/i, "").replace(/USDT$/i, "") + "USDT";
  const price =
    h.limitPrice != null
      ? h.limitPrice
      : h.triggerPrice != null
        ? h.triggerPrice
        : h.entry != null
          ? h.entry
          : h.price;
  const when = h.timestamp
    ? new Date(h.timestamp).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  if (kitUi) {
    return (
      <article className="ord-card card tight">
        <div className="between">
          <div className="row gap6" style={{ flexWrap: "wrap" }}>
            <span className="b">{sym}</span>
            {side ? (
              <span className={`chip ${long ? "up" : "dn"}`}>
                {side}
              </span>
            ) : null}
            <span className="chip mu">{kind}</span>
          </div>
          <span className="lbl t11">{status}</span>
        </div>
        <div className="stat3 num" style={{ marginTop: 10 }}>
          <div>
            <div className="k">Цена</div>
            {price != null ? fmtPrice(price) : "—"}
          </div>
          <div>
            <div className="k">Объём</div>
            {h.qty != null ? formatQty(h.qty, 0.0001) : "—"}
          </div>
          <div>
            <div className="k">Время</div>
            {when || "—"}
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="border-b border-line/40 px-3 py-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="font-semibold text-white">{sym}</span>
          <span className={`ml-1.5 rounded px-1 py-0.5 text-[9px] font-bold ${long ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>
            {kind}
          </span>
        </div>
        <span className="text-[10px] text-slate-500">{status}</span>
      </div>
      <div className="mt-1 tabular-nums text-slate-400">
        {price != null ? fmtPrice(price) : "—"} · {h.qty != null ? formatQty(h.qty, 0.0001) : "—"} · {when}
      </div>
    </div>
  );
}

function formatOrderHistLine(h) {
  const side =
    h.side === "long" ? "Лонг" : h.side === "short" ? "Шорт" : h.side === "buy" ? "Покупка" : h.side === "sell" ? "Продажа" : "";
  const typeMap = {
    fut_open: "Рыночный",
    fut_limit_place: "Лимитный",
    fut_limit_fill: "Лимитный",
    fut_conditional_place: "Stop",
    fut_conditional_fill: "Stop",
    spot_buy: "Спот",
    spot_sell: "Спот",
  };
  const kind = typeMap[h.type] || "Ордер";
  const status =
    h.status === "open"
      ? "Открыт"
      : h.status === "filled" || h.type?.includes("fill") || h.type === "fut_open"
        ? "Исполнен"
        : h.status === "cancelled" || h.type?.includes("cancel")
          ? "Отменён"
          : "Исполнен";
  const sym = (h.symbol || h.asset || "").replace(/-USDT-PERP$/i, "").replace(/USDT$/i, "") || "BTC";
  const qty = h.qty != null ? `${formatQty(h.qty, 0.0001)} ${sym}` : "";
  const px =
    h.limitPrice != null
      ? fmtPrice(h.limitPrice)
      : h.triggerPrice != null
        ? fmtPrice(h.triggerPrice)
        : h.entry != null
          ? fmtPrice(h.entry)
          : h.price != null
            ? fmtPrice(h.price)
            : "";
  const dt = new Date(h.timestamp);
  const when = `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")} ${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
  const parts = [side, kind, qty && px ? `${qty} @ ${px}` : px, status, when].filter(Boolean);
  return parts.join(" · ");
}

export default function BottomDock({ notify, filterSymbol, activeTab, onTabChange, kitUi = false }) {
  const { positions, orders, history, holdings, now, run, busy } = usePaper();
  const [tabInternal, setTabInternal] = useState("positions");
  const tab = activeTab ?? tabInternal;
  const setTab = onTabChange ?? setTabInternal;
  const [closeTarget, setCloseTarget] = useState(null);
  const [tpslId, setTpslId] = useState(null);
  const tpslPos = tpslId ? positions.find((x) => x.id === tpslId) : null;
  const tabBtnRefs = useRef({});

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
  const tradeHist = history.filter((h) => sanitizeClosePnl(h) != null || (h.type?.startsWith("spot") && h.pnl != null));

  const confirmClose = async (opts = {}) => {
    if (!closeTarget) return;
    const r = await run("closeFutures", { positionId: closeTarget.id, ...opts });
    if (r.ok) {
      hapticSuccess();
      setCloseTarget(null);
      const partial = r.record?.partial;
      const msg = partial
        ? `Частично закрыто · PnL ${signed(r.record.pnl)} USDT · осталось ${Number(r.record.remainingQty).toFixed(4)}`
        : `Закрыто · PnL ${signed(r.record.pnl)} USDT`;
      notify?.(msg);
    } else if (!r.ignored) notify?.(r.error);
  };

  const saveTpsl = async (id, tp, sl) => {
    const r = await run("updateTpsl", { positionId: id, tp, sl });
    if (r.ok) {
      hapticSuccess();
      notify?.("TP/SL обновлены");
    } else if (!r.ignored) notify?.(r.error);
  };

  const quickClosePosition = async (p) => {
    if (busy) return;
    haptic("medium");
    const r = await run("closeFutures", { positionId: p.id, pct: 100 });
    if (r.ok) {
      hapticSuccess();
      notify?.(`Закрыто · PnL ${signed(r.record?.pnl ?? 0)} USDT`);
    } else if (!r.ignored) notify?.(r.error);
  };

  const cancelOrder = async (orderId) => {
    const r = await run("cancelLimitOrder", { orderId });
    if (r.ok) {
      hapticSuccess();
      notify?.("Лимитный ордер отменён · маржа возвращена");
    } else if (!r.ignored) notify?.(r.error);
  };

  const closeAll = async () => {
    if (!posList.length || busy) return;
    haptic("light");
    const total = posList.length;
    let closed = 0;
    for (const p of [...posList]) {
      const r = await run("closeFutures", { positionId: p.id, pct: 100 });
      if (r.ignored) {
        notify?.("Подождите…");
        return;
      }
      if (!r.ok) {
        notify?.(r.error || "Не удалось закрыть позицию");
        break;
      }
      closed += 1;
    }
    if (closed > 0) {
      hapticSuccess();
      notify?.(closed === total ? `Закрыто позиций: ${closed}` : `Закрыто: ${closed} из ${total}`);
    }
  };

  const reversePosition = async (p) => {
    if (busy) return;
    haptic("light");
    const snap = { margin: p.margin, leverage: p.leverage, contractBase: p.contractBase, base: p.base, side: p.side };
    const r = await run("closeFutures", { positionId: p.id, pct: 100 });
    if (r.ignored) {
      notify?.("Подождите…");
      return;
    }
    if (!r.ok) {
      notify?.(r.error || "Не удалось закрыть для reverse");
      return;
    }
    const r2 = await run("openFutures", {
      base: snap.base,
      contractBase: snap.contractBase,
      side: snap.side === "long" ? "short" : "long",
      leverage: snap.leverage,
      margin: snap.margin,
    });
    if (r2.ok) {
      hapticSuccess();
      notify?.(`${p.symbol} reverse · ${snap.side === "long" ? "Short" : "Long"} ${snap.leverage}×`);
    } else if (!r2.ignored) notify?.(r2.error || "Reverse: не удалось открыть противоположную");
  };

  const assets = Object.entries(holdings).filter(([, v]) => Math.abs(v) > 1e-8).sort((a, b) => b[1] - a[1]);

  return (
    <section
      className={kitUi ? "dock-kit" : "mt-3 border-t border-line/50 bg-card/30"}
      style={kitUi ? undefined : { ...terminalBorderStyle, borderTopWidth: 1 }}
    >
      <div className={kitUi ? "dock-tabs-wrap relative" : "relative border-b"} style={kitUi ? undefined : { ...terminalBorderStyle, borderBottomWidth: 1 }}>
        <div className={kitUi ? "term-tabs sm" : "flex overflow-x-auto scrollbar-none"}>
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              if (el) tabBtnRefs.current[t.id] = el;
            }}
            type="button"
            data-haptic="select"
            onClick={() => {
              haptic("light");
              setTab(t.id);
            }}
            className={
              kitUi
                ? tab === t.id
                  ? "on"
                  : ""
                : `shrink-0 px-3 py-2.5 text-[11px] font-semibold ${
                    tab === t.id ? "border-b-2 border-accent text-white" : "text-slate-500"
                  }`
            }
          >
            {t.label}
            {kitUi
              ? t.id === "positions" && posList.length > 0
                ? ` ${posList.length}`
                : t.id === "orders" && orderList.length > 0
                  ? ` ${orderList.length}`
                  : t.id === "orderHist" && orderHist.length > 0
                    ? ` ${orderHist.length}`
                    : t.id === "trades" && tradeHist.length > 0
                      ? ` ${tradeHist.length}`
                      : ""
              : null}
            {!kitUi && t.id === "positions" && posList.length > 0 ? ` (${posList.length})` : ""}
            {!kitUi && t.id === "orders" && orderList.length > 0 ? ` (${orderList.length})` : ""}
            {!kitUi && t.id === "orderHist" && orderHist.length > 0 ? ` (${orderHist.length})` : ""}
            {!kitUi && t.id === "trades" && tradeHist.length > 0 ? ` (${tradeHist.length})` : ""}
          </button>
        ))}
        </div>
        <div
          className="pointer-events-none absolute right-0 top-0 h-full w-8"
          style={{ background: "linear-gradient(to left, var(--bg), transparent)" }}
          aria-hidden
        />
      </div>

      <div className={kitUi ? "min-h-[120px]" : "max-h-[280px] min-h-[120px] overflow-y-auto"}>
        {tab === "positions" && posList.length > 1 && kitUi ? (
          <div className="dock-closeall">
            <button type="button" className="link-dn t13" disabled={busy} onClick={closeAll}>
              Закрыть все · {posList.length}
            </button>
          </div>
        ) : null}
        {tab === "positions" && posList.length > 0 && !kitUi && (
          <div className="flex gap-2 border-b border-line/30 px-3 py-2">
            <button
              type="button"
              disabled={busy}
              onClick={closeAll}
              className="flex-1 rounded border border-down/40 py-1.5 text-[10px] font-semibold text-down"
            >
              Закрыть все ({posList.length})
            </button>
          </div>
        )}
        {tab === "positions" &&
          (posList.length ? (
            posList.map((p) => (
              <PositionRow
                key={p.id}
                p={p}
                now={now}
                kitUi={kitUi}
                onRequestClose={(pos) => {
                  haptic("light");
                  setCloseTarget(pos);
                }}
                onQuickClose={quickClosePosition}
                onReverse={reversePosition}
                onSaveTpsl={saveTpsl}
                onEditTpsl={(pos) => {
                  haptic("light");
                  setTpslId(pos.id);
                }}
                busy={busy}
                markOverride={(() => {
                  const u = liveUnitPrice(p.base);
                  const mult = p.mult || 1;
                  return u > 0 ? u * mult : undefined;
                })()}
              />
            ))
          ) : (
            kitUi ? (
              <div className="dock-empty">
                <div className="ico" aria-hidden>
                  <IconLayers size={28} className="mu" />
                </div>
                <div className="b t15">Нет открытых позиций</div>
                <p className="lbl t12" style={{ marginTop: 6 }}>
                  Нажмите «Лонг» или «Шорт», чтобы открыть сделку
                </p>
              </div>
            ) : (
              <p className="px-3 py-8 text-center text-sm text-slate-500">Нет открытых позиций</p>
            )
          ))}

        {tab === "orders" &&
          (orderList.length ? (
            orderList.map((o) => <OrderRow key={o.id} o={o} onCancel={cancelOrder} busy={busy} kitUi={kitUi} />)
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Нет активных лимитных ордеров</p>
          ))}

        {tab === "orderHist" &&
          (orderHist.length ? (
            orderHist.slice(0, 40).map((h) => <OrderHistRow key={h.id} h={h} kitUi={kitUi} />)
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Пусто</p>
          ))}

        {tab === "trades" &&
          (kitUi ? (
            tradeHist.length ? (
              <div className="dock-trades col gap8">
                {tradeHist.slice(0, 40).map((h) => (
                  <KitTradeRow key={h.id} t={kitTradeFromHistory(h)} />
                ))}
              </div>
            ) : (
              <p className="dock-empty lbl t13">Сделок пока нет</p>
            )
          ) : tradeHist.length ? (
            tradeHist.slice(0, 40).map((h) => {
              const pnl = sanitizeClosePnl(h);
              const margin = h.margin > 0 ? h.margin : null;
              const roe = margin && pnl != null ? (pnl / margin) * 100 : null;
              const sideLabel = h.side === "long" ? "Лонг" : "Шорт";
              const base = h.symbol?.replace(/USDT$/i, "") || "BTC";
              const estOpen =
                h.qty > 0 && h.entry > 0 ? Math.abs(h.qty * h.entry * FUTURES_FEE) : 0;
              const feeClose = h.feeClose ?? h.fee ?? 0;
              const feeOpen = h.feeOpen ?? estOpen;
              const feeTotal =
                h.feeOpen != null || h.feeClose != null || h.fee != null
                  ? feeOpen + feeClose
                  : null;
              const gross =
                h.grossPnl ??
                (h.entry != null && h.exit != null && h.qty
                  ? (h.exit - h.entry) * h.qty * (h.side === "long" ? 1 : -1)
                  : null);
              return (
                <div key={h.id} className="border-b border-line/30 px-3 py-2 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-slate-200">
                      {h.symbol} {sideLabel} {h.leverage ? `${h.leverage}×` : ""}
                    </span>
                    <span className={pnl >= 0 ? "text-up" : "text-down"}>
                      {pnl != null ? signed(pnl) : "—"}
                      {roe != null ? ` (${formatPercent(roe)})` : ""}
                    </span>
                  </div>
                  <div className="mt-0.5 tabular-nums text-[10px] text-slate-500">
                    {h.entry != null ? fmtPrice(h.entry) : "—"} → {h.exit != null ? fmtPrice(h.exit) : "—"}
                    {h.qty ? ` · ${formatQty(h.qty, 0.0001)} ${base}` : ""}
                    {feeTotal != null ? ` · комис. ${signed(-Math.abs(feeTotal))}` : ""}
                    {gross != null && feeTotal != null && pnl != null ? (
                      <span className="text-slate-600"> · вал. {signed(gross)}</span>
                    ) : null}
                  </div>
                  <div className="text-[9px] text-slate-600">{new Date(h.timestamp).toLocaleString("ru-RU")}</div>
                </div>
              );
            })
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Сделок пока нет</p>
          ))}

        {tab === "assets" &&
          (assets.length ? (
            assets.map(([asset, bal]) => (
              <div key={asset} className="flex justify-between border-b border-line/30 px-3 py-2 text-[11px] tabular-nums">
                <span className="font-medium text-slate-200">{asset}</span>
                <span>
                  {asset === "USDT"
                    ? bal.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : bal.toLocaleString("ru-RU", { maximumFractionDigits: 8 })}
                </span>
              </div>
            ))
          ) : (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Нет активов</p>
          ))}
      </div>

      {closeTarget && (
        <ClosePositionDialog
          kitUi={kitUi}
          position={closeTarget}
          markPrice={(() => {
            const u = liveUnitPrice(closeTarget.base);
            const mult = closeTarget.mult || 1;
            return u > 0 ? u * mult : positionPnl(closeTarget, now).mark;
          })()}
          busy={busy}
          onDismiss={() => setCloseTarget(null)}
          onConfirm={confirmClose}
        />
      )}

      <TpSlEditorSheet
        open={!!tpslPos}
        onClose={() => setTpslId(null)}
        position={tpslPos}
        markPrice={(() => {
          if (!tpslPos) return 0;
          const u = liveUnitPrice(tpslPos.base);
          return u > 0 ? u * (tpslPos.mult || 1) : 0;
        })()}
        notify={notify}
        kitUi={kitUi}
      />
    </section>
  );
}
