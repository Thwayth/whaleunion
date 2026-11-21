import { useCallback, useEffect, useMemo, useState } from "react";
import { KitTradeRow } from "../components/kit/trades";
import ListingInfoSheet from "../components/ListingInfoSheet";
import Skeleton from "../components/Skeleton";
import { TabGuide } from "../components/Onboarding";
import { usePaper } from "../paper/PaperContext";
import { PaperStatusNotice } from "../paper/ui";
import { AssetIcon } from "../paper/ui";
import { checkServerAdmin } from "../lib/admin";
import { startBotSession, finishBotSession, fetchBotHistory } from "../lib/botApi";
import { closedTradesFromHistory, realizedFromHistory } from "../lib/tradeHistory";
import {
  BALANCE_PERIOD_KEYS,
  changeForPeriod,
  equityCurveFromTrades,
  mergeHistoryPoints,
  periodLabel,
} from "../lib/balancePeriod";
import { useBalanceHistory } from "../hooks/useBalanceHistory";
import { useBotStatus, useBotStatusRetain } from "../context/BotStatusContext";
import { useUserSettings } from "../context/UserSettingsContext";
import { stashShareTrade } from "./ShareScreen";
import BalanceSparkChart from "../components/kit/BalanceSparkChart";
import BotStatus from "../components/kit/BotStatus";
import { getAuthHeader } from "../lib/auth";
import { getTelegramUser, haptic, openTelegramLink } from "../lib/telegram";
import { useConnections } from "../state/connection";
import { money, pct, signed, duration, tradesCount } from "../lib/format";
import { formatUsd, listingRate, listingStep } from "../lib/listingRate";
import { useMexcMarkets } from "../hooks/useMexcMarkets";
import WhaleMark from "../components/brand/WhaleMark";
import Sparkline from "../components/kit/Sparkline";
import { KitSeg } from "../components/kit/layout";
import { useSparkline } from "../hooks/useSparkline";
import { useNotifications } from "../lib/notifications";

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || "WhaleUniobot";

