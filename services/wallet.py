"""
Кошелёк реальных USDT: пополнения, выводы, история.

Все денежные правила живут в Postgres (backend/migrations/003_wallet.sql, схема wallet):
уникальный «хвост» суммы, зачисление одной tx один раз, резерв при выводе,
сериализация операций пользователя. Здесь — только тонкая обёртка и настройки.

Средства кошелька не смешиваются с торговым счётом: вывести можно
только то, что реально пришло на адрес.
"""
from __future__ import annotations

import os
import re
import sys
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from pathlib import Path

import asyncpg

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from wu_api.db import CoreError, _init_connection, translate  # noqa: E402

# ---------------------------------------------------------------- сети и адреса
# Приоритет адресов казны: wallet.treasury (админка) > env DEPOSIT_ADDRESS_* > DEFAULT_ADDRESSES.

NETWORK_TITLES = {
    "trc20": "USDT TRC20 (TRON)",
    "bep20": "USDT BEP20 (BNB Chain)",
    "erc20": "USDT ERC20 (Ethereum)",
    "sol": "USDT Solana",
    "btc": "Bitcoin (BTC)",
}

_ENV_ADDRESS = {
    "bep20": "DEPOSIT_ADDRESS_BEP20",
    "erc20": "DEPOSIT_ADDRESS_ERC20",
    "trc20": "DEPOSIT_ADDRESS_TRC20",
    "sol": "DEPOSIT_ADDRESS_SOL",
    "btc": "DEPOSIT_ADDRESS_BTC",
}

# Адреса казны по умолчанию. Переопределяются env или командой /setwallet (таблица wallet.treasury).
DEFAULT_ADDRESSES = {
    "bep20": "0xc5697a4D4c1C7F7e1b1e0816C41433F1f6c7EEFd",
    "erc20": "0xc5697a4D4c1C7F7e1b1e0816C41433F1f6c7EEFd",
    "trc20": "TDyhapS2Nkmf74ch3TzA9A2YfVNJrXNbp9",
    "btc": "bc1qjcpln8l8lm74s94r7jnmdfaw2wdlu8jywx4lh3",
    "sol": "A77YzeU1KJrdTb4VEx1ATaoHSzFyKQAJB6Wu7LHv6zR",
}

# Сети, которые пользователь видит при пополнении (порядок = порядок кнопок)
DEPOSIT_NETWORKS = ("trc20", "bep20", "erc20", "sol", "btc")
# Сети, где поступления проверяются автоматически (см. deposit_watch.py)
AUTO_DEPOSIT_NETWORKS = ("trc20", "bep20", "erc20")
# Сети без автопроверки: пользователь присылает TXID, админ зачисляет вручную (/credit)
MANUAL_DEPOSIT_NETWORKS = tuple(n for n in DEPOSIT_NETWORKS if n not in AUTO_DEPOSIT_NETWORKS)
# Сети, в которые принимаем заявки на вывод
WITHDRAW_NETWORKS = ("trc20", "bep20", "erc20", "sol")

