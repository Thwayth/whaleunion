// Открытые позиции и история операций.

import { useState } from "react";
import { fmtPrice } from "../data/markets";
import { openTradePng } from "../lib/tradePng";
import { tradeTime } from "../lib/format";
import { haptic, hapticSuccess } from "../lib/telegram";
import { usePaper } from "./PaperContext";
import { closeMarginFromHistory, closeRoiPct } from "../lib/historyMargin";
import { positionPnl } from "./services";
import { PaperTag, fmtAmount, fmtUsd } from "./ui";

const signedUsd = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmtUsd(Math.abs(v));
const toneOf = (v) => (v > 0 ? "text-up" : v < 0 ? "text-down" : "text-slate-400");

/** Открытые paper-позиции фьючерсов. */
export function PaperPositions({ notify, filterSymbol }) {
  const { positions, now, run, busy } = usePaper();
  const [confirmId, setConfirmId] = useState(null);
  const list = filterSymbol ? positions.filter((p) => p.symbol === filterSymbol) : positions;

  if (!list.length) {
    return <div className="py-6 text-center text-sm text-slate-500">Открытых позиций нет</div>;
  }

  const close = async (id) => {
    const r = await run("closeFutures", { positionId: id });
    setConfirmId(null);
    if (r.ignored) return;
    if (!r.ok) {
      haptic("medium");
      notify?.(r.error);
      return;
    }
    hapticSuccess();
    notify?.(`Позиция закрыта · PNL ${signedUsd(r.record.pnl)} USDT`);
  };

  return (
    <ul className="space-y-2">
      {list.map((p) => {
        const { mark, pnl, grossPnl, roe } = positionPnl(p, now);
        const grossRoe = p.margin > 0 ? (grossPnl / Number(p.margin)) * 100 : 0;
        const showGross = Math.abs(grossPnl - pnl) >= 0.05;
        const long = p.side === "long";
        const confirming = confirmId === p.id;
        return (
          <li key={p.id} className="rounded-xl border border-line/80 bg-ink/50 p-3 animate-fade-up">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="text-sm font-semibold text-slate-900">{p.symbol}</span>
                <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${long ? "bg-up/10 text-up" : "bg-down/10 text-down"}`}>
                  {long ? "LONG" : "SHORT"} {p.leverage}×
                </span>
                <PaperTag />
              </div>
              <div className={`text-right text-sm font-semibold tabular-nums transition-colors ${toneOf(pnl)}`}>
                {signedUsd(pnl)}
                <span className="ml-1 text-[11px] font-medium opacity-80">({roe > 0 ? "+" : ""}{roe.toFixed(2).replace(".", ",")}%)</span>
                <div className="text-[9px] font-normal text-slate-500">с комис.</div>
                {showGross ? (
                  <div className={`text-[10px] font-medium ${toneOf(grossPnl)} opacity-85`}>
                    {signedUsd(grossPnl)} ({grossRoe > 0 ? "+" : ""}{grossRoe.toFixed(2).replace(".", ",")}%) без комис.
                  </div>
                ) : null}
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
              <div>
                <div className="text-slate-500">Вход</div>
                <div className="font-medium text-slate-800">{fmtPrice(p.entry)}</div>
              </div>
              <div>
                <div className="text-slate-500">Цена</div>
                <div className="font-medium text-slate-800">{fmtPrice(mark)}</div>
              </div>
              <div>
                <div className="text-slate-500">Ликвидация</div>
                <div className="font-medium text-amber-700">{fmtPrice(p.liq)}</div>
              </div>
              <div>
                <div className="text-slate-500">Маржа</div>
                <div className="font-medium text-slate-800">{fmtUsd(p.margin)}</div>
              </div>
              <div>
                <div className="text-slate-500">TP</div>
                <div className="font-medium text-slate-800">{p.tp ? fmtPrice(p.tp) : "—"}</div>
              </div>
              <div>
                <div className="text-slate-500">SL</div>
                <div className="font-medium text-slate-800">{p.sl ? fmtPrice(p.sl) : "—"}</div>
              </div>
            </div>
            {confirming ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => close(p.id)}
                  className="rounded-xl bg-accent py-2.5 text-xs font-semibold text-white transition hover:bg-[#4A8DF8] active:scale-[0.98] disabled:opacity-50"
                >
                  {busy ? "Закрываем…" : "Закрыть по рынку"}
                </button>
                <button type="button" disabled={busy} onClick={() => setConfirmId(null)} className="rounded-xl border border-line py-2.5 text-xs font-semibold text-slate-600">
                  Отмена
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  haptic("light");
                  setConfirmId(p.id);
                }}
                className="mt-3 w-full rounded-xl border border-line py-2.5 text-xs font-semibold text-slate-700 transition hover:border-accent/40 active:scale-[0.98]"
              >
                Закрыть позицию
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// ---------- История ----------

const REASON = { manual: "вручную", tp: "по TP", sl: "по SL", liq: "ликвидация" };

/** Описание записи истории: заголовок, подпись, сумма и её тон. */
function describe(h) {
  switch (h.type) {
    case "add":
      return { title: `+${fmtAmount(h.asset, h.amount)} ${h.asset}`, label: "Пополнение", tone: "text-up" };
    case "remove":
      return { title: `−${fmtAmount(h.asset, h.amount)} ${h.asset}`, label: "Списание", tone: "text-slate-800" };
    case "swap":
      return {
        title: `${fmtAmount(h.fromAsset, h.fromAmount)} ${h.fromAsset} → ${fmtAmount(h.toAsset, h.toAmount)} ${h.toAsset}`,
        label: "Обмен",
        tone: "text-slate-100",
      };
    case "spot_buy":
      return { title: `+${fmtAmount(h.asset, h.amount)} ${h.asset}`, label: `Spot · покупка по ${fmtPrice(h.price)}`, tone: "text-up" };
    case "spot_sell":
      return { title: `−${fmtAmount(h.asset, h.amount)} ${h.asset}`, label: `Spot · продажа по ${fmtPrice(h.price)}`, tone: "text-slate-800" };
    case "fut_open":
      return {
        title: `${h.symbol} ${h.side === "long" ? "Long" : "Short"} ${h.leverage}×`,
        label: `Futures · открыта, маржа ${fmtUsd(h.margin)} USDT`,
        tone: "text-slate-100",
      };
    case "fut_close":
      return {
        title: `${signedUsd(h.pnl)} USDT`,
        label: `Futures · ${h.symbol} закрыта ${REASON[h.reason] ?? ""}`,
        tone: toneOf(h.pnl),
      };
    case "reset":
      return { title: "Портфель сброшен", label: "Сброс", tone: "text-slate-600" };
    default:
      return { title: h.type, label: "", tone: "text-slate-600" };
  }
}

const FILTERS = [
  { id: "all", label: "Все", test: () => true },
  { id: "portfolio", label: "Портфель", test: (h) => ["add", "remove", "swap", "reset"].includes(h.type) },
  { id: "trades", label: "Сделки", test: (h) => h.type === "fut_close" || h.type === "spot_sell" || h.type === "spot_buy" },
];

export function PaperHistory({ limit }) {
  const { history } = usePaper();
  const [filter, setFilter] = useState("all");
  const f = FILTERS.find((x) => x.id === filter);
  const list = history.filter(f.test).slice(0, limit ?? 100);

  return (
    <div>
      <div className="grid grid-cols-3 rounded-xl bg-ink p-1">
        {FILTERS.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setFilter(x.id)}
            className={`rounded-lg py-1.5 text-xs font-medium transition ${filter === x.id ? "bg-card text-slate-900 shadow" : "text-slate-500 hover:text-slate-700"}`}
          >
            {x.label}
          </button>
        ))}
      </div>

      {list.length ? (
        <ul className="mt-2 divide-y divide-line/60">
          {list.map((h) => {
            const d = describe(h);
            return (
              <li key={h.id} className="flex items-center gap-3 px-1 py-3 animate-fade-up">
                <div className="min-w-0 flex-1">
                  <div className={`truncate text-sm font-semibold ${d.tone}`}>{d.title}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <PaperTag />
                    <span className="truncate">{d.label}</span>
                  </div>
                </div>
                <div className="shrink-0 text-right text-[10px] text-slate-500">
                  <div>{tradeTime(h.timestamp)}</div>
                  {(h.type === "fut_close" || h.type === "spot_fill") && (
                    <button
                      type="button"
                      onClick={() => openTradePng({
                        id: h.id,
                        symbol: h.symbol,
                        side: h.side,
                        leverage: h.leverage,
                        entry: h.entry,
                        exit: h.exit,
                        pnl: h.pnl,
                        margin: closeMarginFromHistory(h),
                        pct: closeRoiPct(h) ?? 0,
                        time: new Date(h.timestamp).toISOString().slice(0, 16).replace("T", " "),
                      })}
                      className="mt-1 text-[11px] font-semibold text-accent-soft"
                    >
                      PNG
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="py-8 text-center text-sm text-slate-500">Операций пока нет</div>
      )}
    </div>
  );
}
