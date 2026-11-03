"""
Приём любой монеты через NOWPayments, settlement в XMR на адрес казны.

Пользователю на спот зачисляется USDT по сумме инвойса. XMR уходит вам
на payout-адрес — приложение его не хранит и не подписывает.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
import secrets
from decimal import Decimal, ROUND_DOWN, InvalidOperation
from typing import Any

import aiohttp

from wu_api.db import CoreError, translate

from services import wallet

log = logging.getLogger("nowpayments")

API_PROD = "https://api.nowpayments.io/v1"
API_SANDBOX = "https://api.sandbox.nowpayments.io/v1"
TTL_SECONDS = 60 * 60
PAYOUT_CURRENCY = "xmr"

# Стандартный и subaddress Monero; integrated (106) тоже допускаем.
_XMR_RE = re.compile(r"^[48][1-9A-HJ-NP-Za-km-z]{94,105}$")

PAY_COINS = (
    {"id": "usdttrc20", "title": "USDT", "network": "TRC20", "chain": "TRON"},
    {"id": "usdtbsc", "title": "USDT", "network": "BEP20", "chain": "BNB Chain"},
    {"id": "usdterc20", "title": "USDT", "network": "ERC20", "chain": "Ethereum"},
    {"id": "usdtsol", "title": "USDT", "network": "SOL", "chain": "Solana"},
    {"id": "usdtton", "title": "USDT", "network": "TON", "chain": "TON"},
    {"id": "btc", "title": "BTC", "network": "BTC", "chain": "Bitcoin"},
    {"id": "eth", "title": "ETH", "network": "ETH", "chain": "Ethereum"},
    {"id": "sol", "title": "SOL", "network": "SOL", "chain": "Solana"},
    {"id": "trx", "title": "TRX", "network": "TRX", "chain": "TRON"},
    {"id": "bnbbsc", "title": "BNB", "network": "BEP20", "chain": "BNB Chain"},
    {"id": "ton", "title": "TON", "network": "TON", "chain": "TON"},
    {"id": "xmr", "title": "XMR", "network": "XMR", "chain": "Monero"},
)
_COIN_IDS = {c["id"] for c in PAY_COINS}

CREDIT_STATUSES = frozenset({"finished"})
FAIL_STATUSES = frozenset({"failed", "expired", "refunded"})


def _money(v: Any, quant: str = "0.000001") -> Decimal:
    d = v if isinstance(v, Decimal) else Decimal(str(v))
    return d.quantize(Decimal(quant), rounding=ROUND_DOWN)


def min_usd() -> Decimal:
    try:
        v = Decimal(os.getenv("DEPOSIT_MIN_USD", "25").strip() or "25")
    except InvalidOperation:
        v = Decimal("25")
    return v if v > 0 else Decimal("25")


def api_key() -> str:
    return os.getenv("NOWPAYMENTS_API_KEY", "").strip()


def ipn_secret() -> str:
    return os.getenv("NOWPAYMENTS_IPN_SECRET", "").strip()


def api_base() -> str:
    if os.getenv("NOWPAYMENTS_SANDBOX", "").strip() in {"1", "true", "yes"}:
        return API_SANDBOX
    return API_PROD


def valid_xmr(address: str) -> bool:
    addr = (address or "").strip()
    return bool(_XMR_RE.match(addr))


def _env_payout() -> str:
    addr = os.getenv("NOWPAYMENTS_PAYOUT_ADDRESS", "").strip()
    return addr if valid_xmr(addr) else ""


def ipn_url() -> str:
    explicit = os.getenv("NOWPAYMENTS_IPN_URL", "").strip()
    if explicit:
        return explicit
    base = os.getenv("PUBLIC_API_URL", "").strip().rstrip("/")
    if base:
        return f"{base}/api/nowpayments/ipn"
    return ""


async def payout_address() -> str:
    env = _env_payout()
    if env:
        return env
    if not wallet.enabled():
        return ""
    try:
        async with (await wallet.pool()).acquire() as c:
            addr = await c.fetchval("select payout_address from wallet.gateway_settings where id = 1")
    except Exception:
        return ""
    addr = (addr or "").strip()
    return addr if valid_xmr(addr) else ""


async def is_ready() -> bool:
    return bool(api_key() and await payout_address())


async def set_payout_address(address: str, admin_id: int) -> dict:
    addr = (address or "").strip()
    if not valid_xmr(addr):
        raise CoreError("WU400", "Это не адрес Monero. Нужен стандартный XMR-адрес (обычно на 4 или 8).")
    async with (await wallet.pool()).acquire() as c:
        await c.execute(
            "insert into wallet.gateway_settings (id, payout_address, updated_by) values (1, $1, $2) "
            "on conflict (id) do update set payout_address = excluded.payout_address, "
            "updated_at = now(), updated_by = excluded.updated_by",
            addr, admin_id,
        )
    return await status()


async def status() -> dict:
    env = _env_payout()
    db_addr = ""
    if wallet.enabled():
        try:
            async with (await wallet.pool()).acquire() as c:
                db_addr = (await c.fetchval("select payout_address from wallet.gateway_settings where id = 1") or "").strip()
        except Exception:
            db_addr = ""
    merged = env or (db_addr if valid_xmr(db_addr) else "")
    source = "env" if env else ("db" if merged else "missing")
    return {
        "configured": bool(api_key() and merged),
        "apiKey": bool(api_key()),
        "ipnSecret": bool(ipn_secret()),
        "ipnUrl": ipn_url(),
        "payoutCurrency": PAYOUT_CURRENCY,
        "payoutAddress": merged,
        "payoutSource": source,
        "minUsd": str(min_usd()),
        "sandbox": api_base() == API_SANDBOX,
        "feeHint": "1.5% шлюза + сеть, если платите не XMR; 1% если платите XMR",
    }


def verify_ipn(payload: dict, signature: str) -> bool:
    secret = ipn_secret()
    if not secret or not signature:
        return False
    sorted_msg = json.dumps(payload, separators=(",", ":"), sort_keys=True, ensure_ascii=False)
    digest = hmac.new(secret.encode("utf-8"), sorted_msg.encode("utf-8"), hashlib.sha512).hexdigest()
    return hmac.compare_digest(digest, signature.strip().lower())


async def _np(method: str, path: str, *, params: dict | None = None, body: dict | None = None) -> dict:
    key = api_key()
    if not key:
        raise CoreError("WU403", "NOWPayments ещё не подключен: нужен NOWPAYMENTS_API_KEY")
    headers = {"x-api-key": key, "Content-Type": "application/json"}
    url = f"{api_base()}{path}"
    timeout = aiohttp.ClientTimeout(total=25)
    async with aiohttp.ClientSession(timeout=timeout) as session:
        async with session.request(method, url, headers=headers, params=params, json=body) as resp:
            raw = await resp.text()
            try:
                data = json.loads(raw) if raw else {}
            except json.JSONDecodeError:
                data = {"message": raw[:300]}
            if resp.status >= 400:
                msg = data.get("message") or data.get("error") or f"NOWPayments {resp.status}"
                log.warning("nowpayments %s %s → %s %s", method, path, resp.status, msg)
                raise CoreError("WU400", str(msg))
            return data if isinstance(data, dict) else {}


async def merchant_coin_ids() -> set[str]:
    try:
        data = await _np("GET", "/merchant/coins")
    except CoreError:
        return _COIN_IDS
    selected = data.get("selectedCurrencies") or data.get("currencies") or []
    ids = {str(x).lower() for x in selected}
    return ids or _COIN_IDS


async def coins() -> list[dict]:
    ready = await is_ready()
    allowed = await merchant_coin_ids() if ready and api_key() else _COIN_IDS
    out = [c for c in PAY_COINS if c["id"] in allowed]
    return out or list(PAY_COINS)


async def min_amount(pay_currency: str) -> dict:
    data = await _np(
        "GET",
        "/min-amount",
        params={
            "currency_from": pay_currency,
            "currency_to": PAYOUT_CURRENCY,
            "fiat_equivalent": "usd",
        },
    )
    crypto = Decimal(str(data.get("min_amount") or "0"))
    fiat = Decimal(str(data.get("fiat_equivalent") or "0"))
    floor = min_usd()
    need_usd = max(floor, fiat if fiat > 0 else floor)
    return {
        "payCurrency": pay_currency,
        "minCrypto": str(crypto),
        "minUsdLive": str(fiat),
        "minUsd": str(need_usd.quantize(Decimal("0.01"))),
    }


def _out_payment(dep: dict, pay: dict) -> dict:
    return {
        "id": int(dep["id"]),
        "gatewayId": int(pay["id"]),
        "network": "gateway",
        "payCurrency": pay["pay_currency"],
        "amount": str(_money(dep["amount"])),
        "payAmount": str(pay["pay_amount"]) if pay.get("pay_amount") is not None else None,
        "address": pay.get("pay_address") or dep.get("address") or "",
        "extraId": pay.get("payin_extra_id") or "",
        "status": pay.get("payment_status") or dep.get("status"),
        "depositStatus": dep.get("status"),
        "tx": dep.get("tx_hash"),
        "expiresAt": dep["expires_at"].isoformat() if hasattr(dep["expires_at"], "isoformat") else dep.get("expires_at"),
        "payoutCurrency": PAYOUT_CURRENCY,
    }


async def create_invoice(tg_id: int, pay_currency: str, amount_usd: Decimal) -> dict:
    coin = pay_currency.strip().lower()
    if coin not in _COIN_IDS:
        raise CoreError("WU400", "Эта монета для пополнения не поддерживается")
    if amount_usd <= 0:
        raise CoreError("WU400", "Укажите сумму пополнения")
    payout = await payout_address()
    if not api_key() or not payout:
        raise CoreError("WU403", "Пополнение в XMR ещё не настроено. Админ должен указать XMR-адрес и ключ NOWPayments.")

    mins = await min_amount(coin)
    need = Decimal(mins["minUsd"])
    if amount_usd < need:
        raise CoreError("WU400", f"Минимум для этой пары — {need} USDT")
    amount_usd = amount_usd.quantize(Decimal("0.01"), rounding=ROUND_DOWN)

    async with (await wallet.pool()).acquire() as c:
        open_n = await c.fetchval(
            "select count(*) from wallet.deposits where telegram_id = $1 and status = 'pending'",
            tg_id,
        )
    if open_n >= 3:
        raise CoreError("WU409", "У тебя уже 3 открытые заявки. Оплати или отмени одну из них")

    order_id = f"wu-{tg_id}-{secrets.token_hex(8)}"
    body: dict[str, Any] = {
        "price_amount": float(amount_usd),
        "price_currency": "usd",
        "pay_currency": coin,
        "payout_address": payout,
        "payout_currency": PAYOUT_CURRENCY,
        "order_id": order_id,
        "order_description": f"WhaleUnion deposit {tg_id}",
        "is_fixed_rate": False,
    }
    callback = ipn_url()
    if callback:
        body["ipn_callback_url"] = callback

    np = await _np("POST", "/payment", body=body)
    payment_id = str(np.get("payment_id") or "")
    pay_address = (np.get("pay_address") or "").strip()
    if not payment_id or not pay_address:
        raise CoreError("WU400", "Шлюз не выдал адрес пополнения, попробуйте другую монету")

    extra = np.get("payin_extra_id") or np.get("pay_extra_id") or None
    pay_amount = np.get("pay_amount")
    async with (await wallet.pool()).acquire() as c:
        try:
            async with c.transaction():
                dep = await c.fetchrow(
                    "insert into wallet.deposits "
                    "(telegram_id, network, requested, amount, tail, address, status, source, expires_at) "
                    "values ($1, 'gateway', $2, $2, 0, $3, 'pending', 'gateway', now() + make_interval(secs => $4)) "
                    "returning *",
                    tg_id, amount_usd, pay_address, TTL_SECONDS,
                )
                pay = await c.fetchrow(
                    "insert into wallet.gateway_payments "
                    "(telegram_id, deposit_id, payment_id, order_id, pay_currency, price_amount, "
                    " pay_amount, pay_address, payin_extra_id, payment_status, purchase_id, raw) "
                    "values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning *",
                    tg_id, dep["id"], payment_id, order_id, coin, amount_usd,
                    Decimal(str(pay_amount)) if pay_amount is not None else None,
                    pay_address, extra, str(np.get("payment_status") or "waiting"),
                    str(np.get("purchase_id") or "") or None, np,
                )
        except Exception as e:
            raise translate(e) from e
    return _out_payment(dict(dep), dict(pay))


async def get_invoice(deposit_id: int, tg_id: int | None = None) -> dict | None:
    async with (await wallet.pool()).acquire() as c:
        if tg_id is None:
            pay = await c.fetchrow(
                "select * from wallet.gateway_payments where deposit_id = $1", deposit_id
            )
        else:
            pay = await c.fetchrow(
                "select * from wallet.gateway_payments where deposit_id = $1 and telegram_id = $2",
                deposit_id, tg_id,
            )
        if not pay:
            return None
        dep = await c.fetchrow("select * from wallet.deposits where id = $1", deposit_id)
    if not dep:
        return None
    return _out_payment(dict(dep), dict(pay))


async def refresh_invoice(deposit_id: int, tg_id: int) -> dict | None:
    inv = await get_invoice(deposit_id, tg_id)
    if not inv:
        return None
    async with (await wallet.pool()).acquire() as c:
        pay = await c.fetchrow("select * from wallet.gateway_payments where deposit_id = $1", deposit_id)
    if not pay or not pay["payment_id"]:
        return inv
    if pay["payment_status"] in CREDIT_STATUSES | FAIL_STATUSES:
        return inv
    try:
        np = await _np("GET", f"/payment/{pay['payment_id']}")
    except CoreError:
        return inv
    await apply_nowpayments(np)
    return await get_invoice(deposit_id, tg_id)


def _credit_usd(np: dict, fallback: Decimal) -> Decimal:
    for key in ("actually_paid_at_fiat", "price_amount"):
        if np.get(key) not in (None, ""):
            try:
                v = Decimal(str(np[key]))
                if v > 0:
                    return _money(v)
            except (InvalidOperation, ValueError):
                continue
    return _money(fallback)


async def apply_nowpayments(np: dict) -> dict | None:
    """Идемпотентно обновить статус и зачислить USDT, когда шлюз закончил выплату XMR."""
    payment_id = str(np.get("payment_id") or "")
    order_id = str(np.get("order_id") or "")
    status = str(np.get("payment_status") or "").lower()
    if not payment_id and not order_id:
        return None

    credited_row: dict | None = None
    just_credited = False
    async with (await wallet.pool()).acquire() as c:
        pay = None
        if payment_id:
            pay = await c.fetchrow(
                "select * from wallet.gateway_payments where payment_id = $1 for update", payment_id
            )
        if pay is None and order_id:
            pay = await c.fetchrow(
                "select * from wallet.gateway_payments where order_id = $1 for update", order_id
            )
        if pay is None:
            log.info("nowpayments unknown payment %s order %s", payment_id, order_id)
            return None

        extra = np.get("payin_extra_id") or np.get("pay_extra_id") or pay["payin_extra_id"]
        pay_amount = np.get("pay_amount")
        actually = np.get("actually_paid")
        outcome = np.get("outcome_amount")
        await c.execute(
            "update wallet.gateway_payments set payment_status = $2, pay_address = coalesce(nullif($3, ''), pay_address), "
            "payin_extra_id = coalesce($4, payin_extra_id), pay_amount = coalesce($5, pay_amount), "
            "actually_paid = coalesce($6, actually_paid), outcome_amount = coalesce($7, outcome_amount), "
            "outcome_currency = coalesce($8, outcome_currency), purchase_id = coalesce($9, purchase_id), "
            "raw = $10, updated_at = now() where id = $1",
            pay["id"], status or pay["payment_status"],
            (np.get("pay_address") or ""), extra,
            Decimal(str(pay_amount)) if pay_amount not in (None, "") else None,
            Decimal(str(actually)) if actually not in (None, "") else None,
            Decimal(str(outcome)) if outcome not in (None, "") else None,
            np.get("outcome_currency") or PAYOUT_CURRENCY,
            str(np.get("purchase_id") or "") or None,
            np,
        )

        dep = await c.fetchrow(
            "select * from wallet.deposits where id = $1 for update", pay["deposit_id"]
        )
        if not dep:
            return None

        if status in FAIL_STATUSES and dep["status"] == "pending":
            await c.execute(
                "update wallet.deposits set status = 'expired' where id = $1 and status = 'pending'",
                dep["id"],
            )
            dep = await c.fetchrow("select * from wallet.deposits where id = $1", dep["id"])
            return dict(dep)

        if status not in CREDIT_STATUSES:
            return dict(dep)

        if dep["status"] != "credited":
            tx = f"nowp:{payment_id or pay['payment_id']}"
            amount = _credit_usd(np, Decimal(str(pay["price_amount"])))
            if amount <= 0:
                amount = _money(pay["price_amount"])
            credited = await c.fetchrow(
                "update wallet.deposits set status = 'credited', amount = $2, requested = $2, "
                "tx_hash = $3, credited_at = now(), note = $4 "
                "where id = $1 and status in ('pending', 'expired') returning *",
                dep["id"], amount, tx,
                f"{pay['pay_currency']} → XMR",
            )
            if credited is not None:
                dep = credited
                just_credited = True
        credited_row = dict(dep)

    if not credited_row or credited_row.get("status") != "credited":
        return credited_row
    from services.paper_sync import credit_usdt

    await credit_usdt(
        int(credited_row["telegram_id"]),
        Decimal(str(credited_row["amount"])),
        f"deposit:{credited_row['id']}",
    )
    if just_credited:
        try:
            from handlers.wallet import notify_deposit_credited
            await notify_deposit_credited(credited_row)
        except Exception:
            log.exception("не удалось уведомить о зачислении gateway #%s", credited_row["id"])
    return credited_row