_ADDRESS_RE = {
    "bep20": re.compile(r"^0x[0-9a-fA-F]{40}$"),
    "erc20": re.compile(r"^0x[0-9a-fA-F]{40}$"),
    "trc20": re.compile(r"^T[1-9A-HJ-NP-Za-km-z]{33}$"),
    "sol": re.compile(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$"),
    # bech32/bech32m (bc1…) или legacy (1…/3…)
    "btc": re.compile(r"^(bc1[02-9ac-hj-np-z]{11,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$"),
}

DEPOSIT_TTL = 60 * 60  # хвост суммы закреплён за заявкой на 60 минут


def _dec_env(name: str, default: str) -> Decimal:
    try:
        return Decimal(os.getenv(name, default).strip() or default)
    except InvalidOperation:
        raise ValueError(f"Переменная {name} должна быть числом")


@dataclass(frozen=True)
class WithdrawRules:
    min_amount: Decimal
    fees: dict[str, Decimal]

    def fee(self, network: str) -> Decimal:
        return self.fees.get(network, Decimal("0"))


# Минимум и комиссия сети — из окружения Render, чтобы менять без деплоя кода
RULES = WithdrawRules(
    min_amount=_dec_env("WITHDRAW_MIN", "10"),
    fees={net: _dec_env(f"WITHDRAW_FEE_{net.upper()}", "0") for net in WITHDRAW_NETWORKS},
)


def parse_amount(text: str) -> Decimal | None:
    """'10', '10,5', '10.50 usdt' → Decimal; иначе None."""
    s = (text or "").strip().lower().replace("usdt", "").replace(" ", "").replace(",", ".")
    try:
        d = Decimal(s)
    except InvalidOperation:
        return None
    if not d.is_finite() or d <= 0:
        return None
    return d


def valid_address(network: str, address: str) -> bool:
    rx = _ADDRESS_RE.get(network)
    return bool(rx and rx.match(address.strip()))


def _env_addresses() -> dict[str, str]:
    out: dict[str, str] = {}
    for net, key in _ENV_ADDRESS.items():
        val = os.getenv(key, "").strip()
        if val and valid_address(net, val):
            out[net] = val
    return out


def _default_addresses() -> dict[str, str]:
    return {net: addr for net, addr in DEFAULT_ADDRESSES.items() if valid_address(net, addr)}


async def configured_addresses() -> dict[str, str]:
    """Казна: адреса по умолчанию, поверх — env, поверх — то, что админ сохранил в wallet.treasury."""
    out = {**_default_addresses(), **_env_addresses()}
    if not enabled():
        return out
    try:
        async with (await pool()).acquire() as c:
            rows = await c.fetch("select network, address from wallet.treasury")
    except asyncpg.PostgresError:
        return out
    for row in rows:
        net, addr = row["network"], (row["address"] or "").strip()
        if net in NETWORK_TITLES and valid_address(net, addr):
            out[net] = addr
    return out


async def address_for(network: str) -> str:
    if network not in NETWORK_TITLES:
        raise CoreError("WU400", "Неизвестная сеть")
    addrs = await configured_addresses()
    addr = addrs.get(network)
    if not addr:
        raise CoreError("WU403", "Кошелёк пополнения ещё не настроен. Админ должен указать адрес.")
    return addr


async def set_treasury(network: str, address: str, admin_id: int) -> dict:
    if network not in NETWORK_TITLES:
        raise CoreError("WU400", "Неизвестная сеть")
    addr = (address or "").strip()
    if not valid_address(network, addr):
        raise CoreError("WU400", f"Это не адрес сети {NETWORK_TITLES[network]}")
    async with (await pool()).acquire() as c:
        row = await c.fetchrow(
            "insert into wallet.treasury (network, address, updated_by) values ($1, $2, $3) "
            "on conflict (network) do update set address = excluded.address, "
            "updated_at = now(), updated_by = excluded.updated_by returning *",
            network, addr, admin_id,
        )
    return dict(row)


async def treasury_status() -> dict:
    env = _env_addresses()
    db: dict[str, str] = {}
    if enabled():
        try:
            async with (await pool()).acquire() as c:
                rows = await c.fetch("select network, address, updated_at, updated_by from wallet.treasury")
            db = {r["network"]: dict(r) for r in rows}
        except asyncpg.PostgresError:
            db = {}
    merged = await configured_addresses()
    defaults = _default_addresses()
    networks = []
    for net in NETWORK_TITLES:
        source = "db" if net in db else ("env" if net in env else ("default" if net in defaults else "missing"))
        networks.append({
            "network": net,
            "title": NETWORK_TITLES[net],
            "address": merged.get(net, ""),
            "source": source,
        })
    return {"networks": networks, "ready": all(n["address"] for n in networks if n["network"] in AUTO_DEPOSIT_NETWORKS)}


# ---------------------------------------------------------------- пул

_pool: asyncpg.Pool | None = None


def enabled() -> bool:
    return bool(os.getenv("DATABASE_URL"))


async def pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        dsn = os.getenv("DATABASE_URL", "")
        if not dsn:
            raise CoreError("WU403", "Кошелёк временно недоступен")
        _pool = await asyncpg.create_pool(dsn, min_size=1, max_size=4, init=_init_connection, command_timeout=15)
    return _pool


async def close() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


async def _row(sql: str, *args) -> dict | None:
    try:
        async with (await pool()).acquire() as c:
            r = await c.fetchrow(sql, *args)
    except asyncpg.PostgresError as e:
        raise translate(e) from e
    if r is None or all(v is None for v in r.values()):
        return None
    return dict(r)


async def _val(sql: str, *args):
    try:
        async with (await pool()).acquire() as c:
            return await c.fetchval(sql, *args)
    except asyncpg.PostgresError as e:
        raise translate(e) from e


# ---------------------------------------------------------------- баланс и история

async def balance(tg_id: int) -> dict:
    return await _row("select * from wallet.balance($1::bigint)", tg_id)


async def history(tg_id: int, limit: int = 10, offset: int = 0) -> dict:
    return await _val("select wallet.history($1::bigint, $2::int, $3::int)", tg_id, limit, offset)


async def open_withdrawals(tg_id: int) -> list[dict]:
    async with (await pool()).acquire() as c:
        rows = await c.fetch(
            "select * from wallet.withdrawals where telegram_id = $1 and status = 'pending' order by created_at", tg_id)
    return [dict(r) for r in rows]


# ---------------------------------------------------------------- пополнения

async def create_deposit(tg_id: int, network: str, amount: Decimal) -> dict:
    addr = await address_for(network)
    return await _row(
        "select * from wallet.create_deposit($1::bigint, $2::text, $3::numeric, $4::text, $5::int)",
        tg_id, network, amount, addr, DEPOSIT_TTL)


async def ensure_wallet_tables(c) -> None:
    await c.execute(
        "create table if not exists wallet.listeners ("
        "telegram_id bigint not null, network text not null, opened_at timestamptz default now(), "
        "primary key (telegram_id, network))"
    )
    await c.execute(
        "create table if not exists wallet.seen_txs ("
        "network text not null, tx_hash text not null, primary key (network, tx_hash))"
    )


async def open_channel(tg_id: int, network: str) -> dict:
    """Пользователь открыл пополнение: любая сумма на адрес этой сети зачислится ему."""
    addr = await address_for(network)
    async with (await pool()).acquire() as c:
        await ensure_wallet_tables(c)
        await c.execute(
            "insert into wallet.listeners (telegram_id, network, opened_at) values ($1, $2, now()) "
            "on conflict (telegram_id, network) do update set opened_at = now()",
            tg_id, network,
        )
    return {"network": network, "address": addr, "title": NETWORK_TITLES.get(network, network)}


async def credit_any(network: str, tx_hash: str, amount: Decimal, tx_time) -> dict | None:
    """Зачислить перевод только если на эту сеть сейчас ждёт ровно один человек."""
    addrs = await configured_addresses()
    if not tx_hash or amount <= 0 or network not in addrs:
        return None
    async with (await pool()).acquire() as c:
        async with c.transaction():
            await ensure_wallet_tables(c)
            fresh = await c.fetchval(
                "insert into wallet.seen_txs (network, tx_hash) values ($1, $2) on conflict do nothing returning tx_hash",
                network, tx_hash,
            )
            if not fresh:
                return None
            rows = await c.fetch(
                "select telegram_id from wallet.listeners where network = $1 and opened_at > now() - interval '20 minutes'",
                network,
            )
            if len(rows) != 1:
                return None
            credited = await c.fetchrow(
                "insert into wallet.deposits (telegram_id, network, requested, amount, tail, address, status, tx_hash, credited_at, expires_at) "
                "values ($1, $2, $3, $3, 0, $4, 'credited', $5, now(), now()) returning *",
                rows[0]["telegram_id"], network, amount, addrs[network], tx_hash,
            )
            await c.execute("delete from wallet.listeners where network = $1 and telegram_id = $2", network, rows[0]["telegram_id"])
    return dict(credited) if credited else None


async def claim_tx(tg_id: int, network: str, tx_hash: str, amount: Decimal) -> dict:
    """Зачислить конкретный перевод тому, кто прислал его hash. Один tx — один человек."""
    addr = await address_for(network)
    if not tx_hash or amount <= 0:
        raise CoreError("WU400", "Неверный перевод")
    async with (await pool()).acquire() as c:
        async with c.transaction():
            await ensure_wallet_tables(c)
            fresh = await c.fetchval(
                "insert into wallet.seen_txs (network, tx_hash) values ($1, $2) on conflict do nothing returning tx_hash",
                network, tx_hash,
            )
            if not fresh:
                used = await c.fetchrow(
                    "select * from wallet.deposits where network = $1 and tx_hash = $2 and status = 'credited'",
                    network, tx_hash,
                )
                if used:
                    if int(used["telegram_id"]) == tg_id:
                        return dict(used)
                    raise CoreError("WU409", "Этот перевод уже зачислен другому счёту")
                raise CoreError("WU409", "Перевод обрабатывается, попробуйте позже")
            row = await c.fetchrow(
                "insert into wallet.deposits (telegram_id, network, requested, amount, tail, address, status, tx_hash, credited_at, expires_at) "
                "values ($1, $2, $3, $3, 0, $4, 'credited', $5, now(), now()) returning *",
                tg_id, network, amount, addr, tx_hash,
            )
    return dict(row)


async def get_deposit(deposit_id: int, tg_id: int | None = None) -> dict | None:
    if tg_id is None:
        return await _row("select * from wallet.deposits where id = $1", deposit_id)
    return await _row("select * from wallet.deposits where id = $1 and telegram_id = $2", deposit_id, tg_id)


async def cancel_deposit(deposit_id: int, tg_id: int) -> dict:
    return await _row("select * from wallet.cancel_deposit($1::bigint, $2::bigint)", deposit_id, tg_id)


async def expire_deposits() -> int:
    return await _val("select wallet.expire_deposits()")


async def networks_to_watch() -> list[str]:
    """Сети, где есть открытые или недавно истёкшие (≤ 24 ч) заявки."""
    async with (await pool()).acquire() as c:
        rows = await c.fetch(
            "select distinct network from wallet.deposits "
            "where status = 'pending' or (status = 'expired' and expires_at > now() - interval '24 hours')")
    return [r["network"] for r in rows]


async def match_deposit(network: str, tx_hash: str, amount: Decimal, tx_time) -> dict | None:
    return await _row(
        "select * from wallet.match_deposit($1::text, $2::text, $3::numeric, $4::timestamptz)",
        network, tx_hash, amount, tx_time)


async def manual_credit(tg_id: int, amount: Decimal, network: str, tx_hash: str | None,
                        note: str | None, admin_id: int) -> dict:
    return await _row(
        "select * from wallet.manual_credit($1::bigint, $2::numeric, $3::text, $4::text, $5::text, $6::bigint)",
        tg_id, amount, network, tx_hash, note, admin_id)


# ---------------------------------------------------------------- выводы

async def request_withdrawal(tg_id: int, key: str, network: str, amount: Decimal, address: str) -> dict:
    if network not in WITHDRAW_NETWORKS:
        raise CoreError("WU400", "Неизвестная сеть")
    if not valid_address(network, address):
        raise CoreError("WU400", "Неверный адрес для выбранной сети")
    return await _row(
        "select * from wallet.request_withdrawal($1::bigint, $2::text, $3::text, $4::numeric, $5::numeric, $6::text, $7::numeric)",
        tg_id, key, network, amount, RULES.fee(network), address.strip(), RULES.min_amount)


async def get_withdrawal(withdrawal_id: int) -> dict | None:
    return await _row("select * from wallet.withdrawals where id = $1", withdrawal_id)


async def pending_withdrawals(limit: int = 20) -> list[dict]:
    async with (await pool()).acquire() as c:
        rows = await c.fetch(
            "select * from wallet.withdrawals where status = 'pending' order by created_at limit $1", limit)
    return [dict(r) for r in rows]


async def decide_withdrawal(withdrawal_id: int, status: str, tx_hash: str | None,
                            reason: str | None, admin_id: int) -> dict:
    return await _row(
        "select * from wallet.decide_withdrawal($1::bigint, $2::text, $3::text, $4::text, $5::bigint)",
        withdrawal_id, status, tx_hash, reason, admin_id)


async def cancel_withdrawal(withdrawal_id: int, tg_id: int) -> dict:
    return await _row("select * from wallet.cancel_withdrawal($1::bigint, $2::bigint)", withdrawal_id, tg_id)
