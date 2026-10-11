// PAPER TRADING — клиентские расчёты (превью и оценка).
//
// С Phase 1 источник правды — сервер (backend/: Postgres ledger + функции wu.*).
// Здесь остаются: разбор ввода, превью обмена и расчётов, оценка портфеля и PNL по ценам.
// Функции изменения состояния ниже — эталон логики и используются только в тестах;
// UI выполняет операции через Core API (PaperContext.run).
//
// Торговый счёт пользователя.
// Чего здесь НЕТ и не будет:
//   • сетей, адресов, RPC, подписей, tx hash, обращений к блокчейну или бирже;
//   • вывода средств (в модели WhaleUnion реального вывода не существует:
//     средства на бирже пользователя, API-ключ без права вывода);
//   • «внутреннего баланса WhaleUnion»: это не депозит и не обязательство платформы.
//
// Сервисы — чистые функции: (state, input) -> новый state. Сеть не трогают.
// state = { holdings: { USDT: 10000, ... }, positions: [...], history: [...] }

import { unitPrice } from "../data/markets";

export const MODE = "paper";

/** Базовые активы счёта и точность (знаков после запятой). */
export const PAPER_ASSETS = [
  { symbol: "USDT", name: "Tether USD", decimals: 2, networks: ["BEP20", "TRC20", "ERC20"] },
  { symbol: "USDC", name: "USD Coin", decimals: 2, networks: ["ERC20", "BEP20"] },
  { symbol: "BTC", name: "Bitcoin", decimals: 8, networks: ["Bitcoin"] },
  { symbol: "ETH", name: "Ethereum", decimals: 6, networks: ["ERC20"] },
  { symbol: "SOL", name: "Solana", decimals: 4, networks: ["Solana"] },
  { symbol: "TRX", name: "Tron", decimals: 4, networks: ["TRC20"] },
  { symbol: "BNB", name: "BNB", decimals: 4, networks: ["BEP20"] },
];
const META = Object.fromEntries(PAPER_ASSETS.map((a) => [a.symbol, a]));
export const assetMeta = (s) => META[s];
/** Точность для любого актива (монеты, купленные на paper-споте, тоже попадают в портфель). */
export const decimalsOf = (s) => META[s]?.decimals ?? 8;

export const DEFAULT_HOLDINGS = { USDT: 10000, USDC: 2500, BTC: 0.15, ETH: 1.8, SOL: 25, BNB: 3 };

export const SWAP_FEE = 0.001; // 0,10 %
export const SPOT_FEE = 0.001; // 0,10 %
export const FUTURES_FEE = 0.0005; // 0,05 % от объёма при открытии и закрытии
export const MAINT_MARGIN = 0.004; // для оценки цены ликвидации
export const MIN_VALUE_USDT = 1;
export const MIN_ORDER_USDT = 5;
export const MAX_ADD_VALUE_USDT = 1_000_000;
export const MAX_POSITIONS = 20;

export class PaperError extends Error {}

export function floorTo(value, decimals) {
  const f = 10 ** decimals;
  return Math.floor(value * f + 1e-9) / f;
}
const round2 = (v) => Math.round(v * 100) / 100;

