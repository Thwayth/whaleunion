import { useCallback, useEffect, useMemo, useState } from "react";
import { haptic } from "../lib/telegram";
import { useUserSettings } from "../context/UserSettingsContext";
import { stashShareTrade } from "./ShareScreen";
import { IconEye, IconEyeOff } from "../components/Icons";
import { BalanceBig, KitPageHeader, KitScreen } from "../components/kit/layout";
import { KitTradesBlock } from "../components/kit/trades";
import { checkServerAdmin } from "../lib/admin";
import { usePaper } from "../paper/PaperContext";
import { BuySheet, SwapSheet } from "../paper/sheets";
import { closedTradesFromHistory } from "../lib/tradeHistory";
import { AssetIcon, PaperStatusNotice, fmtAmount, fmtUsd } from "../paper/ui";
import { PAPER_ASSETS } from "../paper/services";
import BottomSheet from "../components/ui/BottomSheet";

function QuickAct({ label, children, onClick, primary }) {
  return (
    <button type="button" className={`act plain${primary ? " pri" : ""}`} onClick={() => { haptic("light"); onClick(); }}>
      <span>{children}</span>
      {label}
    </button>
  );
}

function CoinSheet({ row, onClose, onBuy, onSell, onConvert }) {
  return (
    <BottomSheet open={!!row} onClose={onClose} kitUi title={row?.symbol ?? ""}>
      {row ? (
        <>
          <div className="flex items-center gap-3 pb-2">
            <AssetIcon symbol={row.symbol} />
            <div className="min-w-0 flex-1">
              <div className="text-[17px] font-semibold text-white">{row.symbol}</div>
              <div className="text-xs text-slate-500">{row.name}</div>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-card px-4 py-3">
            <div className="text-[11px] text-slate-500">На споте</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-white">
              {fmtAmount(row.symbol, row.amount)} <span className="text-base text-slate-500">{row.symbol}</span>
            </div>
            <div className="mt-1 text-sm text-slate-400">{row.value != null ? `≈ ${fmtUsd(row.value)} USDT` : "нет цены"}</div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-3">
            <button type="button" className="rounded-2xl bg-up py-3 text-sm font-semibold text-ink" onClick={onBuy}>
              Купить
            </button>
            <button type="button" className="rounded-2xl bg-down py-3 text-sm font-semibold text-white" onClick={onSell}>
              Продать
            </button>
            <button type="button" className="rounded-2xl border border-line bg-card py-3 text-sm font-semibold text-white" onClick={onConvert}>
              Конверт.
            </button>
          </div>
        </>
      ) : null}
    </BottomSheet>
  );
}

