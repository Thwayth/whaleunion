// Paper-счёт WhaleUnion — клиент Core API.
// Источник правды — сервер (Postgres ledger). Фронтенд не хранит и не меняет балансы сам:
// он только отправляет намерение (что сделать) и показывает состояние, которое вернул сервер.
//
// Интерфейс контекста прежний (holdings, positions, history, total, run(op, input)…),
// поэтому экраны не меняются.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getInitData } from "../lib/telegram";
import { loadHoldingsOverride } from "../lib/admin";
import { portfolioValue } from "./services";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const TICK_MS = 2000;
const POLL_OPEN_MS = 4000; // пока есть открытые позиции — подтягиваем состояние (автозакрытие TP/SL)
const POLL_IDLE_MS = 5000;

// Поля, которые сервер присылает строками (деньги) — для отображения переводим в числа
const NUMERIC = new Set([
  "amount", "fromAmount", "toAmount", "rate", "fee", "price", "total", "margin", "entry", "exit",
  "qty", "pnl", "liq", "tp", "sl", "openFee", "contractSize", "available", "locked",
]);

function toNumbers(v) {
  if (Array.isArray(v)) return v.map(toNumbers);
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = NUMERIC.has(k) && x != null && typeof x !== "object" ? Number(x) : toNumbers(x);
    return out;
  }
  return v;
}

/** Число → строка без экспоненты (деньги уходят на сервер строками). */
function plain(n, maxDecimals = 8) {
  if (n == null || n === "") return null;
  return Number(n).toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: maxDecimals });
}

/** Ответ сервера → состояние для UI (тот же формат, что был у локального paper-слоя). */
const SEED = { USDT: 10000, USDC: 2500, BTC: 0.15, ETH: 1.8, SOL: 25, BNB: 3 };

function withoutSeed(holdings) {
  const next = { ...holdings };
  for (const [asset, amount] of Object.entries(SEED)) {
    if (next[asset] != null) next[asset] = Math.max(0, Number(next[asset]) - amount);
    if (!next[asset]) delete next[asset];
  }
  return next;
}

