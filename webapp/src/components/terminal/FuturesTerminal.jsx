import { useCallback, useEffect, useMemo, useState } from "react";
import { fmtPrice } from "../../data/markets";
import { signed } from "../../lib/format";
import { initTelegram, haptic, hapticSuccess } from "../../lib/telegram";
import { renderPnLCard, sharePnLImage } from "../../lib/sharePnL";
import { TERMINAL, terminalBorderStyle } from "./terminalTheme";
import { useMexcBook } from "../../hooks/useMexcBook";
import { useChartPair } from "../../lib/chartPair";
import InstrumentBar from "./InstrumentBar";
import MarketCenter from "./MarketCenter";
import MarketBookColumn from "./MarketBookColumn";
import FuturesOrderPanel from "./FuturesOrderPanel";
import BottomDock from "./BottomDock";
import PositionBanner from "./PositionBanner";
import StickyTradeBar from "./StickyTradeBar";
import OrderSheet from "./OrderSheet";
import PriceAlertSheet from "./PriceAlertSheet";
import TpSlEditorSheet from "./TpSlEditorSheet";
import BottomSheet from "../ui/BottomSheet";
import { setLiveMark } from "../../lib/liveMarks";
import { usePaper } from "../../paper/PaperContext";
import { positionPnl } from "../../paper/services";
import { useTradeChrome } from "../../context/TradeChromeContext.jsx";
import { logPairPriceTick } from "../../lib/pairPriceTick.js";
import { pairPriceTick } from "../../lib/pairPriceTick.js";
import { effectiveMarkPrice, subscribeMarketSpikes } from "../../lib/marketSpikes.js";
import { useIsWebDesktop } from "../../hooks/useIsWebDesktop.js";
import { loadAlerts } from "../../lib/priceAlerts.js";

