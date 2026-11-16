// Paper-счёт WhaleUnion — клиент Core API.
// Источник правды — сервер (Postgres ledger). Фронтенд не хранит и не меняет балансы сам:
// он только отправляет намерение (что сделать) и показывает состояние, которое вернул сервер.
//
// Интерфейс контекста прежний (holdings, positions, history, total, run(op, input)…),
// поэтому экраны не меняются.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AUTH_EVENT, getAuthHeader } from "../lib/auth";
import { portfolioValue } from "./services";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");
const TICK_MS = 2000;
const POLL_OPEN_MS = 4000; // пока есть открытые позиции — подтягиваем состояние (автозакрытие TP/SL)
const POLL_IDLE_MS = 5000;

// Поля, которые сервер присылает строками (деньги) — для отображения переводим в числа
const NUMERIC = new Set([
  "amount", "fromAmount", "toAmount", "rate", "fee", "price", "total", "margin", "entry", "exit",
  "qty", "pnl", "liq", "tp", "sl", "openFee", "contractSize", "available", "locked",
  "remainingQty", "remainingMargin", "pct",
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
  return holdings;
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
  const orders = (st.orders ?? []).map((o) => ({
    id: o.id,
    instrument: o.instrument,
    base: o.base,
    mult: o.contractSize ?? 1,
    contractBase: String(o.instrument || "").replace(/-USDT-PERP$/, ""),
    symbol: String(o.instrument || "").replace(/-PERP$/, "").replace("-", ""),
    side: o.side,
    leverage: Number(o.leverage),
    margin: o.margin,
    qty: o.qty,
    orderType: o.orderType || "limit",
    limitPrice: o.limitPrice,
    triggerPrice: o.triggerPrice,
    fee: o.fee,
    tp: o.tp ?? null,
    sl: o.sl ?? null,
    status: o.status,
    createdAt: o.createdAt,
  }));
  return { holdings: withoutSeed(holdings), positions, orders, history };
}

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function api(path, { method = "GET", body, idempotencyKey } = {}) {
  const authorization = getAuthHeader();
  if (!authorization) throw new ApiError("Войдите через Telegram, чтобы пользоваться счётом", 401);
  const headers = { Authorization: authorization };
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
    let message = data?.error?.message;
    if (!message && typeof data?.detail === "string") message = data.detail;
    if (!message && Array.isArray(data?.detail)) {
      message = data.detail.map((d) => (typeof d === "string" ? d : d.msg || d.message)).filter(Boolean).join("; ");
    }
    if (!message) message = `Ошибка сервера (${res.status})`;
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
  limitFutures: (i) => [
    "/api/paper/perp/orders",
    {
      type: "limit",
      instrument: `${i.contractBase ?? i.base}-USDT-PERP`,
      side: i.side,
      leverage: i.leverage,
      margin: plain(i.margin, 2),
      limitPrice: plain(i.limitPrice, 12),
      tp: plain(i.tp, 12),
      sl: plain(i.sl, 12),
    },
  ],
  conditionalFutures: (i) => [
    "/api/paper/perp/orders",
    {
      type: "conditional",
      instrument: `${i.contractBase ?? i.base}-USDT-PERP`,
      side: i.side,
      leverage: i.leverage,
      margin: plain(i.margin, 2),
      triggerPrice: plain(i.triggerPrice, 12),
      tp: plain(i.tp, 12),
      sl: plain(i.sl, 12),
    },
  ],
  cancelLimitOrder: (i) => [`/api/paper/perp/orders/${encodeURIComponent(i.orderId)}/cancel`, {}],
  closeFutures: (i) => {
    const body = {};
    if (i.qty != null && i.qty !== "") body.qty = plain(i.qty, 12);
    if (i.pct != null && i.pct !== "") body.pct = plain(i.pct, 4);
    return [`/api/paper/perp/positions/${encodeURIComponent(i.positionId)}/close`, body];
  },
  updateTpsl: (i) => [
    `/api/paper/perp/positions/${encodeURIComponent(i.positionId)}/tpsl`,
    { tp: plain(i.tp, 12), sl: plain(i.sl, 12) },
    "PATCH",
  ],
};

const EMPTY = { holdings: {}, positions: [], orders: [], history: [] };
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

  const apply = useCallback((data, seq, opts = {}) => {
    const force = opts.force === true;
    if (!force && seq < appliedSeq.current) return false;
    appliedSeq.current = Math.max(appliedSeq.current, seq);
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

  /** Применить state из ответа POST (бот, торговля) без отдельного GET /paper/state. */
  const syncFromServer = useCallback(
    (payload) => {
      if (!payload?.state) return false;
      const seq = ++reqSeq.current;
      return apply(payload, seq, { force: true });
    },
    [apply],
  );

  // Первая загрузка + повтор при входе/выходе на сайте
  useEffect(() => {
    let slowTimer;
    slowTimer = setTimeout(() => {
      setStatus((cur) => {
        if (cur !== "loading") return cur;
        setStatusMessage("Превышено время ожидания. Нажмите «Повторить».");
        return "error";
      });
    }, 15_000);
    refresh().finally(() => {
      if (slowTimer) clearTimeout(slowTimer);
    });
    const onShow = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const onAuth = () => refresh();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener(AUTH_EVENT, onAuth);
    return () => {
      if (slowTimer) clearTimeout(slowTimer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener(AUTH_EVENT, onAuth);
    };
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
    }, state.positions.length || state.orders.length ? POLL_OPEN_MS : POLL_IDLE_MS);
    return () => clearInterval(id);
  }, [status, state.positions.length, state.orders.length, refresh]);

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
        const built = build(input);
        const path = built[0];
        const body = built[1];
        const method = built[2] || "POST";
        const data = await api(path, {
          method,
          body: method === "GET" ? undefined : body,
          idempotencyKey: method !== "GET" ? idempotencyKey : undefined,
        });
        apply(data, seq, { force: true });
        reqSeq.current = Math.max(reqSeq.current, seq);
        const record = data.result ? toNumbers(data.result) : null;
        return { ok: true, record, state: adaptState(data.state) };
      } catch (e) {
        if (e.status === 401) setStatus("unauthenticated");
        const msg = e.message || "Операция не выполнена";
        return { ok: false, error: msg };
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [apply]
  );

  const value = useMemo(() => {
    const holdings = state.holdings;
    const v = portfolioValue({ ...state, holdings }, now);
    return {
      mode: "paper",
      now,
      status,
      statusMessage,
      holdings,
      positions: state.positions,
      orders: state.orders,
      history: state.history,
      ...v,
      busy,
      run,
      refresh,
      syncFromServer,
      lastAuto,
    };
  }, [state, now, status, statusMessage, busy, run, refresh, syncFromServer, lastAuto]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePaper() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePaper вне PaperProvider");
  return ctx;
}