export default function AssetsScreen({ openScreen, notify }) {
  const { hideBalance: hideBal, setHideBalance: setHideBal } = useUserSettings();
  const paper = usePaper();
  const { total, rows, holdings, status, statusMessage, refresh } = paper;
  const [admin, setAdmin] = useState(false);
  const [hideSmall, setHideSmall] = useState(true);
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState(null);
  const [coin, setCoin] = useState("BTC");
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    checkServerAdmin().then(setAdmin);
  }, []);

  const cash = holdings?.USDT ?? 0;
  const trades = useMemo(() => closedTradesFromHistory(paper.history, 300), [paper.history]);
  const shareTrade = useCallback((t) => {
    haptic("light");
    stashShareTrade(t);
    openScreen("share");
  }, [openScreen]);
  const listed = useMemo(() => {
    const q = query.trim().toUpperCase();
    return rows.filter((r) => {
      if (q && !r.symbol.includes(q) && !String(r.name || "").toUpperCase().includes(q)) return false;
      if (hideSmall && r.symbol !== "USDT" && (r.value == null || r.value < 1) && r.amount <= 0) return false;
      return PAPER_ASSETS.some((a) => a.symbol === r.symbol) || r.amount > 0;
    });
  }, [rows, query, hideSmall]);

  const openBuy = (symbol, side = "buy") => {
    setCoin(symbol === "USDT" ? "BTC" : symbol);
    setDetail(null);
    setSheet(side === "sell" ? "sell" : "buy");
  };

  return (
    <>
      <KitScreen>
        <KitPageHeader
          title="Активы"
          subtitle="Спот: кэш и монеты на балансе"
          right={
            <button type="button" className="ib" aria-label="История сделок" onClick={() => openScreen("history")}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5M12 7v5l3 2" />
              </svg>
            </button>
          }
        />

        <PaperStatusNotice status={status} message={statusMessage} onRetry={refresh} />

        <section className="card hl col gap12" style={{ padding: 18 }}>
          <div className="between">
            <span className="lbl t13">Всего на споте</span>
            <button type="button" className="ib bare" aria-label="Скрыть баланс" onClick={() => setHideBal((v) => !v)}>
              {hideBal ? <IconEyeOff size={18} /> : <IconEye size={18} />}
            </button>
          </div>
          {status === "loading" ? (
            <>
              <div className="sk" style={{ height: 40, width: "70%", borderRadius: 12 }} />
              <div className="sk" style={{ height: 16, width: "55%", borderRadius: 8 }} />
            </>
          ) : hideBal ? (
            <div className="h num t28 mu">••••••</div>
          ) : (
            <BalanceBig value={total} size={38} animate={false} />
          )}
          {status !== "loading" ? (
            <div className="lbl">
              Кэш: <b style={{ color: "var(--tx)" }}>{fmtAmount("USDT", cash)} USDT</b> · Монеты: {fmtUsd(Math.max(0, total - cash))}
            </div>
          ) : (
            <div className="sk" style={{ height: 14, width: "80%", borderRadius: 8 }} />
          )}
          <div className="g4" style={{ gap: 8 }}>
            <QuickAct label="Пополнить" primary onClick={() => openScreen("usdt")}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </QuickAct>
            <QuickAct label="Вывести" onClick={() => openScreen("usdt")}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </QuickAct>
            <QuickAct label="Купить" onClick={() => openBuy("BTC", "buy")}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M5 12l7 7 7-7" />
              </svg>
            </QuickAct>
            <QuickAct label="Конверт." onClick={() => setSheet("swap")}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 8h14m0 0-3.5-3.5M18 8l-3.5 3.5M20 16H6m0 0 3.5-3.5M6 16l3.5 3.5" />
              </svg>
            </QuickAct>
          </div>
        </section>

        <div className="row gap8">
          <div className="input grow" style={{ minHeight: 48 }}>
            <span className="mu">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </span>
            <input placeholder="BTC, ETH…" aria-label="Поиск монеты" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <button type="button" className="ib" style={{ width: 48, height: 48 }} aria-label="Скрыть нулевые" onClick={() => setHideSmall((v) => !v)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill={hideSmall ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
            </svg>
          </button>
        </div>

        <div className="card flush divide">
          {listed.map((r) => (
            <button
              key={r.symbol}
              type="button"
              className="li plain"
              style={{ width: "100%", border: 0, background: "transparent", textAlign: "left" }}
              onClick={() => {
                haptic("light");
                setDetail(r);
              }}
            >
              <span className="coin" style={{ width: 40, height: 40 }}>
                <AssetIcon symbol={r.symbol} size={40} />
              </span>
              <div className="grow">
                <div className="b t15">{r.symbol}</div>
                <div className="lbl">{r.name}</div>
              </div>
              <div className="r num">
                <div className="b">{fmtAmount(r.symbol, r.amount)}</div>
                <div className="lbl">{r.value != null ? `≈ ${fmtUsd(r.value)} $` : "—"}</div>
              </div>
              <span className="mu">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </span>
            </button>
          ))}
        </div>

        <KitTradesBlock
          trades={trades}
          title="История сделок"
          limit={4}
          onShowAll={() => openScreen("history")}
          showAllLabel={`Посмотреть все сделки · ${trades.length}`}
          onShare={shareTrade}
        />

        {admin ? (
          <button type="button" className="btn btn-sec btn-block" onClick={() => openScreen("admin")}>
            Админ
          </button>
        ) : null}

        <div className="card tight row gap10" style={{ alignItems: "flex-start" }}>
          <span className="ac">ⓘ</span>
          <div className="t13 mu" style={{ lineHeight: 1.5 }}>
            Кэш — USDT с пополнения. Купленные монеты лежат на споте и не идут в фьючерсную маржу, пока вы сами не сконвертируете их обратно в USDT.
          </div>
        </div>
      </KitScreen>

      <BuySheet
        open={sheet === "buy" || sheet === "sell"}
        onClose={() => setSheet(null)}
        initialCoin={coin}
        initialSide={sheet === "sell" ? "sell" : "buy"}
      />
      <SwapSheet
        open={sheet === "swap"}
        onClose={() => setSheet(null)}
        initialFrom={coin !== "USDT" ? coin : "BTC"}
        initialTo="USDT"
      />
      {detail && (
        <CoinSheet
          row={detail}
          onClose={() => setDetail(null)}
          onBuy={() => openBuy(detail.symbol, "buy")}
          onSell={() => openBuy(detail.symbol, "sell")}
          onConvert={() => {
            setCoin(detail.symbol);
            setDetail(null);
            setSheet("swap");
          }}
        />
      )}
    </>
  );
}
