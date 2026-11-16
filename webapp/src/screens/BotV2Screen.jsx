import BotScreen from "../components/BotScreen";
import { KitScreen } from "../components/kit/layout";
import { startBotSession, finishBotSession } from "../lib/botApi";
import { usePaper } from "../paper/PaperContext";

export default function BotV2Screen({ onBack, notify, openScreen }) {
  const paper = usePaper();
  const balance = Number(paper.holdings?.USDT) || 0;

  async function startBot(margin, sessionId) {
    const m = Number(margin) || 0;
    if (m <= 0 || !sessionId) throw new Error("Неверные параметры сетапа");
    const data = await startBotSession(sessionId, m);
    if (data?.state) paper.syncFromServer(data);
    else paper.refresh().catch(() => {});
    if (!data?.result?.idempotent) notify?.(`Маржа ${m.toFixed(2)} USDT зарезервирована`);
    return data;
  }

  async function finishBot(sessionId, pnl, margin, meta = {}) {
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
    const capped = Number(data?.result?.pnl ?? 0);
    const sign = capped >= 0 ? "+" : "";
    notify?.(`Сессия завершена: ${sign}${capped.toFixed(2)} USDT`);
  }

  return (
    <KitScreen className="col gap12">
      <header className="between">
        <button type="button" className="ib" aria-label="Назад" onClick={onBack}>←</button>
        <span className="h t18">Торговый бот</span>
        <span style={{ width: 40 }} />
      </header>
      <BotScreen
        kitUi
        balance={balance}
        onClose={onBack}
        onStart={(margin, sessionId) => startBot(margin, sessionId)}
        onFinish={(sessionId, pnl, margin, meta) => finishBot(sessionId, pnl, margin, meta)}
        onDeposit={() => openScreen("usdt")}
      />
    </KitScreen>
  );
}