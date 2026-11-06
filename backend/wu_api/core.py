"""
WhaleUnion Core — сервисный слой.

Core знает только интерфейс ExecutionProvider. Реализации:
  • PaperExecutionProvider — книга `paper`, исполнение по цене оракула (Phase 1);
  • внешние биржи и будущий LIVE — отдельные провайдеры, в Phase 1 отказывают.
Модуль не импортирует ничего биржевого или custody-специфичного.

Все денежные изменения выполняются функциями wu.* в Postgres (одна транзакция,
блокировка счёта, double-entry, идемпотентность). Python только готовит параметры:
проверенного пользователя, цену оракула и хэш запроса.
"""
import hashlib
import json
import uuid
from decimal import Decimal
from typing import Any, Protocol

import asyncpg

from .db import translate
from .prices import instrument_price, unit_price

SPOT_FEE = Decimal("0.001")      # 0,10 %
SWAP_FEE = Decimal("0.001")      # 0,10 %
PERP_FEE = Decimal("0.0005")     # 0,05 % от объёма
MAINT_MARGIN = Decimal("0.004")  # для цены ликвидации


def _norm(v: Any) -> Any:
    # 1000 и 1000.0 — один и тот же запрос
    if isinstance(v, Decimal):
        return format(v.normalize(), "f")
    return v