/** Разбор пользовательского ввода. Возвращает { value } или { error }. */
export function parseAmount(raw, asset, decimals = decimalsOf(asset)) {
  const s = String(raw ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (!s) return { error: "Введите количество" };
  if (s.startsWith("-")) return { error: "Количество не может быть отрицательным" };
  if (!/^\d*\.?\d*$/.test(s) || s === ".") return { error: "Неверный формат числа" };
  const frac = s.split(".")[1] ?? "";
  if (frac.length > decimals) return { error: `Не больше ${decimals} знаков после запятой` };
  const value = Number(s);
  if (!Number.isFinite(value)) return { error: "Неверный формат числа" };
  if (value <= 0) return { error: "Количество должно быть больше нуля" };
  return { value };
}

const nowIso = (now) => new Date(now).toISOString();
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function requirePrice(asset, now) {
  const p = unitPrice(asset, now);
  if (!(p > 0)) throw new PaperError(`Нет цены для ${asset} — операция недоступна`);
  return p;
}

function record(fields, now) {
  return { id: newId(), timestamp: nowIso(now), status: "paper", paper: true, ...fields };
}

function credit(holdings, asset, amount) {
  const next = (holdings[asset] ?? 0) + amount;
  return { ...holdings, [asset]: asset === "USDT" || asset === "USDC" ? round2(next) : floorTo(next, decimalsOf(asset)) };
}
function debit(holdings, asset, amount) {
  const have = holdings[asset] ?? 0;
  if (amount > have + 1e-9) throw new PaperError(`Недостаточно ${asset} на балансе`);
  const next = Math.max(0, have - amount);
  return { ...holdings, [asset]: asset === "USDT" || asset === "USDC" ? round2(next) : floorTo(next, decimalsOf(asset)) };
}

// ---------- Портфель ----------

function addFunds(state, { asset, amount, now }) {
  if (!META[asset]) throw new PaperError("Неизвестный актив");
  const value = amount * requirePrice(asset, now);
  if (value < MIN_VALUE_USDT) throw new PaperError(`Минимум — эквивалент ${MIN_VALUE_USDT} USDT`);
  if (value > MAX_ADD_VALUE_USDT) throw new PaperError("Слишком большая сумма для одного добавления");
  return {
    ...state,
    holdings: credit(state.holdings, asset, amount),
    history: [record({ type: "add", asset, amount }, now), ...state.history],
  };
}

/** Корректировка портфеля: убрать часть актива. Это не перевод и не вывод. */
function removeFunds(state, { asset, amount, now }) {
  if (state.holdings[asset] === undefined) throw new PaperError("Неизвестный актив");
  return {
    ...state,
    holdings: debit(state.holdings, asset, amount),
    history: [record({ type: "remove", asset, amount }, now), ...state.history],
  };
}

export function quoteSwap({ fromAsset, toAsset, amount, now = Date.now() }) {
  if (!fromAsset || !toAsset) throw new PaperError("Выберите активы");
  if (fromAsset === toAsset) throw new PaperError("Выберите разные активы");
  const pFrom = requirePrice(fromAsset, now);
  const pTo = requirePrice(toAsset, now);
  const rate = pFrom / pTo;
  const gross = amount * rate;
  const fee = gross * SWAP_FEE;
  const toAmount = floorTo(gross - fee, decimalsOf(toAsset));
  const minFrom = Math.max(MIN_VALUE_USDT / pFrom, 10 ** -decimalsOf(fromAsset));
  return { rate, fee, toAmount, minFrom, valueUsdt: amount * pFrom };
}

function swap(state, { fromAsset, toAsset, amount, now }) {
  const q = quoteSwap({ fromAsset, toAsset, amount, now });
  if (amount < q.minFrom) throw new PaperError(`Минимум для обмена — эквивалент ${MIN_VALUE_USDT} USDT`);
  if (!(q.toAmount > 0)) throw new PaperError("Слишком маленькая сумма для обмена");
  const holdings = credit(debit(state.holdings, fromAsset, amount), toAsset, q.toAmount);
  return {
    ...state,
    holdings,
    history: [record({ type: "swap", fromAsset, fromAmount: amount, toAsset, toAmount: q.toAmount, rate: q.rate }, now), ...state.history],
  };
}

function reset(_state, { now }) {
  return { holdings: { ...DEFAULT_HOLDINGS }, positions: [], history: [record({ type: "reset" }, now)] };
}

// ---------- Paper Spot ----------

/**
 * Спот-ордер по текущей цене. Рыночный исполняется сразу.
 * Лимитный — только если цена уже достигнута (нет книги отложенных ордеров).
 */
function spotOrder(state, { side, base, qty, limitPrice, now }) {
  const price = requirePrice(base, now);
  if (limitPrice) {
    if (side === "buy" && limitPrice < price) throw new PaperError("Лимитная цена ниже рынка — такой ордер не исполнится");
    if (side === "sell" && limitPrice > price) throw new PaperError("Лимитная цена выше рынка — такой ордер не исполнится");
  }
  const notional = qty * price;
  if (notional < MIN_ORDER_USDT) throw new PaperError(`Минимальная сумма ордера — ${MIN_ORDER_USDT} USDT`);
  const fee = notional * SPOT_FEE;
  let holdings;
  if (side === "buy") holdings = credit(debit(state.holdings, "USDT", notional + fee), base, qty);
  else holdings = credit(debit(state.holdings, base, qty), "USDT", notional - fee);
  return {
    ...state,
    holdings,
    history: [record({ type: side === "buy" ? "spot_buy" : "spot_sell", asset: base, amount: qty, price, fee, total: notional }, now), ...state.history],
  };
}

// ---------- Paper Futures ----------

export const liqPrice = (side, entry, lev) =>
  side === "long" ? entry * (1 - 1 / lev + MAINT_MARGIN) : entry * (1 + 1 / lev - MAINT_MARGIN);

/** Цена контракта (с учётом 1000x) на момент now. */
export const markPrice = (pos, now = Date.now()) => (unitPrice(pos.base, now) ?? 0) * pos.mult;

/** Нереализованный PNL позиции (без комиссии закрытия). */
export function positionPnl(pos, now = Date.now()) {
  const mark = markPrice(pos, now);
  const dir = pos.side === "long" ? 1 : -1;
  const pnl = (mark - pos.entry) * pos.qty * dir;
  return { mark, pnl, roe: (pnl / pos.margin) * 100 };
}

function openFutures(state, { base, contractBase, mult = 1, side, leverage, margin, tp, sl, now }) {
  if (!["long", "short"].includes(side)) throw new PaperError("Выберите Long или Short");
  if (!(leverage >= 1 && leverage <= 125)) throw new PaperError("Недопустимое плечо");
  if (!(margin >= MIN_ORDER_USDT)) throw new PaperError(`Минимальная маржа — ${MIN_ORDER_USDT} USDT`);
  if ((state.positions?.length ?? 0) >= MAX_POSITIONS) throw new PaperError("Слишком много открытых позиций");
  const entry = requirePrice(base, now) * mult;
  const notional = margin * leverage;
  const fee = notional * FUTURES_FEE;
  const qty = notional / entry;
  const liq = liqPrice(side, entry, leverage);
  const long = side === "long";
  if (tp && (long ? tp <= entry : tp >= entry)) throw new PaperError(long ? "TP должен быть выше цены входа" : "TP должен быть ниже цены входа");
  if (sl && (long ? sl >= entry : sl <= entry)) throw new PaperError(long ? "SL должен быть ниже цены входа" : "SL должен быть выше цены входа");
  if (sl && (long ? sl <= liq : sl >= liq)) throw new PaperError("SL за ценой ликвидации");

  const holdings = debit(state.holdings, "USDT", margin + fee);
  const position = {
    id: newId(),
    base,
    contractBase: contractBase ?? base,
    mult,
    symbol: `${contractBase ?? base}USDT`,
    side,
    leverage,
    margin: round2(margin),
    qty,
    entry,
    liq,
    tp: tp || null,
    sl: sl || null,
    openFee: fee,
    openedAt: nowIso(now),
  };
  return {
    ...state,
    holdings,
    positions: [position, ...(state.positions ?? [])],
    history: [record({ type: "fut_open", positionId: position.id, symbol: position.symbol, side, leverage, margin: position.margin, entry, qty, fee }, now), ...state.history],
  };
}

/**
 * Закрыть позицию. reason: manual | tp | sl | liq. exitPrice — для TP/SL/ликвидации.
 * В портфель возвращается маржа ± PNL − комиссия (не меньше нуля).
 */
function closeFutures(state, { positionId, reason = "manual", exitPrice, now }) {
  const pos = (state.positions ?? []).find((p) => p.id === positionId);
  if (!pos) throw new PaperError("Позиция уже закрыта");
  const exit = exitPrice ?? markPrice(pos, now);
  if (!(exit > 0)) throw new PaperError("Нет цены для закрытия");
  const dir = pos.side === "long" ? 1 : -1;
  const gross = (exit - pos.entry) * pos.qty * dir;
  const closeFee = pos.qty * exit * FUTURES_FEE;
  const payout = reason === "liq" ? 0 : Math.max(0, pos.margin + gross - closeFee);
  const realized = payout - pos.margin - pos.openFee; // итог сделки с учётом обеих комиссий
  return {
    ...state,
    holdings: credit(state.holdings, "USDT", payout),
    positions: state.positions.filter((p) => p.id !== positionId),
    history: [
      record(
        { type: "fut_close", positionId, symbol: pos.symbol, side: pos.side, leverage: pos.leverage, entry: pos.entry, exit, qty: pos.qty, pnl: realized, reason },
        now
      ),
      ...state.history,
    ],
  };
}

/** Автозакрытие по ликвидации / TP / SL. Возвращает тот же объект, если ничего не сработало. */
export function evaluateTriggers(state, now = Date.now()) {
  let next = state;
  for (const pos of state.positions ?? []) {
    const mark = markPrice(pos, now);
    const long = pos.side === "long";
    let hit = null;
    if (long ? mark <= pos.liq : mark >= pos.liq) hit = { reason: "liq", exitPrice: pos.liq };
    else if (pos.sl && (long ? mark <= pos.sl : mark >= pos.sl)) hit = { reason: "sl", exitPrice: pos.sl };
    else if (pos.tp && (long ? mark >= pos.tp : mark <= pos.tp)) hit = { reason: "tp", exitPrice: pos.tp };
    if (hit) next = closeFutures(next, { positionId: pos.id, ...hit, now });
  }
  return next;
}

// ---------- Роутер по режиму ----------
// REAL-аналогов пополнения, корректировки и сброса нет и не будет — это противоречит
// non-custodial модели. Реальные ордера в будущем — через ключ пользователя на его бирже.

const notAvailable = () => {
  throw new PaperError("Реальная операция недоступна в этом режиме.");
};

const SERVICES = {
  paper: { addFunds, removeFunds, swap, reset, spotOrder, openFutures, closeFutures },
  real: new Proxy({}, { get: () => notAvailable }),
};

export function runPaperOperation(mode, op, state, input = {}) {
  const svc = SERVICES[mode]?.[op];
  if (!svc) throw new PaperError("Неизвестная операция");
  return svc(state, { now: Date.now(), ...input });
}

// ---------- Оценка портфеля ----------

/** Стоимость активов + маржа и PNL открытых позиций. */
export function portfolioValue(state, now = Date.now()) {
  const symbols = [...new Set([...PAPER_ASSETS.map((a) => a.symbol), ...Object.keys(state.holdings)])];
  let assetsTotal = 0;
  const rows = symbols
    .map((symbol) => {
      const amount = state.holdings[symbol] ?? 0;
      const price = unitPrice(symbol, now);
      const value = price ? amount * price : null;
      if (value) assetsTotal += value;
      return { symbol, name: META[symbol]?.name ?? symbol, networks: META[symbol]?.networks ?? [], decimals: decimalsOf(symbol), amount, price, value };
    })
    .filter((r) => META[r.symbol] || r.amount > 0);
  let margin = 0;
  let unrealized = 0;
  for (const p of state.positions ?? []) {
    margin += p.margin;
    unrealized += positionPnl(p, now).pnl;
  }
  const realized = (state.history ?? []).filter((h) => h.type === "fut_close").reduce((s, h) => s + (h.pnl ?? 0), 0);
  return { total: assetsTotal + margin + unrealized, assetsTotal, margin, unrealized, realized, rows };
}

export function initialState() {
  return { holdings: { ...DEFAULT_HOLDINGS }, positions: [], history: [] };
}

/** Проверка состояния из хранилища (защита от испорченных данных). */
export function sanitizeState(raw) {
  try {
    if (!raw || typeof raw !== "object") return null;
    const holdings = {};
    const src = raw.holdings && typeof raw.holdings === "object" ? raw.holdings : {};
    for (const key of new Set([...PAPER_ASSETS.map((a) => a.symbol), ...Object.keys(src)])) {
      if (!/^[A-Z0-9]{2,12}$/.test(key)) continue;
      const v = Number(src[key]);
      holdings[key] = Number.isFinite(v) && v >= 0 ? floorTo(v, decimalsOf(key)) : 0;
    }
    const positions = Array.isArray(raw.positions)
      ? raw.positions.filter(
          (p) => p && typeof p.id === "string" && ["long", "short"].includes(p.side) && [p.qty, p.entry, p.margin, p.liq, p.leverage, p.mult].every((n) => Number.isFinite(n) && n > 0)
        )
      : [];
    const history = Array.isArray(raw.history) ? raw.history.filter((h) => h && h.paper === true).slice(0, 300) : [];
    return { holdings, positions, history };
  } catch {
    return null;
  }
}