function useSessionTimer() {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => setSec(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return sec;
}

const TRADE_FILTERS = [
  { id: "all", label: "Все" },
  { id: "win", label: "Прибыль" },
  { id: "loss", label: "Убыток" },
];

const MARKET_TABS = [
  { id: "gainers", label: "Рост" },
  { id: "losers", label: "Падение" },
  { id: "volume", label: "Объём" },
  { id: "meme", label: "Мем" },
];
const MIN_QUOTE_VOLUME = 1_000_000;

function pickMarketRows(futures, tab) {
  const major = futures?.major ?? [];
  const meme = futures?.meme ?? [];
  const liquid = major.filter((r) => Number(r.quoteVolume) >= MIN_QUOTE_VOLUME);
  const ch = (r) => Number(r.change ?? r.change24h) || 0;
  const vol = (r) => Number(r.quoteVolume) || 0;
  if (tab === "gainers") return [...liquid].sort((a, b) => ch(b) - ch(a)).slice(0, 4);
  if (tab === "losers") return [...liquid].sort((a, b) => ch(a) - ch(b)).slice(0, 4);
  if (tab === "meme") return [...meme].filter((r) => vol(r) >= MIN_QUOTE_VOLUME).sort((a, b) => vol(b) - vol(a)).slice(0, 4);
  return [...liquid].sort((a, b) => vol(b) - vol(a)).slice(0, 4);
}

function MarketRow({ row, onOpen }) {
  const sym = row.symbol?.replace(/USDT$/i, "") || row.base || "—";
  const ch = Number(row.change ?? row.change24h) || 0;
  const up = ch >= 0;
  const spark = useSparkline(row);
  return (
    <button type="button" className="li plain" style={{ width: "100%", border: 0, background: "transparent", textAlign: "left", gap: 10 }} onClick={onOpen}>
      <span className="coin" style={{ width: 36, height: 36 }}>
        <AssetIcon symbol={sym} size={36} />
      </span>
      <div className="grow">
        <div className="b t15 ellipsis">{sym}/USDT</div>
        <div className="lbl t12 ellipsis">Фьючерсы · до {row.maxLeverage || 50}×</div>
      </div>
      <Sparkline points={spark} up={up} width={48} />
      <div className="r num" style={{ minWidth: 62, flex: "none" }}>
        <div className="b">{priceStr(row.price)}</div>
        <div className={`t12 b ${up ? "up" : "dn"}`}>{pct(ch)}</div>
      </div>
    </button>
  );
}

function priceStr(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("ru-RU", { maximumFractionDigits: n < 1 ? 4 : 2 });
}

export default function HomeScreen({ notify, openScreen, goTab, openGuide }) {
  const { hideBalance, setHideBalance, settings } = useUserSettings();
  useBotStatusRetain();
  const paper = usePaper();
  const { exchange } = useConnections();
  const user = getTelegramUser();
  const { futures } = useMexcMarkets();
  const [rate, setRate] = useState(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [tradeFilter, setTradeFilter] = useState("all");
  const [marketTab, setMarketTab] = useState("gainers");
  const { unread } = useNotifications();
  const sessionSec = useSessionTimer();
  const today = new Date().toDateString();
  const [botSessions, setBotSessions] = useState([]);
  const [balancePeriod, setBalancePeriod] = useState(() => {
    try {
      return localStorage.getItem("homePeriod") || "24h";
    } catch {
      return "24h";
    }
  });
  const [serverAdmin, setServerAdmin] = useState(false);

  const chartReady = paper.status === "ready";
  const {
    points: snapshotPoints,
    loading: historyLoading,
    fetching: historyFetching,
    error: historyError,
    retry: historyRetry,
  } = useBalanceHistory(balancePeriod, chartReady);

  useEffect(() => {
    if (!chartReady) return;
    fetchBotHistory().then(setBotSessions).catch(() => setBotSessions([]));
  }, [chartReady, paper.history?.[0]?.id]);

  useEffect(() => {
    checkServerAdmin().then(setServerAdmin).catch(() => setServerAdmin(false));
  }, []);

  const usdtBalance = Number(paper.holdings?.USDT) || 0;
  const bot = useBotStatus(usdtBalance);
  const realizedPnl = realizedFromHistory(paper.history, botSessions);
  const { value: changePeriodValue, pct: changePct } = changeForPeriod(
    paper.history,
    botSessions,
    balancePeriod,
    paper.now,
    usdtBalance,
  );
  const unrealized = Number(paper.unrealized) || 0;

  const trades = closedTradesFromHistory(paper.history, 300);
  const tradesToday = (paper.history || []).filter((h) => h.type === "fut_close" && new Date(h.timestamp).toDateString() === today).length;
  const openPositions = paper.positions.length;

  const filteredTrades = useMemo(() => {
    if (tradeFilter === "win") return trades.filter((t) => Number(t.pnl) > 0);
    if (tradeFilter === "loss") return trades.filter((t) => Number(t.pnl) < 0);
    return trades;
  }, [trades, tradeFilter]);
  const visibleTrades = filteredTrades.slice(0, 3);

  const step = listingStep(usdtBalance);
  const monthRate = rate != null ? rate : listingRate(usdtBalance);
  const barWidth = `${Math.min(100, Math.max(0, step.progress * 100))}%`;

  const tradeCurve = useMemo(
    () => equityCurveFromTrades(paper.history, botSessions, usdtBalance, balancePeriod, paper.now),
    [paper.history, botSessions, usdtBalance, balancePeriod, paper.now],
  );
  const spark = useMemo(() => {
    const snap = snapshotPoints.map((p) => ({ t: p.t, balance: p.balance }));
    return mergeHistoryPoints(snap, tradeCurve).points;
  }, [snapshotPoints, tradeCurve]);
  const hasPeriodHistory = snapshotPoints.length >= 2;

  const botWins = botSessions.filter((s) => Number(s.pnl) > 0).length;
  const botPnlSum = botSessions.reduce((a, s) => a + (Number(s.pnl) || 0), 0);

  const marketRows = useMemo(() => pickMarketRows(futures, marketTab), [futures, marketTab]);

  useEffect(() => {
    const authorization = getAuthHeader();
    if (!authorization) {
      setRate(null);
      return;
    }
    fetch(`${(import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "")}/api/me/override`, {
      headers: { Authorization: authorization },
    })
      .then((res) => res.json())
      .then((data) => setRate(data.listingRate ?? null))
      .catch(() => setRate(null));
  }, [paper.now]);

  const startBot = async (margin, sessionId) => {
    const m = Number(margin) || 0;
    if (m <= 0 || !sessionId) throw new Error("Неверные параметры сетапа");
    const data = await startBotSession(sessionId, m);
    if (data?.state) {
      paper.syncFromServer(data);
    } else {
      paper.refresh().catch(() => {});
    }
    if (!data?.result?.idempotent) {
      notify(`Маржа ${m.toFixed(2)} USDT зарезервирована`);
    }
    return data;
  };

  const finishBot = async (sessionId, pnl, margin, meta = {}) => {
    const m = Number(margin) || 0;
    if (!sessionId || m <= 0) return;
    let data;
    try {
      data = await finishBotSession({
        sessionId,
        margin: m,
        pnl: Number(pnl) || 0,
        symbol: meta.symbol,
        side: meta.side,
        leverage: meta.leverage,
        trades: meta.trades,
      });
    } catch (e) {
      if (e?.status === 409) return;
      throw e;
    }
    if (data?.state) paper.syncFromServer(data);
    else paper.refresh().catch(() => {});
    fetchBotHistory().then(setBotSessions).catch(() => setBotSessions([]));
    const capped = Number(data?.result?.pnl ?? 0);
    const sign = capped >= 0 ? "+" : "";
    notify(`Сессия завершена: ${sign}${capped.toFixed(2)} USDT`);
  };

  const openSupport = () => {
    const url = `https://t.me/${BOT_USERNAME}?start=support`;
    const tg = window.Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url);
    else openTelegramLink(url);
    setTimeout(() => tg?.close?.(), 300);
  };

  const [whole, cents] = formatUsd(usdtBalance).split(",");
  const changeUp = changePeriodValue >= 0;
  const openBot = () => {
    haptic("light");
    openScreen("bot");
  };

  const shareTrade = useCallback((t) => {
    haptic("light");
    stashShareTrade(t);
    openScreen("share");
  }, [openScreen]);

  const { syncLocalSession, refreshServer, session: botSession } = bot;
  const picked = botSession?.position;
  useEffect(() => {
    syncLocalSession();
    refreshServer();
  }, [syncLocalSession, refreshServer]);

  const initial = ((user?.first_name || "W").charAt(0) + (user?.last_name || "").charAt(0)).toUpperCase();
  const [homeCascade, setHomeCascade] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("wu-home-cascade")) {
        sessionStorage.removeItem("wu-home-cascade");
        setHomeCascade(true);
      }
    } catch {
      /* */
    }
  }, []);

  return (
    <>
      <div className={`screen -mx-4${homeCascade ? " home-cascade-in" : ""}`}>
        <header className="row">
          <WhaleMark size={40} />
          <div className="grow">
            <div className="h t18">WhaleUnion</div>
            <div className="lbl t11" style={{ letterSpacing: ".08em", textTransform: "uppercase" }}>
              Institutional exchange
            </div>
          </div>
          <button
            type="button"
            className="ib"
            aria-label={unread ? `Уведомления: ${unread} новых` : "Уведомления"}
            onClick={() => {
              haptic("light");
              openScreen("notifications");
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5h4" />
            </svg>
            {unread ? <span className="dot" /> : null}
          </button>
          <button type="button" className="plain" aria-label="Профиль" onClick={() => openScreen("profile")}>
            {user?.photo_url ? (
              <img src={user.photo_url} alt="" className="avatar" style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover" }} />
            ) : (
              <span className="avatar" style={{ width: 40, height: 40 }}>{initial}</span>
            )}
          </button>
        </header>

        <PaperStatusNotice status={paper.status} message={paper.statusMessage} onRetry={paper.refresh} />

        {paper.status === "loading" ? (
          <Skeleton />
        ) : paper.status === "ready" ? (
          <>
            <section className="card hl col gap12" data-cascade="0" aria-label="Баланс" style={{ borderRadius: "calc(var(--r) + 4px)", padding: 18 }}>
              <div className="between">
                <span className="lbl t13">Общий баланс</span>
                <button
                  type="button"
                  className="ib bare"
                  aria-label={hideBalance ? "Показать баланс" : "Скрыть баланс"}
                  style={{ width: 32, height: 32 }}
                  onClick={() => setHideBalance((v) => !v)}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {hideBalance ? (
                      <path d="M2 12s3.5-7 10-7 10 7 10 7M2 12s3.5 7 10 7 10-7 10-7M9 12a3 3 0 0 0 6 0" />
                    ) : (
                      <>
                        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
              </div>
              {hideBalance ? (
                <div className="h num t28 mu">••••••</div>
              ) : (
                <div className="h num row" style={{ alignItems: "baseline", gap: 6 }}>
                  <span style={{ fontSize: 38, letterSpacing: "-.03em" }}>{whole}</span>
                  <span className="mu" style={{ fontSize: 24 }}>
                    ,{cents || "00"}
                  </span>
                  <span className="mu t13" style={{ marginLeft: 4 }}>
                    USDT
                  </span>
                </div>
              )}
              <div className="row gap8">
                {historyLoading && !hasPeriodHistory ? (
                  <span className="sk" style={{ height: 24, width: 160, borderRadius: 8 }} />
                ) : hasPeriodHistory ? (
                  <span
                    className={`chip num ${changeUp ? "up" : "dn"}`}
                    style={{ fontSize: 12, opacity: historyFetching ? 0.55 : 1 }}
                  >
                    {changeUp ? "▲" : "▼"} {signed(changePeriodValue)} USDT · {pct(changePct)}
                  </span>
                ) : null}
                <span className="lbl">
                  за{"\u00A0"}
                  {balancePeriod === "all" ? "всё\u00A0время" : periodLabel(balancePeriod)}
                </span>
              </div>
              {historyError ? (
                <div className="col gap8" style={{ margin: "2px -4px 0" }}>
                  <p className="lbl t12">Не удалось загрузить график</p>
                  <button type="button" className="btn btn-sec sm" onClick={historyRetry}>
                    Повторить
                  </button>
                </div>
              ) : (
                <div style={{ margin: "2px -4px 0", opacity: historyFetching && hasPeriodHistory ? 0.55 : 1 }}>
                  {historyLoading && !hasPeriodHistory ? (
                    <div className="sk" style={{ height: 64, borderRadius: 12 }} />
                  ) : hasPeriodHistory ? (
                    <BalanceSparkChart points={spark} periodKey={balancePeriod} />
                  ) : (
                    <p className="lbl t12" style={{ padding: "20px 0", textAlign: "center" }}>
                      Пока нет данных за период
                    </p>
                  )}
                </div>
              )}
              <div className="pills" style={{ flexWrap: "nowrap" }}>
                {BALANCE_PERIOD_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`pill${balancePeriod === key ? " on" : ""}`}
                    style={{ flex: 1 }}
                    onClick={() => {
                      haptic("light");
                      setBalancePeriod(key);
                      try {
                        localStorage.setItem("homePeriod", key);
                      } catch {
                        /* ignore */
                      }
                    }}
                  >
                    {periodLabel(key)}
                  </button>
                ))}
              </div>
              <div className="g4" style={{ gap: 8, marginTop: 2 }}>
                <button type="button" className="act pri plain" onClick={() => openScreen("usdt")}>
                  <span>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </span>
                  Пополнить
                </button>
                <button type="button" className="act plain" onClick={() => goTab("usdt")}>
                  <span>
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 19V5M5 12l7-7 7 7" />
                    </svg>
                  </span>
                  Вывести
                </button>
                <button type="button" className="act plain" onClick={() => goTab("trade")}>
                  <span>
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 8h14m0 0-3.5-3.5M18 8l-3.5 3.5M20 16H6m0 0 3.5-3.5M6 16l3.5 3.5" />
                    </svg>
                  </span>
                  Конверт.
                </button>
                <button type="button" className="act plain" onClick={() => openScreen("history")}>
                  <span>
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                      <path d="M3 3v5h5M12 7v5l3 2" />
                    </svg>
                  </span>
                  История
                </button>
              </div>
            </section>

            <button type="button" className="card col gap10 plain" data-cascade="1" style={{ textAlign: "left" }} aria-label="Условия начисления" onClick={() => setInfoOpen(true)}>
              <div className="row gap10">
                <span className="tile-ic" style={{ width: 36, height: 36 }}>
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z" />
                  </svg>
                </span>
                <div className="grow">
                  <div className="b t15">
                    Начисление {String(monthRate).replace(".", ",")}% в месяц
                  </div>
                  <div className="lbl">
                    {rate != null
                      ? "Скрытый листинг · WhaleList в Активах"
                      : `До ${String(step.nextRate).replace(".", ",")}% осталось пополнить ${formatUsd(step.left)} $`}
                  </div>
                </div>
                <span className="ac b t13">Подробнее</span>
              </div>
              <div className="bar">
                <i style={{ width: barWidth }} />
              </div>
              <div className="between num t11 mu b">
                <span>
                  {formatUsd(step.from)}{"\u00a0$"} · {listingRate(step.from || 500)}%
                </span>
                <span style={{ color: "var(--tx)" }}>{formatUsd(usdtBalance)}{"\u00a0$"}</span>
                <span>
                  {formatUsd(step.to)}{"\u00a0$"} · {step.nextRate}%
                </span>
              </div>
            </button>

            <div className="g2" data-cascade="2">
              <div className="card tight">
                <div className="lbl">Нереализ. PnL</div>
                <div className={`num h t20${unrealized >= 0 ? " up" : unrealized < 0 ? " dn" : ""}`} style={{ marginTop: 6 }}>
                  {signed(unrealized)} <span className="t12 mu">USDT</span>
                </div>
              </div>
              <div className="card tight">
                <div className="lbl">Реализ. PnL</div>
                <div className={`num h t20 ${realizedPnl >= 0 ? "up" : "dn"}`} style={{ marginTop: 6 }}>
                  {signed(realizedPnl)} <span className="t12 mu">USDT</span>
                </div>
              </div>
            </div>

            <div className="card g3 vdiv" style={{ padding: "14px 4px", gap: 0 }}>
              <div style={{ padding: "0 12px" }}>
                <div className="num h t20">{openPositions}</div>
                <div className="lbl" style={{ marginTop: 4 }}>
                  Открытые позиции
                </div>
              </div>
              <div style={{ padding: "0 12px" }}>
                <div className="num h t20">{tradesToday}</div>
                <div className="lbl" style={{ marginTop: 4 }}>
                  Сделок сегодня
                </div>
              </div>
              <div style={{ padding: "0 12px" }}>
                <div className="num h t20">{duration(sessionSec)}</div>
                <div className="lbl" style={{ marginTop: 4 }}>
                  Время сессии
                </div>
              </div>
            </div>

            <section className="card hl col gap12" data-cascade="3" aria-label="Торговый бот">
              <div className="row">
                <span className="tile-ic" style={{ width: 44, height: 44 }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="4" y="8" width="16" height="12" rx="3" />
                    <path d="M12 4v4M9 13v1M15 13v1M9 17h6" />
                    <circle cx="12" cy="3.5" r="1" />
                  </svg>
                </span>
                <div className="grow">
                  <div className="b t16">Торговый бот</div>
                  <div className="lbl">
                    {bot.running && picked
                      ? `${picked.symbol} ${String(picked.side || "").toUpperCase()} ${picked.leverage}×`
                      : "Автосделки по вашему балансу"}
                  </div>
                </div>
                <BotStatus
                  variant="chip"
                  statusKey={bot.key}
                  meta={bot.meta}
                  running={bot.running}
                  left={bot.left}
                  loading={bot.statusLoading}
                />
              </div>
              <div className="g3 num" style={{ gap: 8 }}>
                <div>
                  <div className="lbl t11">Доступно</div>
                  <div className="b t13 num" style={{ marginTop: 2 }}>
                    {money(usdtBalance)}
                  </div>
                </div>
                <div>
                  <div className="lbl t11">Сессий</div>
                  <div className="b t13 num" style={{ marginTop: 2 }}>
                    {botSessions.length} · {botWins} в плюс
                  </div>
                </div>
                <div>
                  <div className="lbl t11">Итог</div>
                  <div className={`b t13 num ${botPnlSum >= 0 ? "up" : "dn"}`} style={{ marginTop: 2 }}>
                    {signed(botPnlSum)}
                  </div>
                </div>
              </div>
              <BotStatus
                variant="actions"
                statusKey={bot.key}
                loading={bot.statusLoading}
                onOpenBot={openBot}
                onAutoStart={openBot}
                onDeposit={() => openScreen("usdt")}
              />
            </section>

            {marketRows.length > 0 ? (
              <section className="col gap10" data-cascade="4" aria-label="Рынок">
                <div className="sec-title">
                  <span className="live">Рынок · вживую</span>
                  <button type="button" className="link-ac t13" onClick={() => goTab("trade")}>
                    Все
                  </button>
                </div>
                <KitSeg value={marketTab} onChange={setMarketTab} options={MARKET_TABS} sm />
                <div className="card flush divide">
                  {marketRows.map((row) => (
                    <MarketRow key={row.key || row.symbol} row={row} onOpen={() => goTab("trade")} />
                  ))}
                </div>
              </section>
            ) : null}

            <div className="g2">
              <button type="button" className="card col gap10 plain" style={{ padding: 14, minHeight: 104, textAlign: "left" }} onClick={() => openScreen("referral")}>
                <span className="tile-ic neutral" style={{ width: 36, height: 36, color: "var(--ac)" }}>
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3.5" y="8" width="17" height="4" rx="1" />
                    <path d="M5 12v8h14v-8M12 8v12M12 8c-1.5-3-5-3.5-5-1.2C7 8 9.5 8 12 8zm0 0c1.5-3 5-3.5 5-1.2C17 8 14.5 8 12 8z" />
                  </svg>
                </span>
                <span>
                  <span className="b t15" style={{ display: "block" }}>
                    Рефералы
                  </span>
                  <span className="lbl">20 USDT за друга</span>
                </span>
              </button>
              <button type="button" className="card col gap10 plain" style={{ padding: 14, minHeight: 104, textAlign: "left" }} onClick={() => openScreen("strategies")}>
                <span className="tile-ic neutral" style={{ width: 36, height: 36, color: "var(--ac)" }}>
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 17l5-5 4 3 8-8" />
                    <path d="M15 7h5v5" />
                  </svg>
                </span>
                <span>
                  <span className="b t15" style={{ display: "block" }}>
                    Стратегии
                  </span>
                  <span className="lbl">Инструкции и сетапы</span>
                </span>
              </button>
              <button type="button" className="card col gap10 plain" style={{ padding: 14, minHeight: 104, textAlign: "left" }} onClick={openSupport}>
                <span className="tile-ic neutral" style={{ width: 36, height: 36, color: "var(--ac)" }}>
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 5h16v11H9l-5 4z" />
                  </svg>
                </span>
                <span>
                  <span className="b t15" style={{ display: "block" }}>
                    Поддержка
                  </span>
                  <span className="lbl">Ответим в чате</span>
                </span>
              </button>
              {openGuide ? (
                <button type="button" className="card col gap10 plain" style={{ padding: 14, minHeight: 104, textAlign: "left" }} onClick={() => { haptic("light"); openGuide(); }}>
                  <span className="tile-ic neutral" style={{ width: 36, height: 36, color: "var(--ac)" }}>
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                    </svg>
                  </span>
                  <span>
                    <span className="b t15" style={{ display: "block" }}>
                      Гид
                    </span>
                    <span className="lbl">Как пользоваться</span>
                  </span>
                </button>
              ) : (
                <button type="button" className="card col gap10 plain" style={{ padding: 14, minHeight: 104, textAlign: "left" }} onClick={() => setInfoOpen(true)}>
                  <span className="tile-ic neutral" style={{ width: 36, height: 36, color: "var(--ac)" }}>
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 11v5M12 8h.01" />
                    </svg>
                  </span>
                  <span>
                    <span className="b t15" style={{ display: "block" }}>
                      Условия начисления
                    </span>
                    <span className="lbl">Пороги депозита</span>
                  </span>
                </button>
              )}
            </div>

            <section className="col gap10" aria-label="Последние сделки">
              <div className="sec-title">
                <h2>Последние сделки</h2>
                <span className="lbl">{tradesCount(trades.length)}</span>
              </div>
              <div className="seg sm" role="tablist">
                {TRADE_FILTERS.map((f) => (
                  <button key={f.id} type="button" role="tab" aria-selected={tradeFilter === f.id} className={tradeFilter === f.id ? "on" : ""} onClick={() => setTradeFilter(f.id)}>
                    {f.label}
                  </button>
                ))}
              </div>
              {visibleTrades.length ? (
                <div className="col gap8">
                  {visibleTrades.map((t, i) => (
                    <KitTradeRow key={t.id || i} t={t} onShare={shareTrade} />
                  ))}
                </div>
              ) : (
                <div className="lbl" style={{ textAlign: "center", padding: "24px 0" }}>
                  Закрытых сделок пока нет
                </div>
              )}
              {trades.length > 0 ? (
                <button type="button" className="btn btn-ghost plain" style={{ fontWeight: 700 }} onClick={() => openScreen("history")}>
                  Все сделки · {trades.length}
                </button>
              ) : null}
            </section>

            {exchange ? (
              <p className="lbl t11">
                {exchange.name}
                {exchange.testnet ? " testnet" : ""} · ключ ожидает проверки
              </p>
            ) : null}
          </>
        ) : null}

        {serverAdmin ? (
          <button type="button" className="btn btn-sec btn-block plain" onClick={() => openScreen("admin")}>
            Админ
          </button>
        ) : null}
      </div>

      <ListingInfoSheet open={infoOpen} onClose={() => setInfoOpen(false)} rate={rate} />
    </>
  );
}