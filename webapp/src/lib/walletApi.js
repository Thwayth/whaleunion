// Кошелёк реальных USDT — клиент Core API (/api/wallet, /api/deposit, /api/withdraw).
// Пользователь определяется сервером по подписанной initData, а не по данным из браузера.

import { getAuthHeader } from "./auth";

const API_URL = (import.meta.env.VITE_API_URL || "https://whaleunion.onrender.com").replace(/\/$/, "");

export class WalletApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function call(path, { method = "GET", body, idempotencyKey } = {}) {
  const authorization = getAuthHeader();
  if (!authorization) {
    throw new WalletApiError("Войдите через Telegram, чтобы пользоваться кошельком", 401);
  }
  const headers = { Authorization: authorization };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  // Повтор при сбое сети — с тем же ключом, сервер не создаст заявку дважды
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await fetch(`${API_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      last = new WalletApiError("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз", 0);
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      continue;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    const message =
      data?.error?.message ||
      (typeof data?.detail === "string" ? data.detail : Array.isArray(data?.detail) ? "Проверьте введённые данные" : null) ||
      `Ошибка сервера (${res.status})`;
    if (res.status >= 500 && attempt < 2 && (method === "GET" || idempotencyKey)) {
      last = new WalletApiError(message, res.status);
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      continue;
    }
    throw new WalletApiError(message, res.status);
  }
  throw last;
}

export const walletApi = {
  overview: (offset = 0, limit = 20) => call(`/api/wallet?offset=${offset}&limit=${limit}`),
  createDeposit: (network, amount) => call("/api/deposit", { method: "POST", body: { network, amount } }),
  depositAddress: (network) => call(`/api/deposit-address/${network}`),
  claimTx: (network, tx) => call("/api/deposit/claim", { method: "POST", body: { network, tx } }),
  depositStatus: (id) => call(`/api/deposit/${id}`),
  cancelDeposit: (id) => call(`/api/deposit/${id}/cancel`, { method: "POST" }),
  withdraw: (network, amount, address, idempotencyKey) =>
    call("/api/withdraw", { method: "POST", body: { network, amount, address }, idempotencyKey }),
  cancelWithdrawal: (id) => call(`/api/withdraw/${id}/cancel`, { method: "POST" }),
  treasury: () => call("/api/admin/deposit-wallets"),
  saveTreasury: (body) => call("/api/admin/deposit-wallets", { method: "PUT", body }),
  gatewayInfo: () => call("/api/gateway"),
  createGatewayDeposit: (payCurrency, amount) =>
    call("/api/gateway", { method: "POST", body: { payCurrency, amount } }),
  gatewayStatus: (id) => call(`/api/gateway/${id}`),
};

export function newKey() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

// ---------------------------------------------------------------- форматирование и проверки

/** "10.017000" → "10.017", "1234.5" → "1 234.50" */
export function usdt(value) {
  if (value === null || value === undefined || value === "") return "—";
  const s = String(value);
  const [int, frac = ""] = s.split(".");
  const trimmed = frac.replace(/0+$/, "");
  const decimals = trimmed.length > 2 ? trimmed : trimmed.padEnd(2, "0");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${grouped}.${decimals}`;
}

/** Ввод пользователя "10,5" → "10.5" (строка для API) или null. */
export function cleanAmount(text, maxDecimals = 6) {
  const s = String(text ?? "").trim().replace(",", ".").replace(/\s/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const [i, f = ""] = s.split(".");
  if (f.length > maxDecimals) return null;
  if (Number(s) <= 0) return null;
  return f ? `${i.replace(/^0+(?=\d)/, "")}.${f}` : i.replace(/^0+(?=\d)/, "");
}

const ADDRESS_RE = {
  bep20: /^0x[0-9a-fA-F]{40}$/,
  erc20: /^0x[0-9a-fA-F]{40}$/,
  trc20: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
  sol: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
  btc: /^(bc1[02-9ac-hj-np-z]{11,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/,
};
export const validAddress = (network, address) => Boolean(ADDRESS_RE[network]?.test(address.trim()));

export const NETWORKS = {
  trc20: { short: "TRC20", title: "USDT TRC20", chain: "TRON", asset: "USDT" },
  bep20: { short: "BEP20", title: "USDT BEP20", chain: "BNB Smart Chain", asset: "USDT" },
  erc20: { short: "ERC20", title: "USDT ERC20", chain: "Ethereum", asset: "USDT" },
  sol: { short: "Solana", title: "USDT Solana", chain: "Solana", asset: "USDT / SOL" },
  btc: { short: "BTC", title: "Bitcoin", chain: "Bitcoin", asset: "BTC" },
  gateway: { short: "XMR", title: "Пополнение → XMR", chain: "NOWPayments" },
};

export function shortHash(s, keep = 6) {
  if (!s) return "—";
  return s.length <= keep * 2 + 1 ? s : `${s.slice(0, keep)}…${s.slice(-keep)}`;
}

export function when(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