function adaptState(s) {
  const st = toNumbers(s);
  const holdings = {};
  for (const [asset, b] of Object.entries(st.balances ?? {})) holdings[asset] = b.available ?? 0;
  const positions = (st.positions ?? []).map((p) => ({
    id: p.id,
    instrument: p.instrument,
    base: p.base,
    mult: p.contractSize ?? 1,
    contractBase: p.instrument.replace(/-USDT-PERP$/, ""),
    symbol: p.instrument.replace(/-PERP$/, "").replace("-", ""),
    side: p.side,
    leverage: Number(p.leverage),
    margin: p.margin,
    qty: p.qty,
    entry: p.entry,
    liq: p.liq,
    tp: p.tp ?? null,
    sl: p.sl ?? null,
    openFee: p.openFee,
    openedAt: p.openedAt,
  }));
  const history = (st.history ?? []).map((h) => ({
    ...h,
    symbol: h.symbol ? String(h.symbol).replace(/-PERP$/, "").replace("-", "") : h.symbol,
    leverage: h.leverage != null ? Number(h.leverage) : h.leverage,
  }));
  return { holdings: withoutSeed(holdings), positions, history };
}

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function api(path, { method = "GET", body, idempotencyKey } = {}) {
  const initData = getInitData();
  if (!initData) throw new ApiError("Откройте WhaleUnion в Telegram, чтобы пользоваться Paper-счётом", 401);
  const headers = { Authorization: `tma ${initData}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  // Сетевые сбои повторяем с ТЕМ ЖЕ ключом — сервер не выполнит операцию дважды
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await fetch(`${API_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      lastError = new ApiError("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз", 0);
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      continue;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    const message =
      data?.error?.message ||
      (typeof data?.detail === "string" ? data.detail : Array.isArray(data?.detail) ? "Неверные данные запроса" : null) ||
      `Ошибка сервера (${res.status})`;
    if (res.status >= 500 && attempt < 2) {
      lastError = new ApiError(message, res.status);
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      continue;
    }
    throw new ApiError(message, res.status);
  }
  throw lastError;
}

// Операция UI → вызов API
const OPS = {
  addFunds: (i) => ["/api/paper/funds/add", { asset: i.asset, amount: plain(i.amount) }],
  removeFunds: (i) => ["/api/paper/funds/remove", { asset: i.asset, amount: plain(i.amount) }],
  swap: (i) => ["/api/paper/swap", { fromAsset: i.fromAsset, toAsset: i.toAsset, amount: plain(i.amount) }],
  reset: () => ["/api/paper/reset", {}],
  spotOrder: (i) => [
    "/api/paper/spot/orders",
    { instrument: `${i.base}-USDT`, side: i.side, qty: plain(i.qty), limitPrice: plain(i.limitPrice, 12) },
  ],
  openFutures: (i) => [
    "/api/paper/perp/positions",
    {
      instrument: `${i.contractBase ?? i.base}-USDT-PERP`,
      side: i.side,
      leverage: i.leverage,
      margin: plain(i.margin, 2),
      tp: plain(i.tp, 12),
      sl: plain(i.sl, 12),
    },
  ],
  closeFutures: (i) => [`/api/paper/perp/positions/${encodeURIComponent(i.positionId)}/close`, {}],
};

const EMPTY = { holdings: {}, positions: [], history: [] };
const Ctx = createContext(null);

export function PaperProvider({ children }) {
  const [state, setState] = useState(EMPTY);
  const [status, setStatus] = useState("loading"); // loading | ready | unauthenticated | error
  const [statusMessage, setStatusMessage] = useState(null);
  const [offset, setOffset] = useState(0); // серверное время − локальное
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const lastHistoryId = useRef(null);
  // Порядок ответов: каждый запрос получает номер; ответ, начатый раньше уже применённого, отбрасывается.
  // Иначе фоновый опрос, стартовавший до операции, мог вернуться позже и показать старое состояние.
  const reqSeq = useRef(0);
  const appliedSeq = useRef(0);
  const [lastAuto, setLastAuto] = useState(null);

  const apply = useCallback((data, seq) => {
    if (seq < appliedSeq.current) return false; // устаревший ответ
    appliedSeq.current = seq;
    if (data.serverTime) setOffset(data.serverTime - Date.now());
    const next = adaptState(data.state);
    // Автозакрытие сервером (TP/SL/ликвидация) — для уведомления
    const top = next.history[0];
    if (top && lastHistoryId.current && top.id !== lastHistoryId.current && top.type === "fut_close" && top.reason !== "manual") {
      setLastAuto({ ...top, seenAt: Date.now() });
    }
    lastHistoryId.current = top?.id ?? null;
    setState(next);
    setStatus("ready");
    setStatusMessage(null);
    return true;
  }, []);

  const refresh = useCallback(async () => {
    const seq = ++reqSeq.current;
    try {
      apply(await api("/api/paper/state"), seq);
    } catch (e) {
      setStatus(e.status === 401 ? "unauthenticated" : "error");
      setStatusMessage(e.message);
    }
  }, [apply]);

  // Первая загрузка
  useEffect(() => {
    refresh();
    const onShow = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [refresh]);

  // Часы (для живых цен) — по серверному времени
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), TICK_MS);
    setNow(Date.now() + offset);
    return () => clearInterval(id);
  }, [offset]);

  // Подтягивание состояния: чаще, пока есть открытые позиции
  useEffect(() => {
    if (status !== "ready") return;
    const id = setInterval(() => {
      if (!busyRef.current && document.visibilityState !== "hidden") refresh();
    }, state.positions.length ? POLL_OPEN_MS : POLL_IDLE_MS);
    return () => clearInterval(id);
  }, [status, state.positions.length, refresh]);

  /** Выполнить операцию на сервере. Возвращает { ok, record } | { ok: false, error } | { ignored }. */
  const run = useCallback(
    async (op, input = {}) => {
      if (busyRef.current) return { ok: false, error: null, ignored: true }; // двойной клик
      const build = OPS[op];
      if (!build) return { ok: false, error: "Неизвестная операция" };
      busyRef.current = true;
      setBusy(true);
      const idempotencyKey = crypto.randomUUID(); // один ключ на одно действие пользователя
      const seq = ++reqSeq.current;
      try {
        const [path, body] = build(input);
        const data = await api(path, { method: "POST", body, idempotencyKey });
        apply(data, seq);
        const record = adaptState({ history: [data.result] }).history[0];
        return { ok: true, record };
      } catch (e) {
        if (e.status === 401) setStatus("unauthenticated");
        return { ok: false, error: e.message };
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [apply]
  );

  const [adminTick, setAdminTick] = useState(0);
  useEffect(() => {
    const sync = () => setAdminTick((n) => n + 1);
    window.addEventListener("wu-admin", sync);
    return () => window.removeEventListener("wu-admin", sync);
  }, []);

  const value = useMemo(() => {
    const override = loadHoldingsOverride();
    const holdings = override ? { ...state.holdings, ...override } : state.holdings;
    const v = portfolioValue({ ...state, holdings }, now);
    return {
      mode: "paper",
      now,
      status,
      statusMessage,
      holdings,
      positions: state.positions,
      history: state.history,
      ...v,
      busy,
      run,
      refresh,
      lastAuto,
    };
  }, [state, now, status, statusMessage, busy, run, refresh, lastAuto, adminTick]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePaper() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePaper вне PaperProvider");
  return ctx;
}