def request_hash(op: str, body: dict[str, Any]) -> str:
    canonical = json.dumps({"op": op, **{k: _norm(v) for k, v in body.items()}}, sort_keys=True, default=str, separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()


class ExecutionProvider(Protocol):
    book: str

    async def add_funds(self, account_id: int, key: str, asset: str, amount: Decimal) -> dict: ...
    async def remove_funds(self, account_id: int, key: str, asset: str, amount: Decimal) -> dict: ...
    async def swap(self, account_id: int, key: str, from_asset: str, to_asset: str, amount: Decimal) -> dict: ...
    async def reset(self, account_id: int, key: str) -> dict: ...
    async def spot_order(self, account_id: int, key: str, instrument: str, side: str, qty: Decimal, limit_price: Decimal | None) -> dict: ...
    async def open_position(self, account_id: int, key: str, instrument: str, side: str, leverage: int, margin: Decimal, tp: Decimal | None, sl: Decimal | None) -> dict: ...
    async def close_position(
        self,
        account_id: int,
        key: str,
        position_id: str,
        reason: str = "manual",
        price: Decimal | None = None,
        close_qty: Decimal | None = None,
        close_pct: Decimal | None = None,
    ) -> dict: ...
    async def state(self, account_id: int) -> dict: ...


class ProviderUnavailable(Exception):
    """Провайдер не подключён (EXTERNAL/LIVE в Phase 1)."""


class PaperExecutionProvider:
    """Исполнение в книге `paper`: цена — серверный оракул, деньги — ledger в Postgres."""

    book = "paper"

    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool
        self._instruments: dict[str, asyncpg.Record] = {}

    async def load_instruments(self) -> None:
        async with self.pool.acquire() as c:
            rows = await c.fetch("select symbol, kind, base, quote, contract_size, max_leverage from wu.instruments")
        self._instruments = {r["symbol"]: r for r in rows}

    def _instrument(self, symbol: str, kind: str):
        i = self._instruments.get(symbol)
        return i if i and i["kind"] == kind else None

    async def _call(self, sql: str, *args) -> dict:
        try:
            async with self.pool.acquire() as c:
                return await c.fetchval(sql, *args)
        except asyncpg.PostgresError as e:
            raise translate(e) from e

    async def _mutate(self, account_id: int, sql: str, *args) -> tuple[dict, dict]:
        """Одна транзакция: ledger-операция + снимок paper_state (без гонки с фоновым refresh)."""
        try:
            async with self.pool.acquire() as c:
                async with c.transaction():
                    result = await c.fetchval(sql, *args)
                    snapshot = await c.fetchval("select wu.paper_state($1::bigint, 300)", account_id)
                    return result, snapshot
        except asyncpg.PostgresError as e:
            raise translate(e) from e

    # ---------- аккаунт ----------

    async def ensure_account(self, telegram_id: int, username: str | None, first_name: str | None) -> int:
        try:
            async with self.pool.acquire() as c:
                return await c.fetchval("select wu.ensure_paper_account($1::bigint, $2::text, $3::text)", telegram_id, username, first_name)
        except asyncpg.PostgresError as e:
            raise translate(e) from e

    async def state(self, account_id: int) -> dict:
        return await self._call("select wu.paper_state($1::bigint, 300)", account_id)

    # ---------- портфель ----------

    async def add_funds(self, account_id, key, asset, amount):
        h = request_hash("add", {"asset": asset, "amount": amount})
        return await self._mutate(
            account_id,
            "select wu.paper_fund($1::bigint, $2::text, $3::text, $4::text, $5::numeric, $6::numeric)",
            account_id, key, h, asset, amount, unit_price(asset))

    async def remove_funds(self, account_id, key, asset, amount):
        h = request_hash("remove", {"asset": asset, "amount": amount})
        return await self._mutate(
            account_id,
            "select wu.paper_defund($1::bigint, $2::text, $3::text, $4::text, $5::numeric)",
            account_id, key, h, asset, amount)

    async def swap(self, account_id, key, from_asset, to_asset, amount):
        h = request_hash("swap", {"from": from_asset, "to": to_asset, "amount": amount})
        return await self._mutate(
            account_id,
            "select wu.paper_swap($1::bigint, $2::text, $3::text, $4::text, $5::text, $6::numeric, $7::numeric, $8::numeric, $9::numeric)",
            account_id, key, h, from_asset, to_asset, amount, unit_price(from_asset), unit_price(to_asset), SWAP_FEE)

    async def reset(self, account_id, key):
        return await self._mutate(
            account_id,
            "select wu.paper_reset($1::bigint, $2::text, $3::text)",
            account_id, key, request_hash("reset", {}))

    # ---------- торговля ----------

    async def spot_order(self, account_id, key, instrument, side, qty, limit_price):
        i = self._instrument(instrument, "spot")
        price = unit_price(i["base"]) if i else None
        h = request_hash("spot", {"instrument": instrument, "side": side, "qty": qty, "limit": limit_price})
        return await self._mutate(
            account_id,
            "select wu.paper_spot_order($1::bigint, $2::text, $3::text, $4::text, $5::text, $6::numeric, $7::numeric, $8::numeric, $9::numeric)",
            account_id, key, h, instrument, side, qty, price, SPOT_FEE, limit_price)

    async def place_perp_limit(self, account_id, key, instrument, side, leverage, margin, limit_price, tp, sl):
        h = request_hash(
            "limit_open",
            {"instrument": instrument, "side": side, "leverage": leverage, "margin": margin, "limit": limit_price, "tp": tp, "sl": sl},
        )
        return await self._mutate(
            account_id,
            "select wu.paper_perp_limit_place($1::bigint, $2::text, $3::text, $4::text, $5::text, $6::int, $7::numeric, $8::numeric, $9::numeric, $10::numeric, $11::numeric)",
            account_id, key, h, instrument, side, leverage, margin, limit_price, PERP_FEE, tp, sl,
        )

    async def place_perp_conditional(self, account_id, key, instrument, side, leverage, margin, trigger_price, tp, sl):
        h = request_hash(
            "conditional_open",
            {"instrument": instrument, "side": side, "leverage": leverage, "margin": margin, "trigger": trigger_price, "tp": tp, "sl": sl},
        )
        return await self._mutate(
            account_id,
            "select wu.paper_perp_conditional_place($1::bigint, $2::text, $3::text, $4::text, $5::text, $6::int, $7::numeric, $8::numeric, $9::numeric, $10::numeric, $11::numeric)",
            account_id, key, h, instrument, side, leverage, margin, trigger_price, PERP_FEE, tp, sl,
        )

    async def cancel_perp_limit(self, account_id, key, order_id):
        try:
            oid = uuid.UUID(str(order_id))
        except ValueError:
            from .db import CoreError
            raise CoreError("WU404", "Ордер не найден")
        h = request_hash("order_cancel", {"order": str(oid)})
        return await self._mutate(
            account_id,
            "select wu.paper_perp_open_order_cancel($1::bigint, $2::text, $3::text, $4::uuid)",
            account_id, key, h, oid,
        )

    async def fill_perp_conditional(self, account_id, order_id, price):
        try:
            oid = uuid.UUID(str(order_id))
        except ValueError:
            from .db import CoreError
            raise CoreError("WU404", "Ордер не найден")
        key = f"auto:cond:{oid}"
        h = request_hash("conditional_fill", {"order": str(oid), "price": price})
        return await self._call(
            "select wu.paper_perp_conditional_fill($1::bigint, $2::text, $3::text, $4::uuid, $5::numeric, $6::numeric, $7::numeric)",
            account_id, key, h, oid, price, PERP_FEE, MAINT_MARGIN,
        )

    async def fill_perp_limit(self, account_id, order_id, price):
        try:
            oid = uuid.UUID(str(order_id))
        except ValueError:
            from .db import CoreError
            raise CoreError("WU404", "Ордер не найден")
        key = f"auto:limit:{oid}"
        h = request_hash("limit_fill", {"order": str(oid), "price": price})
        return await self._call(
            "select wu.paper_perp_limit_fill($1::bigint, $2::text, $3::text, $4::uuid, $5::numeric, $6::numeric, $7::numeric)",
            account_id, key, h, oid, price, PERP_FEE, MAINT_MARGIN,
        )

    async def open_position(self, account_id, key, instrument, side, leverage, margin, tp, sl):
        i = self._instrument(instrument, "perp")
        price = instrument_price(i["base"], i["contract_size"]) if i else None
        h = request_hash("open", {"instrument": instrument, "side": side, "leverage": leverage, "margin": margin, "tp": tp, "sl": sl})
        return await self._mutate(
            account_id,
            "select wu.paper_perp_open($1::bigint, $2::text, $3::text, $4::text, $5::text, $6::int, $7::numeric, $8::numeric, $9::numeric, $10::numeric, $11::numeric, $12::numeric)",
            account_id, key, h, instrument, side, leverage, margin, price, PERP_FEE, MAINT_MARGIN, tp, sl)

    async def update_position_tpsl(self, account_id, key, position_id, tp, sl):
        try:
            pid = uuid.UUID(str(position_id))
        except ValueError:
            from .db import CoreError
            raise CoreError("WU404", "Позиция не найдена")
        h = request_hash("tpsl", {"position": str(pid), "tp": tp, "sl": sl})
        return await self._mutate(
            account_id,
            "select wu.paper_perp_tpsl_update($1::bigint, $2::text, $3::text, $4::uuid, $5::numeric, $6::numeric, $7::numeric)",
            account_id, key, h, pid, tp, sl, MAINT_MARGIN,
        )

    async def close_position(
        self,
        account_id,
        key,
        position_id,
        reason="manual",
        price=None,
        close_qty=None,
        close_pct=None,
    ):
        try:
            pid = uuid.UUID(str(position_id))
        except ValueError:
            from .db import CoreError
            raise CoreError("WU404", "Позиция не найдена")
        async with self.pool.acquire() as c:
            row = await c.fetchrow(
                "select p.qty, i.base, i.contract_size from wu.positions p "
                "join wu.instruments i on i.symbol = p.instrument "
                "where p.id = $1 and p.account_id = $2 and p.status = 'open'",
                pid,
                account_id,
            )
        if not row:
            from .db import CoreError
            raise CoreError("WU404", "Позиция не найдена")
        if price is None:
            price = instrument_price(row["base"], row["contract_size"])
        if close_pct is not None:
            close_qty = (Decimal(str(row["qty"])) * close_pct / Decimal("100")).normalize()
        hash_body: dict[str, Any] = {"position": str(pid), "reason": reason}
        if close_qty is not None:
            hash_body["qty"] = close_qty
        h = request_hash("close", hash_body) if reason == "manual" else "auto"
        sql = (
            "select wu.paper_perp_close($1::bigint, $2::text, $3::text, $4::uuid, $5::numeric, $6::numeric, $7::text, $8::numeric, $9::numeric)"
        )
        args = (account_id, key, h, pid, price, PERP_FEE, reason, close_qty, MAINT_MARGIN)
        if reason == "manual":
            return await self._mutate(account_id, sql, *args)
        return await self._call(sql, *args)


class UnavailableProvider:
    """Заглушка для EXTERNAL и LIVE в Phase 1: любая операция отклоняется."""

    def __init__(self, book: str, reason: str):
        self.book = book
        self.reason = reason

    def __getattr__(self, name):
        async def _deny(*_a, **_k):
            raise ProviderUnavailable(self.reason)
        return _deny
