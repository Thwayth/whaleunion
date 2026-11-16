import { clearSession, loadSession, replaySession } from "./simSession";

export const BOT_STATUS = {
  running: { chip: "● РАБОТАЕТ", chipClass: "up" },
  waiting: { chip: "● ОЖИДАНИЕ", chipClass: "gold" },
  stopped: { chip: "● ОСТАНОВЛЕН", chipClass: "line" },
  no_funds: { chip: "● НЕТ СРЕДСТВ", chipClass: "dn" },
  error: { chip: "● ОШИБКА", chipClass: "dn" },
};

const MIN_BOT_USDT = 5;

export function hydrateBotSession() {
  const s = loadSession();
  if (!s?.position) return null;
  if (!s.position.serverStarted) {
    clearSession();
    return null;
  }
  return s;
}

export function resolveBotStatus({
  balance = 0,
  session = null,
  serverActive = null,
  actionError = "",
  now = Date.now(),
  minBalance = MIN_BOT_USDT,
}) {
  const bal = Number(balance) || 0;
  const view = session ? replaySession(session, now) : { running: false, left: 0 };
  if (actionError) {
    return { key: "error", running: false, left: 0, message: actionError };
  }
  if (bal < minBalance) {
    return { key: "no_funds", running: false, left: 0 };
  }
  if (view.running) {
    return { key: "running", running: true, left: view.left };
  }
  if (serverActive) {
    return { key: "waiting", running: false, left: 0, serverActive };
  }
  return { key: "stopped", running: false, left: 0 };
}

export function statusMeta(key) {
  return BOT_STATUS[key] || BOT_STATUS.stopped;
}