export default function FuturesTerminal({ pair, positions, onOpenPicker, onCyclePair, notify, kitUi = false }) {
  const termClass = kitUi ? " term-kit" : "";
  const desktop = useIsWebDesktop();
  const { depth, trades, live: bookLive, mark: bookMark, loadTimedOut: bookTimedOut, refresh: refreshBook } = useMexcBook(pair?.base ? pair : null, "futures");
  const { pairKey, snapshot } = useChartPair(pair, "futures");
  const { run, busy, orders: pendingOrdersFromCtx } = usePaper();
  const openPositions = positions || [];
  const [lastPrice, setLastPrice] = useState(null);
  const [, setSpikeRev] = useState(0);
  useEffect(() => subscribeMarketSpikes(() => setSpikeRev((n) => n + 1)), []);
  const [bookPick, setBookPick] = useState(null);
  const [orderSheet, setOrderSheet] = useState(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const alertSymbol = pair?.symbol || (pair?.contractBase ? `${pair.contractBase}USDT` : "");
  const alertsCount = useMemo(
    () => loadAlerts().filter((a) => !alertSymbol || a.symbol === alertSymbol).length,
    [alertSymbol, alertsOpen],
  );
  const [tpslOpen, setTpslOpen] = useState(false);
  const [levelConfirm, setLevelConfirm] = useState(null);
  const [dockTab, setDockTab] = useState("positions");
  const { tradeBarBottom, bottomInsetPx } = useTradeChrome();
  const hasLivePrice = Boolean(
    pair?.fromMexc &&
      ((bookMark ?? 0) > 0 || (lastPrice ?? 0) > 0 || (pair?.price ?? 0) > 0),
  );
  const markPxEarly = hasLivePrice ? bookMark ?? lastPrice ?? pair?.price ?? 0 : 0;

  const bestAsk = useMemo(() => {
    const rows = depth?.asks;
    if (!rows?.length) return hasLivePrice ? markPxEarly : 0;
    return Math.min(...rows.map((r) => Number(r.price)).filter((p) => p > 0));
  }, [depth?.asks, markPxEarly, hasLivePrice]);

  const bestBid = useMemo(() => {
    const rows = depth?.bids;
    if (!rows?.length) return hasLivePrice ? markPxEarly : 0;
    return Math.max(...rows.map((r) => Number(r.price)).filter((p) => p > 0));
  }, [depth?.bids, markPxEarly, hasLivePrice]);

  const pairLive = useMemo(() => {
    if (!pair) return pair;
    const px = bookMark ?? lastPrice ?? pair.price;
    if (Math.abs(pair.price - px) / pair.price < 0.0000001) return pair;
    return { ...pair, price: px };
  }, [pair, lastPrice, bookMark]);

  useEffect(() => {
    logPairPriceTick(pairLive);
  }, [pairLive?.key, pairLive?.priceTick, pairLive?.step]);

  const openPos = useMemo(
    () => openPositions.find((p) => p.symbol === pair?.symbol || p.contractBase === pair?.contractBase),
    [openPositions, pair?.symbol, pair?.contractBase],
  );

  const pendingOrders = pendingOrdersFromCtx ?? [];

  const levels = useMemo(() => {
    const out = [];
    if (openPos) {
      const { grossPnl, pnl } = positionPnl(openPos);
      out.push({
        id: "entry",
        price: Number(openPos.entry),
        label: "Вход",
        caption: `${signed(pnl)}`,
        color: "#60A5FA",
        draggable: false,
      });
      if (openPos.liq > 0) {
        out.push({ id: "liq", price: Number(openPos.liq), label: "Liq", color: "#F97316", draggable: false });
      }
      if (openPos.tp) {
        out.push({ id: "tp", price: Number(openPos.tp), label: "TP", color: "#22C55E", draggable: true, kind: "tp" });
      }
      if (openPos.sl) {
        out.push({ id: "sl", price: Number(openPos.sl), label: "SL", color: "#EF4444", draggable: true, kind: "sl" });
      }
    }
    for (const o of pendingOrders) {
      if (o.symbol !== pair?.symbol && o.contractBase !== pair?.contractBase) continue;
      if (!(o.limitPrice > 0)) continue;
      out.push({
        id: `ord-${o.id}`,
        price: Number(o.limitPrice),
        label: `L ${Number(o.qty || 0).toFixed(3)}`,
        color: "#64748B",
        draggable: false,
      });
    }
    return out;
  }, [openPos, pendingOrders, pair?.symbol, pair?.contractBase]);

  const onLastPrice = useCallback((p) => {
    if (p > 0) setLastPrice(p);
  }, []);

  useEffect(() => {
    initTelegram();
  }, []);

  useEffect(() => {
    if (bookMark > 0) setLastPrice(bookMark);
  }, [bookMark]);

  useEffect(() => {
    const px = bookMark ?? lastPrice ?? pair?.price;
    if (pair?.base && px > 0) setLiveMark(pair.base, px);
  }, [pair?.base, bookMark, lastPrice, pair?.price]);

  const handleLevelDragEnd = useCallback(
    (level, newPrice) => {
      if (!level.draggable || !(newPrice > 0)) return;
      setLevelConfirm({ level, newPrice });
    },
    [],
  );

  const commitLevel = async () => {
    if (!levelConfirm || !openPos) return;
    const { level, newPrice } = levelConfirm;
    const tp = level.kind === "tp" ? newPrice : openPos.tp;
    const sl = level.kind === "sl" ? newPrice : openPos.sl;
    const r = await run("updateTpsl", { positionId: openPos.id, tp: tp || null, sl: sl || null });
    setLevelConfirm(null);
    if (r.ok) {
      hapticSuccess();
      notify?.(`${level.label} → ${fmtPrice(newPrice)}`);
    } else notify?.(r.error || "Не удалось изменить уровень");
  };

  const reversePos = async () => {
    if (!openPos) return;
    const r = await run("closeFutures", { positionId: openPos.id, pct: 100 });
    if (!r.ok) return notify?.(r.error);
    await run("openFutures", {
      base: pair.base,
      contractBase: pair.contractBase,
      mult: pair.mult,
      side: openPos.side === "long" ? "short" : "long",
      leverage: openPos.leverage,
      margin: openPos.margin,
    });
    notify?.(`${pair.contractBase} reverse`);
  };

  const sharePos = async ({ position, pnl, roe, mark }) => {
    try {
      const url = await renderPnLCard({
        symbol: position.symbol,
        side: position.side === "long" ? "Long" : "Short",
        leverage: position.leverage,
        roePct: roe,
        entry: fmtPrice(position.entry),
        exit: fmtPrice(mark),
        pnlUsdt: pnl,
      });
      const ok = await sharePnLImage(url);
      if (!ok) notify?.("Сохраните скриншот — шеринг недоступен в этом клиенте");
    } catch {
      notify?.("Не удалось создать карточку");
    }
  };

  const marketPx = hasLivePrice ? bookMark ?? lastPrice ?? pair?.price : 0;
  const markPx = hasLivePrice && pair?.base ? effectiveMarkPrice(pair.base, marketPx) : 0;
  const chartLiveMark = markPx > 0 ? markPx : bookMark;

  const tradeRefPx = useMemo(() => {
    if (bestAsk > 0 && bestBid > 0) return (bestAsk + bestBid) / 2;
    if (bestAsk > 0) return bestAsk;
    if (bookMark > 0) return bookMark;
    if (lastPrice > 0) return lastPrice;
    return 0;
  }, [bestAsk, bestBid, bookMark, lastPrice]);

  const headerLastPx = marketPx;

  if (!pair?.base) {
    return (
      <div className="flex min-h-[240px] items-center justify-center px-4 text-sm text-[var(--mu)]" aria-busy="true">
        Загрузка пары…
      </div>
    );
  }

  const sheets = (
    <>
      <TpSlEditorSheet
        open={tpslOpen && !!openPos}
        onClose={() => setTpslOpen(false)}
        position={openPos}
        markPrice={markPx}
        notify={notify}
        kitUi={kitUi}
      />
      <OrderSheet
        open={!!orderSheet}
        side={orderSheet || "long"}
        onSideChange={setOrderSheet}
        onClose={() => setOrderSheet(null)}
        pair={pairLive}
        notify={notify}
        bookPick={bookPick}
        bestAsk={bestAsk}
        bestBid={bestBid}
        kitUi={kitUi}
      />
      <PriceAlertSheet
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        symbol={pair.symbol}
        markPrice={markPx}
        notify={notify}
      />
      <BottomSheet
        open={!!levelConfirm}
        onClose={() => setLevelConfirm(null)}
        title="Подтверждение"
        zIndex={75}
        footer={
          levelConfirm ? (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="rounded-lg bg-ink py-2.5 text-xs" onClick={() => setLevelConfirm(null)}>
                Отмена
              </button>
              <button
                type="button"
                className={kitUi ? "btn btn-pri sm" : "rounded-lg bg-accent py-2.5 text-xs font-semibold text-[var(--on-ac)]"}
                disabled={busy}
                onClick={commitLevel}
              >
                Подтвердить
              </button>
            </div>
          ) : null
        }
      >
        {levelConfirm ? (
          <p className="text-sm text-white">
            Изменить {levelConfirm.level.label} на {fmtPrice(levelConfirm.newPrice)}?
          </p>
        ) : null}
      </BottomSheet>
    </>
  );

  // Полноэкранный терминал сайта: график | стакан | ордер — как у Bybit
  if (desktop) {
    return (
      <div
        className="flex h-full min-h-0 flex-col overflow-hidden"
        style={{ background: TERMINAL.bg, color: TERMINAL.text }}
      >
        <InstrumentBar
          pair={pair}
          isFutures
          kitUi={kitUi}
          onOpenPicker={onOpenPicker}
          onCyclePair={onCyclePair}
          onAlerts={() => {
            setOrderSheet(null);
            setAlertsOpen(true);
          }}
          lastPrice={headerLastPx}
          tradeRefPx={tradeRefPx}
          pairKey={pair.key}
          markPrice={bookMark ?? pair.markPrice ?? pair.price}
          alertsCount={alertsCount}
        />
        {openPos ? (
          <PositionBanner
            position={openPos}
            kitUi={kitUi}
            onClose={() => run("closeFutures", { positionId: openPos.id, pct: 100 }).then((r) => r.ok && notify?.("Позиция закрыта"))}
            onTpsl={() => setTpslOpen(true)}
            onReverse={reversePos}
            onShare={sharePos}
          />
        ) : null}

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_260px_320px] border-b" style={terminalBorderStyle}>
          <section className="min-h-0 min-w-0 overflow-hidden border-r" style={terminalBorderStyle}>
            <MarketCenter
              pair={pairLive}
              pairKey={pairKey}
              pairSnapshot={snapshot}
              isFutures
              levels={levels}
              onLevelDragEnd={handleLevelDragEnd}
              onLastPrice={onLastPrice}
              liveMark={chartLiveMark}
              depth={depth}
              depthLive={bookLive}
              desktop
              kitUi={kitUi}
            />
          </section>
          <section className="min-h-0 overflow-hidden border-r" style={{ ...terminalBorderStyle, background: TERMINAL.panel }}>
            <MarketBookColumn
              pair={pairLive}
              depth={depth}
              trades={trades}
              live={bookLive}
              notify={notify}
              onPickPrice={(pick) => setBookPick({ ...pick, at: Date.now() })}
              fillHeight
              kitUi={kitUi}
              loadTimedOut={bookTimedOut}
              onRetry={refreshBook}
            />
          </section>
          <section className="min-h-0 overflow-y-auto" style={{ background: TERMINAL.panel }}>
            <FuturesOrderPanel pair={pairLive} notify={notify} bookPick={bookPick} kitUi={kitUi} />
          </section>
        </div>

        <div className="max-h-[28vh] min-h-[140px] shrink-0 overflow-auto border-t" style={terminalBorderStyle}>
          <BottomDock notify={notify} filterSymbol={null} activeTab={dockTab} onTabChange={setDockTab} kitUi={kitUi} />
        </div>
        {sheets}
      </div>
    );
  }

  return (
    <div
      className={`-mx-4 flex flex-col overscroll-contain md:pb-0${termClass}${kitUi ? " term-m" : ""}`}
      style={{
        background: TERMINAL.bg,
        color: TERMINAL.text,
        touchAction: "pan-y",
        paddingBottom: `calc(${bottomInsetPx}px + env(safe-area-inset-bottom))`,
      }}
    >
      <InstrumentBar
        pair={pair}
        isFutures
        kitUi={kitUi}
        minimal
        onOpenPicker={onOpenPicker}
        onCyclePair={onCyclePair}
        onAlerts={() => {
          setOrderSheet(null);
          setAlertsOpen(true);
        }}
        lastPrice={headerLastPx}
        tradeRefPx={tradeRefPx}
        pairKey={pair.key}
        markPrice={bookMark ?? pair.markPrice ?? pair.price}
        alertsCount={alertsCount}
      />
      {openPos && !kitUi ? (
        <PositionBanner
          position={openPos}
          kitUi={kitUi}
          onClose={() => run("closeFutures", { positionId: openPos.id, pct: 100 }).then((r) => r.ok && notify?.("Позиция закрыта"))}
          onTpsl={() => setTpslOpen(true)}
          onReverse={reversePos}
          onShare={sharePos}
        />
      ) : null}

      <section className={kitUi ? "" : "border-b"} style={kitUi ? undefined : { ...terminalBorderStyle, borderBottomWidth: 1 }}>
        <MarketCenter
          pair={pairLive}
          pairKey={pairKey}
          pairSnapshot={snapshot}
          isFutures
          levels={levels}
          onLevelDragEnd={handleLevelDragEnd}
          onLastPrice={onLastPrice}
          liveMark={chartLiveMark}
          depth={depth}
          depthLive={bookLive}
          kitUi={kitUi}
        />
      </section>

      <section
        className="hidden min-h-[220px] grid-cols-12 gap-2 border-b px-2 py-2 md:grid"
        style={{ ...terminalBorderStyle, borderBottomWidth: 1, background: TERMINAL.bg }}
      >
        <div className="col-span-5 flex min-h-[280px] min-w-0 flex-col">
          <MarketBookColumn
            pair={pairLive}
            depth={depth}
            trades={trades}
            live={bookLive}
            notify={notify}
            onPickPrice={(pick) => setBookPick({ ...pick, at: Date.now() })}
            kitUi={kitUi}
            loadTimedOut={bookTimedOut}
            onRetry={refreshBook}
          />
        </div>
        <div className="col-span-7 min-w-0">
          <FuturesOrderPanel pair={pairLive} notify={notify} bookPick={bookPick} kitUi={kitUi} />
        </div>
      </section>

      <section className={`grid min-h-[220px] grid-cols-12 gap-2 md:hidden ${kitUi ? "mc-book" : "border-b px-2 py-2"}`} style={kitUi ? undefined : { borderBottomWidth: 1 }}>
        <div className="col-span-12">
          <MarketBookColumn
            pair={pairLive}
            depth={depth}
            trades={trades}
            live={bookLive}
            notify={notify}
            onPickPrice={(pick) => setBookPick({ ...pick, at: Date.now() })}
            kitUi={kitUi}
            loadTimedOut={bookTimedOut}
            onRetry={refreshBook}
          />
        </div>
      </section>

      <BottomDock notify={notify} filterSymbol={null} activeTab={dockTab} onTabChange={setDockTab} kitUi={kitUi} />

      <StickyTradeBar
        bestAsk={bestAsk}
        bestBid={bestBid}
        step={pairPriceTick(pair)}
        bottomOffset={tradeBarBottom}
        hidden={!!orderSheet}
        openPosition={openPos}
        onOpenPositions={() => setDockTab("positions")}
        kitUi={kitUi}
        priceReady={hasLivePrice}
        onLong={() => {
          setAlertsOpen(false);
          setOrderSheet("long");
        }}
        onShort={() => {
          setAlertsOpen(false);
          setOrderSheet("short");
        }}
      />
      {sheets}
    </div>
  );
}
