const SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "TONUSDT"];

function round2(value) {
  return Math.round(value * 100) / 100;
}

/** Обычно 5–15%. Иногда, примерно в 1 случае из 8, 30–50%. */
export function dayTargetPct() {
  if (Math.random() < 0.125) return round2(30 + Math.random() * 20);
  return round2(5 + Math.random() * 10);
}

export function riskPlan(balance) {
  const base = Math.max(0, Number(balance) || 0);
  const riskPct = 1;
  const stopPct = 0.8;
  const dailyLimitPct = 6;
  const maxPositions = 3;
  const position = stopPct > 0 ? round2(base * (riskPct / 100) / (stopPct / 100)) : 0;
  return {
    riskPct,
    stopPct,
    dailyLimitPct,
    maxPositions,
    position,
    free: round2(Math.max(0, base - position)),
  };
}

function makeTrade(pnl, index) {
  return {
    id: `${Date.now()}-${index}`,
    symbol: SYMBOLS[index % SYMBOLS.length],
    side: Math.random() < 0.5 ? "LONG" : "SHORT",
    leverage: [5, 10, 20][index % 3],
    pnl: round2(pnl),
    closedAt: Date.now() - (20 - index) * 60000,
  };
}

export function planDay(balance) {
  const base = Math.max(0, Number(balance) || 0);
  const targetPct = dayTargetPct();
  const target = round2(base * targetPct / 100);
  const count = 12 + Math.floor(Math.random() * 7);
  const trades = [];
  let sum = 0;
  for (let i = 0; i < count - 1; i += 1) {
    const magnitude = Math.max(base * 0.004, Math.abs(target) * (0.08 + Math.random() * 0.2));
    const sign = Math.random() < 0.64 ? 1 : -1;
    const pnl = round2(sign * magnitude);
    trades.push(makeTrade(pnl, i));
    sum += pnl;
  }
  trades.push(makeTrade(round2(target - sum), count - 1));
  return { targetPct, target, trades };
}

export function sessionStats(trades, balance) {
  const list = trades || [];
  const wins = list.filter((trade) => trade.pnl >= 0);
  const losses = list.filter((trade) => trade.pnl < 0);
  const pnl = round2(list.reduce((sum, trade) => sum + trade.pnl, 0));
  const winSum = wins.reduce((sum, trade) => sum + trade.pnl, 0);
  const lossSum = Math.abs(losses.reduce((sum, trade) => sum + trade.pnl, 0));
  let peak = 0;
  let equity = 0;
  let drawdown = 0;
  list.forEach((trade) => {
    equity += trade.pnl;
    peak = Math.max(peak, equity);
    drawdown = Math.max(drawdown, peak - equity);
  });
  return {
    pnl,
    pct: balance ? round2((pnl / balance) * 100) : 0,
    count: list.length,
    wins: wins.length,
    losses: losses.length,
    winrate: list.length ? Math.round((wins.length / list.length) * 100) : null,
    avgWin: wins.length ? round2(winSum / wins.length) : 0,
    avgLoss: losses.length ? round2(lossSum / losses.length) : 0,
    factor: lossSum ? round2(winSum / lossSum) : null,
    drawdownPct: balance ? round2((drawdown / balance) * 100) : 0,
    avgTrade: list.length ? round2(pnl / list.length) : 0,
  };
}
